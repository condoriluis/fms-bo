import 'server-only';
import { db, withRetry } from '@/lib/db';
import { KINDS } from '@/lib/files/query';
import { folderLabel } from '@/lib/labels';
import { formatByMime } from '@/lib/storage/formats';

export interface StatRow {
  label: string;
  count: number;
  bytes: number;
}

function sumBy(rows: StatRow[]): StatRow[] {
  const totals = new Map<string, StatRow>();
  for (const row of rows) {
    const total = totals.get(row.label) ?? { label: row.label, count: 0, bytes: 0 };
    total.count += row.count;
    total.bytes += row.bytes;
    totals.set(row.label, total);
  }
  return [...totals.values()].sort((a, b) => b.bytes - a.bytes);
}

export async function getStats() {
  const [groups, heaviest, recent] = await withRetry(() =>
    Promise.all([
      db.$queryRaw<Array<{ folder: string; mime: string; trashed: boolean; count: number; bytes: number }>>`
        SELECT name_folder_file AS folder, type_file AS mime, deleted_at IS NOT NULL AS trashed,
               count(*)::int AS count, sum(size_file)::float8 AS bytes
        FROM files GROUP BY 1, 2, 3`,
      db.file.findMany({ where: { deleted_at: null }, orderBy: [{ size_file: 'desc' }, { id_file: 'asc' }], take: 10 }),
      db.file.count({
        where: { deleted_at: null, date_created_file: { gte: new Date(Date.now() - 30 * 24 * 60 * 60_000) } },
      }),
    ])
  );
  const active = groups.filter((g) => !g.trashed);
  const sum = (rows: typeof groups) => ({
    count: rows.reduce((n, r) => n + r.count, 0),
    bytes: rows.reduce((n, r) => n + r.bytes, 0),
  });
  const kindLabel = (mime: string) => KINDS.find((k) => k.value === formatByMime(mime)?.kind)?.label ?? 'Otros';
  return {
    total: sum(active),
    trash: sum(groups.filter((g) => g.trashed)),
    recent,
    heaviest,
    byFolder: sumBy(active.map(({ folder, count, bytes }) => ({ label: folderLabel(folder), count, bytes }))),
    byKind: sumBy(active.map(({ mime, count, bytes }) => ({ label: kindLabel(mime), count, bytes }))),
  };
}
