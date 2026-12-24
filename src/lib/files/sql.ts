import 'server-only';
import { Prisma } from '@prisma/client';

// La base de producción es anterior a las migraciones: `id_file` es BIGINT y otros
// números están guardados como texto. Prisma los convierte, pero $queryRaw no.
const number = (column: string) => `CASE WHEN ${column}::text ~ '^\\d{1,15}$' THEN ${column}::text::bigint END`;

const NUMERIC = new Set(['id_file', 'size_file', 'id_mailchimp', 'folder_id']);

/** Tamaño en bytes, como bigint. */
export const SIZE = Prisma.raw(`COALESCE(${number('size_file')}, 0)`);

/** Columnas de `files` para $queryRaw. Explícitas: añadir otras no rompe las consultas ya preparadas. */
export const COLUMNS = Prisma.raw(
  Object.values(Prisma.FileScalarFieldEnum)
    // float8 llega como number; bigint llegaría como BigInt, que JSON no admite
    .map((column) => (NUMERIC.has(column) ? `(${number(column)})::float8 AS ${column}` : column))
    .join(', ')
);
