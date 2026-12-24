import { Footer, Header } from '@/components/layout';
import { auth } from '@/lib/auth';
import { getCurrentUser } from '@/lib/auth-guard';

export default async function HomeLayout({ children }: { children: React.ReactNode }) {
  // Según la BD, para no mostrar como abierta una sesión anulada. Si no responde, la de la cookie
  const user = await getCurrentUser().catch(async () => (await auth())?.user ?? null);
  return (
    <div className="flex min-h-dvh flex-col">
      <a
        href="#contenido"
        className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-[60] focus:rounded-md focus:bg-primary focus:px-4 focus:py-2 focus:text-primary-foreground"
      >
        Saltar al contenido
      </a>
      <Header user={user && { name: user.name ?? '', role: user.role }} />
      <main id="contenido" tabIndex={-1} className="flex-1 outline-none">{children}</main>
      <Footer />
    </div>
  );
}
