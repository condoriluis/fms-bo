import Link from 'next/link';
import { FolderOpen } from 'lucide-react';

interface AuthCardProps {
  title: string;
  description: string;
  children: React.ReactNode;
  footer?: { text: string; href: string; link: string };
}

export function AuthCard({ title, description, children, footer }: AuthCardProps) {
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center gap-6 bg-muted/40 p-4">
      <div className="flex items-center gap-2 text-lg font-semibold">
        <span className="flex size-9 items-center justify-center rounded-lg bg-primary/10">
          <FolderOpen aria-hidden className="size-5" />
        </span>
        File Manager System
      </div>
      <div className="w-full max-w-sm space-y-6 rounded-xl border bg-card p-6 shadow-sm">
        <div className="space-y-1 text-center">
          <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
          <p className="text-sm text-muted-foreground">{description}</p>
        </div>
        {children}
        {footer && (
          <p className="text-center text-sm text-muted-foreground">
            {footer.text}{' '}
            <Link href={footer.href} className="font-medium text-foreground underline underline-offset-4">{footer.link}</Link>
          </p>
        )}
      </div>
    </main>
  );
}
