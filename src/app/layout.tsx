import type { Metadata } from 'next';

import '@/styles/globals.css';
import { RootProvider } from '@/providers';

const DESCRIPTION = 'Archivos organizados por carpetas, con su enlace listo para copiar';

export const metadata: Metadata = {
  title: { template: '%s | File Manager System', default: 'File Manager System' },
  description: DESCRIPTION,
  openGraph: { type: 'website', title: 'File Manager System', description: DESCRIPTION },
  robots: { index: false, follow: false },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang='es' suppressHydrationWarning>
      <body className='antialiased'>
        <RootProvider>
          {children}
        </RootProvider>
      </body>
    </html>
  );
}
