import { toast } from 'sonner';

export async function copyText(text: string, message = 'Enlace copiado') {
  try {
    await navigator.clipboard.writeText(text);
    toast.success(message);
  } catch {
    toast.error('No se pudo copiar el enlace', { description: 'Ábrelo y cópialo desde el navegador.' });
  }
}
