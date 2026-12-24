import { after, NextResponse } from "next/server"
import { db, isMissingFolder } from "@/lib/db"
import { InvalidCursorError, listFiles, MAX_PAGE_SIZE, PAGE_SIZE } from "@/lib/files/list"
import { purgePendingUploads, untrackUpload } from "@/lib/files/pending-uploads"
import { parseFilesQuery } from "@/lib/files/query"
import { hydrateVimeoThumbnails } from "@/lib/files/vimeo-thumbnails"
import { requireUser } from "@/lib/auth-guard"
import { parseBody } from "@/lib/api"
import { createFileSchema, isProviderUrl, updateFileSchema } from "@/lib/validations/file"

// GET: una página de archivos (público)
export async function GET(req: Request) {
  try {
    const params = new URL(req.url).searchParams
    const limit = Math.trunc(Number(params.get('limite'))) || PAGE_SIZE
    const page = await listFiles(
      parseFilesQuery(params),
      params.get('cursor'),
      Math.min(Math.max(limit, 1), MAX_PAGE_SIZE)
    )
    after(() => hydrateVimeoThumbnails(page.items))
    return NextResponse.json(page)
  } catch (error) {
    if (error instanceof InvalidCursorError) {
      return NextResponse.json({ error: error.message }, { status: 400 })
    }
    console.error('[archivos]', error)
    return NextResponse.json({ error: "Error al obtener archivos" }, { status: 500 })
  }
}

// POST: crear archivo (solo admin)
export async function POST(req: Request) {
  const guard = await requireUser('ADMIN')
  if (!guard.ok) return guard.response

  const parsed = await parseBody(req, createFileSchema)
  if (!parsed.ok) return parsed.response
  const body = parsed.data

  const isOwnUrl = isProviderUrl(body.name_folder_file, body.url_file, {
    bucket: process.env.AWS_BUCKET_NAME,
    cloudName: process.env.CLOUDINARY_CLOUD_NAME,
    siteUrl: process.env.NEXT_PUBLIC_SITE_URL,
  })
  if (!isOwnUrl) {
    return NextResponse.json({ error: `La URL no pertenece a ${body.name_folder_file}` }, { status: 400 })
  }

  try {
    const newFile = await db.file.create({ data: body }).catch((error: unknown) => {
      // La carpeta se eliminó durante la subida: el archivo se guarda sin carpeta
      if (!isMissingFolder(error)) throw error
      return db.file.create({ data: { ...body, folder_id: null } })
    })
    await untrackUpload(newFile.url_file)
    after(purgePendingUploads)
    return NextResponse.json(newFile, { status: 201 })
  } catch (error) {
    console.error('[archivos]', error)
    return NextResponse.json({ error: "Error al crear archivo" }, { status: 500 })
  }
}

// PATCH: renombrar o mover de carpeta (solo admin)
export async function PATCH(req: Request) {
  const guard = await requireUser('ADMIN')
  if (!guard.ok) return guard.response

  const parsed = await parseBody(req, updateFileSchema)
  if (!parsed.ok) return parsed.response
  const { id_file, name_file, folder_id } = parsed.data

  try {
    // Se asigna aquí y no con @updatedAt: guardar la miniatura de Vimeo
    // también actualiza la fila y no debe cambiar la fecha
    // Mover no cambia la fecha: el archivo es el mismo
    const date_updated_file = name_file === undefined ? undefined : new Date()
    const { count } = await db.file.updateMany({
      where: { id_file, deleted_at: null },
      data: { name_file, folder_id, date_updated_file },
    })
    if (!count) return NextResponse.json({ error: "El archivo ya no existe" }, { status: 404 })
    return NextResponse.json({ ok: true, date_updated_file })
  } catch (error) {
    if (isMissingFolder(error)) {
      return NextResponse.json({ error: "La carpeta ya no existe" }, { status: 400 })
    }
    console.error('[archivos]', error)
    return NextResponse.json({ error: "Error al actualizar" }, { status: 500 })
  }
}
