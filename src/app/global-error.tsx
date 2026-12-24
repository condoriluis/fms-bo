'use client';

export default function GlobalError({ reset }: { error: Error; reset: () => void }) {
  return (
    <html lang="es">
      <body style={{ fontFamily: 'system-ui, sans-serif', textAlign: 'center', padding: '20vh 1rem' }}>
        <h1>Algo salió mal</h1>
        <p>No pudimos mostrar la aplicación.</p>
        <button type="button" onClick={reset}>Reintentar</button>
      </body>
    </html>
  );
}
