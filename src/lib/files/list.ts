import 'server-only';
import { Prisma, type File as FileModel } from '@prisma/client';
import { z } from 'zod';
import { db, withRetry } from '@/lib/db';
import { FORMATS } from '@/lib/storage/formats';
import { hasFilters, type FilesQuery, type SortKey } from './query';

export const PAGE_SIZE = 24;
export const MAX_PAGE_SIZE = 100;

export class InvalidCursorError extends Error {}

// Con columnas explícitas, añadir otras no rompe las consultas ya preparadas
const COLUMNS = Prisma.raw(Object.values(Prisma.FileScalarFieldEnum).join(', '));
const DATE = Prisma.sql`COALESCE(date_updated_file, date_created_file)`;
const NAME = Prisma.sql`name_file COLLATE "es-x-icu"`;
const SIZE = Prisma.sql`size_file`;

const dateKey = z.string().regex(/^\d{4}-\d\d-\d\d \d\d:\d\d:\d\d(\.\d+)?$/);
const sizeKey = z.string().regex(/^\d{1,10}$/);

const SORT_SQL: Record<SortKey, { by: Prisma.Sql; type: Prisma.Sql; key: z.ZodType<string>; desc: boolean }> = {
  recientes: { by: DATE, type: Prisma.sql`timestamp`, key: dateKey, desc: true },
  antiguos: { by: DATE, type: Prisma.sql`timestamp`, key: dateKey, desc: false },
  nombre: { by: NAME, type: Prisma.sql`text`, key: z.string(), desc: false },
  'nombre-desc': { by: NAME, type: Prisma.sql`text`, key: z.string(), desc: true },
  pesados: { by: SIZE, type: Prisma.sql`bigint`, key: sizeKey, desc: true },
  livianos: { by: SIZE, type: Prisma.sql`bigint`, key: sizeKey, desc: false },
};

const encodeCursor = (key: string, id: number) =>
  Buffer.from(JSON.stringify([key, id])).toString('base64url');

function decodeCursor(cursor: string, key: z.ZodType<string>): [string, number] {
  try {
    const value: unknown = JSON.parse(Buffer.from(cursor, 'base64url').toString());
    return z.tuple([key, z.number().int().min(0).max(2_147_483_647)]).parse(value);
  } catch {
    throw new InvalidCursorError('Cursor inválido');
  }
}

export interface FilesPage {
  items: FileModel[];
  /** Para pedir la página siguiente; null si no hay más. */
  nextCursor: string | null;
  /** Resultados que cumplen los filtros. */
  total: number;
}

/**
 * Una página del listado. El cursor lleva el valor de orden y el id, así que
 * los empates y los archivos añadidos o borrados no repiten ni saltan filas.
 */
export async function listFiles(query: FilesQuery, cursor?: string | null, limit = PAGE_SIZE): Promise<FilesPage> {
  const { by, type, key, desc } = SORT_SQL[query.sort];
  const filters: Prisma.Sql[] = [Prisma.sql`deleted_at IS NULL`];

  if (!hasFilters(query)) {
    filters.push(query.folderId ? Prisma.sql`folder_id = ${query.folderId}` : Prisma.sql`folder_id IS NULL`);
  } else if (query.folderId) {
    // Buscar dentro de una carpeta incluye sus subcarpetas; en la raíz, todo
    filters.push(Prisma.sql`folder_id IN (
      WITH RECURSIVE tree AS (
        SELECT id FROM folders WHERE id = ${query.folderId}
        UNION SELECT f.id FROM folders f JOIN tree ON f.parent_id = tree.id
      ) SELECT id FROM tree)`);
  }

  if (query.q) {
    const pattern = `%${query.q.replace(/[\\%_]/g, '\\$&')}%`;
    filters.push(Prisma.sql`name_file ILIKE ${pattern}`);
  }
  if (query.kind) {
    const mimes = FORMATS.filter((f) => f.kind === query.kind).flatMap((f) => [f.mime, ...(f.aliases ?? [])]);
    filters.push(Prisma.sql`type_file IN (${Prisma.join(mimes)})`);
  }
  if (query.folders.length) {
    filters.push(Prisma.sql`name_folder_file IN (${Prisma.join(query.folders)})`);
  }
  const where = Prisma.join(filters, ' AND ');

  let after = Prisma.empty;
  if (cursor) {
    const [value, id] = decodeCursor(cursor, key);
    const operator = desc ? Prisma.sql`<` : Prisma.sql`>`;
    after = Prisma.sql`AND (${by}, id_file) ${operator} (${value}::${type}, ${id}::int)`;
  }
  const direction = desc ? Prisma.sql`DESC` : Prisma.sql`ASC`;

  const [rows, counts] = await withRetry(() =>
    Promise.all([
      // Una fila de más indica si hay otra página
      db.$queryRaw<Array<FileModel & { sort_key: string }>>`
        SELECT ${COLUMNS}, (${by})::text AS sort_key FROM files
        WHERE ${where} ${after}
        ORDER BY ${by} ${direction}, id_file ${direction}
        LIMIT ${limit + 1}`,
      db.$queryRaw<Array<{ total: number }>>`SELECT count(*)::int AS total FROM files WHERE ${where}`,
    ])
  );

  const page = rows.slice(0, limit);
  const last = page.at(-1);
  return {
    items: page.map((row) => {
      const { sort_key, ...file } = row;
      void sort_key;
      return file;
    }),
    nextCursor: rows.length > limit && last ? encodeCursor(last.sort_key, last.id_file) : null,
    total: counts[0]?.total ?? 0,
  };
}
