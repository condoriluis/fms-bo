export default function Loading() {
  return (
    <div role="status" aria-label="Cargando archivos" className="container animate-pulse space-y-4 py-6">
      <div className="flex items-center justify-between">
        <div className="space-y-2">
          <div className="h-7 w-32 rounded-md bg-muted" />
          <div className="h-4 w-20 rounded-md bg-muted" />
        </div>
        <div className="h-9 w-36 rounded-md bg-muted" />
      </div>
      <div className="h-9 rounded-md bg-muted max-md:h-11" />
      <div className="divide-y rounded-lg border">
        {Array.from({ length: 9 }, (_, i) => (
          <div key={i} className="flex h-14 items-center gap-3 px-3">
            <div className="size-10 rounded-md bg-muted" />
            <div className="h-4 w-1/3 rounded-md bg-muted" />
            <div className="ml-auto h-4 w-24 rounded-md bg-muted" />
          </div>
        ))}
      </div>
    </div>
  );
}
