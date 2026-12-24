import { toast } from 'sonner';
import { fullName, type FileItem } from '@/lib/files/types';

export async function copyText(text: string, message = 'Enlace copiado', failure = 'No se pudo copiar el enlace') {
  try {
    await navigator.clipboard.writeText(text);
    toast.success(message);
  } catch {
    toast.error(failure, { description: 'Ábrelo y cópialo desde el navegador.' });
  }
}

const MAX_BLOB_BYTES = 100 * 1024 * 1024;

/**
 * El navegador ignora `download` en enlaces de otro dominio y abre el archivo.
 * Se descarga aquí y se guarda con su nombre; si el proveedor no lo permite, se abre como antes.
 */
export async function downloadFile(file: FileItem) {
  // Sin `noopener` en las opciones: con él, open() devuelve siempre null
  const open = () => {
    const tab = window.open(file.url_file, '_blank');
    if (tab) tab.opener = null;
    else toast.error('No se pudo descargar', { description: 'Usa «Abrir en otra pestaña».' });
  };
  // Tendría que caber entero en memoria
  if (file.size_file > MAX_BLOB_BYTES) return open();
  // Solo si tarda: en descargas rápidas el aviso parpadearía
  let id: string | number | undefined;
  const slow = setTimeout(() => (id = toast.loading('Descargando…')), 1000);
  const finish = () => {
    clearTimeout(slow);
    if (id !== undefined) toast.dismiss(id);
  };
  try {
    const res = await fetch(file.url_file, { credentials: 'omit' });
    if (!res.ok) throw new Error(String(res.status));
    const url = URL.createObjectURL(await res.blob());
    const link = Object.assign(document.createElement('a'), { href: url, download: fullName(file) });
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 60_000);
    finish();
  } catch {
    finish();
    open();
  }
}
