import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { ArrowLeft } from 'lucide-react';
import { DbUnavailable } from '@/components/db-unavailable';
import { Button } from '@/components/ui';
import { getCurrentUser } from '@/lib/auth-guard';
import { getDbErrorCode } from '@/lib/db';
import { getStats, type StatRow } from '@/lib/files/stats';
import { fullName } from '@/lib/files/types';
import { formatBytes } from '@/lib/format';
import { FolderTag } from '../components/FolderTag';

export const metadata: Metadata = { title: 'Resumen' };
export const dynamic = 'force-dynamic';

async function load() {
  try {
    const user = await getCurrentUser();
    return { ok: true, user, stats: user?.role === 'ADMIN' ? await getStats() : null } as const;
  } catch (error) {
    console.error('[resumen]', error);
    return { ok: false, code: getDbErrorCode(error) } as const;
  }
}

const number = (value: number) => value.toLocaleString('es');

function StatTable({ title, rows }: { title: string; rows: StatRow[] }) {
  return (
    <table className="w-full rounded-lg border bg-card text-sm">
      <caption className="pb-2 text-left font-semibold">{title}</caption>
      <thead className="text-muted-foreground">
        <tr className="border-b">
          <th scope="col" className="px-4 py-2 text-left font-medium"><span className="sr-only">Nombre</span></th>
          <th scope="col" className="px-4 py-2 text-right font-medium">Archivos</th>
          <th scope="col" className="px-4 py-2 text-right font-medium">Espacio</th>
        </tr>
      </thead>
      <tbody>
        {rows.map((row) => (
          <tr key={row.label} className="border-b last:border-0">
            <th scope="row" className="px-4 py-2 text-left font-normal">{row.label}</th>
            <td className="px-4 py-2 text-right tabular-nums">{number(row.count)}</td>
            <td className="px-4 py-2 text-right tabular-nums">{formatBytes(row.bytes)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

export default async function SummaryPage() {
  const result = await load();
  if (!result.ok) return <DbUnavailable code={result.code} />;
  if (!result.stats) redirect(result.user ? '/' : '/login');
  const { total, trash, recent, heaviest, byFolder, byKind } = result.stats;
  const facts = [
    ['Archivos', number(total.count)],
    ['Espacio', formatBytes(total.bytes)],
    ['Subidos en 30 días', number(recent)],
    ['En la papelera', trash.count ? `${number(trash.count)} · ${formatBytes(trash.bytes)}` : '0'],
  ];

  return (
    <div className="container space-y-6 py-6">
      <div className="space-y-4">
        <Button asChild variant="ghost" size="sm" className="-ml-2 max-md:h-11">
          <Link href="/"><ArrowLeft /> Volver a los archivos</Link>
        </Button>
        <h1 className="text-2xl font-semibold tracking-tight">Resumen</h1>
      </div>
      <dl className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {facts.map(([label, value]) => (
          <div key={label} className="flex flex-col gap-1 rounded-lg border bg-card p-4">
            <dt className="text-sm text-muted-foreground">{label}</dt>
            <dd className="text-xl font-semibold tabular-nums">{value}</dd>
          </div>
        ))}
      </dl>
      {total.count > 0 && (
        <>
          <div className="grid items-start gap-6 md:grid-cols-2">
            <StatTable title="Por origen" rows={byFolder} />
            <StatTable title="Por tipo" rows={byKind} />
          </div>
          <section aria-labelledby="pesados" className="space-y-2">
            <h2 id="pesados" className="text-sm font-semibold">Los más pesados</h2>
            <ol className="divide-y rounded-lg border bg-card text-sm">
              {heaviest.map((file) => (
                <li key={file.id_file} className="flex items-center gap-4 px-4 py-2">
                  <a
                    href={file.url_file} target="_blank" rel="noopener noreferrer" title={fullName(file)}
                    className="min-w-0 flex-1 truncate rounded-sm font-medium underline-offset-4 hover:underline max-md:py-2"
                  >
                    {fullName(file)}
                  </a>
                  <FolderTag folder={file.name_folder_file} className="text-muted-foreground max-md:hidden" />
                  <span className="shrink-0 tabular-nums">{formatBytes(file.size_file)}</span>
                </li>
              ))}
            </ol>
          </section>
        </>
      )}
    </div>
  );
}
