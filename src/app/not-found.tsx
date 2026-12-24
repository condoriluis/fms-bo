import Link from 'next/link';
import { FileQuestion } from 'lucide-react';
import { Button } from '@/components/ui/button';

export default function NotFound() {
  return (
    <main className="container flex min-h-dvh flex-col items-center justify-center gap-4 text-center">
      <FileQuestion aria-hidden className="size-12 text-muted-foreground" />
      <h1 className="text-2xl font-semibold">Página no encontrada</h1>
      <p className="text-muted-foreground">La página que buscas no existe o cambió de dirección.</p>
      <Button asChild><Link href="/">Volver a archivos</Link></Button>
    </main>
  );
}
