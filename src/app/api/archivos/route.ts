import { NextResponse } from "next/server"
import { FileService } from "./FileService"
import { requireUser } from "@/lib/auth-guard"
import { parseBody } from "@/lib/api"
import { createFileSchema, isProviderUrl, renameFileSchema } from "@/lib/validations/file"

// GET: ver archivos (requiere sesión)
export async function GET() {
  const guard = await requireUser()
  if (!guard.ok) return guard.response

  try {
    const files = await FileService.getFiles()
    return NextResponse.json(files)
  } catch (error) {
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
    const newFileId = await FileService.createFile(
      body.name_file,
      body.name_folder_file,
      body.extension_file,
      body.type_file,
      body.size_file,
      body.url_file,
      body.id_mailchimp ?? null
    )

    const newFile = await FileService.getFileById(Number(newFileId.id_file))
    return NextResponse.json(newFile, { status: 201 })
  } catch (error) {
    console.error('[archivos]', error)
    return NextResponse.json({ error: "Error al crear archivo" }, { status: 500 })
  }
}

// PATCH: actualizar nombre archivo (solo admin)
export async function PATCH(req: Request) {
  const guard = await requireUser('ADMIN')
  if (!guard.ok) return guard.response

  const parsed = await parseBody(req, renameFileSchema)
  if (!parsed.ok) return parsed.response
  const { id_file, name_file } = parsed.data

  try {
    const date_updated_file = await FileService.updateFileName(id_file, name_file)
    return NextResponse.json({ ok: true, date_updated_file })
  } catch (error) {
    console.error('[archivos]', error)
    return NextResponse.json({ error: "Error al actualizar" }, { status: 500 })
  }
}
