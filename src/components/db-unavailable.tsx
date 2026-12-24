import { ServerCrash } from 'lucide-react';
import { ReloadButton } from './reload-button';

export function DbUnavailable({ code }: { code: string }) {
  return (
    <div role="alert" className="container flex flex-col items-center gap-3 py-24 text-center">
      <ServerCrash aria-hidden className="size-10 text-muted-foreground" />
      <h1 className="text-lg font-medium">No hay conexión con la base de datos</h1>
      <p className="max-w-sm text-sm text-muted-foreground">
        No responde en este momento. Tus archivos siguen guardados: inténtalo de nuevo en unos minutos.
      </p>
      <p className="text-xs text-muted-foreground">Código del error: {code}</p>
      <ReloadButton />
    </div>
  );
}
