import { getExtension, stripExtension } from './formats';

/** Nombre único y seguro: dos archivos iguales no se sobrescriben. */
export function buildStorageKey(fileName: string) {
  const base =
    stripExtension(fileName)
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .slice(0, 60)
      .replace(/^-+|-+$/g, '') || 'archivo';
  return { ext: getExtension(fileName), key: `${base}-${crypto.randomUUID().slice(0, 8)}` };
}
