import 'server-only';
import { Prisma } from '@prisma/client';
import { db, withRetry } from '@/lib/db';
import { DATE } from '@/lib/files/list';
import { getPlacementIssue, type Cover, type FolderItem } from './tree';

const COVERS = 4;

/** Error cuyo mensaje se puede mostrar al usuario. */
export class FolderError extends Error {
  constructor(message: string, readonly status: number) {
    super(message);
  }
}

export async function listFolders(): Promise<FolderItem[]> {
  const [folders, covers] = await withRetry(() =>
    Promise.all([
      db.folder.findMany({
        select: {
          id: true, name: true, parent_id: true,
          _count: { select: { files: { where: { deleted_at: null } } } },
        },
      }),
      db.$queryRaw<Array<Cover & { folder_id: number }>>`
        SELECT folder_id, name_folder_file, type_file, url_file, thumbnail_vimeo_file FROM (
          SELECT *, row_number() OVER (PARTITION BY folder_id ORDER BY ${DATE} DESC, id_file DESC) AS position
          FROM files
          WHERE deleted_at IS NULL AND folder_id IS NOT NULL AND (type_file LIKE 'image/%' OR type_file LIKE 'video/%')
        ) recent WHERE position <= ${COVERS} ORDER BY position`,
    ])
  );
  return folders.map(({ _count, ...folder }) => ({
    ...folder,
    files: _count.files,
    covers: covers.filter((c) => c.folder_id === folder.id).map(({ folder_id, ...cover }) => {
      void folder_id;
      return cover;
    }),
  }));
}

/** Un cambio de carpetas cada vez: dos movimientos simultáneos podrían crear un ciclo. */
async function changeTree<T>(change: (tx: Prisma.TransactionClient) => Promise<T>): Promise<T> {
  try {
    return await db.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(7301)`;
      return change(tx);
    });
  } catch (error) {
    // El índice de nombre es una expresión, así que Prisma puede darlo como error de unicidad sin campos
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
      throw new FolderError('Ya hay una carpeta con ese nombre aquí', 409);
    }
    throw error;
  }
}

export const createFolder = (name: string, parent_id: number | null) =>
  changeTree(async (tx) => {
    const issue = getPlacementIssue(await tx.folder.findMany(), null, parent_id);
    if (issue) throw new FolderError(issue, 400);
    return tx.folder.create({ data: { name, parent_id }, select: { id: true } });
  });

export const updateFolder = (id: number, data: { name?: string; parent_id?: number | null }) =>
  changeTree(async (tx) => {
    const folders = await tx.folder.findMany();
    if (!folders.some((f) => f.id === id)) throw new FolderError('La carpeta ya no existe', 404);
    if (data.parent_id !== undefined) {
      const issue = getPlacementIssue(folders, id, data.parent_id);
      if (issue) throw new FolderError(issue, 400);
    }
    await tx.folder.update({ where: { id }, data });
  });

/** Elimina solo la carpeta. Su contenido pasa a `target`; sin él, debe estar vacía. */
export const deleteFolder = (id: number, target?: number | null) =>
  changeTree(async (tx) => {
    const folders = await tx.folder.findMany();
    const folder = folders.find((f) => f.id === id);
    if (!folder) throw new FolderError('La carpeta ya no existe', 404);

    const children = folders.filter((f) => f.parent_id === id);
    if (target === undefined) {
      if (children.length || (await tx.file.count({ where: { folder_id: id, deleted_at: null } }))) {
        throw new FolderError('La carpeta tiene contenido: elige a dónde moverlo', 409);
      }
    } else {
      if (target === id) throw new FolderError('Elige otra carpeta de destino', 400);
      for (const child of children) {
        const issue = getPlacementIssue(folders, child.id, target);
        if (issue) throw new FolderError(issue, 400);
      }
    }
    // Lo que está en la papelera también se mueve, para poder restaurarlo
    const destination = target === undefined ? folder.parent_id : target;
    await tx.file.updateMany({ where: { folder_id: id }, data: { folder_id: destination } });
    // Antes de mover subcarpetas, esta deja libre su nombre
    await tx.folder.update({ where: { id }, data: { name: `\u0001${id}` } });
    await tx.folder.updateMany({ where: { parent_id: id }, data: { parent_id: destination } });
    await tx.folder.delete({ where: { id } });
  });
