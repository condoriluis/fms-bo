'use client';

import { Button } from '@/components/ui/button';

export default function ErrorPage({ reset }: { error: Error; reset: () => void }) {
  return (
    <main role="alert" className="container flex min-h-dvh flex-col items-center justify-center gap-3 text-center">
      <h1 className="text-lg font-medium">Algo salió mal</h1>
      <p className="text-sm text-muted-foreground">No pudimos mostrar esta página. Inténtalo de nuevo.</p>
      <Button variant="outline" onClick={reset}>Reintentar</Button>
    </main>
  );
}
