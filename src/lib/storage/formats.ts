export type FileKind = 'image' | 'video' | 'audio' | 'document' | 'archive';

export interface FileFormat {
  mime: string;
  exts: readonly string[];
  aliases?: readonly string[];
  kind: FileKind;
}

/** Única lista de formatos: de aquí salen el selector, la validación y los filtros. */
export const FORMATS: readonly FileFormat[] = [
  { mime: 'image/jpeg', exts: ['jpg', 'jpeg', 'jfif'], aliases: ['image/jpg'], kind: 'image' },
  { mime: 'image/png', exts: ['png'], kind: 'image' },
  { mime: 'image/gif', exts: ['gif'], kind: 'image' },
  { mime: 'image/webp', exts: ['webp'], kind: 'image' },
  { mime: 'video/mp4', exts: ['mp4', 'm4v'], aliases: ['video/x-m4v'], kind: 'video' },
  { mime: 'video/webm', exts: ['webm'], kind: 'video' },
  { mime: 'video/quicktime', exts: ['mov'], kind: 'video' },
  { mime: 'video/x-msvideo', exts: ['avi'], aliases: ['video/avi', 'video/msvideo'], kind: 'video' },
  { mime: 'video/x-matroska', exts: ['mkv'], aliases: ['video/matroska'], kind: 'video' },
  { mime: 'video/x-ms-wmv', exts: ['wmv'], kind: 'video' },
  { mime: 'video/mpeg', exts: ['mpeg', 'mpg'], kind: 'video' },
  { mime: 'video/ogg', exts: ['ogv'], kind: 'video' },
  { mime: 'video/3gpp', exts: ['3gp'], kind: 'video' },
  { mime: 'audio/mpeg', exts: ['mp3'], aliases: ['audio/mp3'], kind: 'audio' },
  { mime: 'audio/wav', exts: ['wav'], aliases: ['audio/x-wav', 'audio/wave', 'audio/vnd.wave'], kind: 'audio' },
  { mime: 'audio/aac', exts: ['aac'], aliases: ['audio/vnd.dlna.adts', 'audio/x-aac'], kind: 'audio' },
  { mime: 'audio/mp4', exts: ['m4a'], aliases: ['audio/x-m4a', 'audio/m4a'], kind: 'audio' },
  { mime: 'audio/ogg', exts: ['ogg', 'oga'], kind: 'audio' },
  { mime: 'audio/flac', exts: ['flac'], aliases: ['audio/x-flac'], kind: 'audio' },
  { mime: 'application/pdf', exts: ['pdf'], kind: 'document' },
  { mime: 'text/plain', exts: ['txt'], kind: 'document' },
  {
    mime: 'application/zip',
    exts: ['zip'],
    aliases: ['application/x-zip-compressed', 'application/x-zip'],
    kind: 'archive',
  },
];

export const ACCEPT = FORMATS.flatMap((f) => f.exts.map((e) => `.${e}`)).join(',');

export const getExtension = (fileName: string) => {
  const match = /[^/\\]\.([a-z0-9]{1,10})$/i.exec(fileName);
  return match ? match[1]!.toLowerCase() : '';
};

export const stripExtension = (fileName: string) => fileName.replace(/(.)\.[^/.]+$/, '$1');

export const formatByMime = (mime: string) =>
  FORMATS.find((f) => f.mime === mime || f.aliases?.includes(mime)) ?? null;

/** Convierte alias (p. ej. el ZIP de Windows) a su tipo canónico. */
export const canonicalMime = (mime: string) => formatByMime(mime)?.mime ?? mime;

/** Extensiones que un navegador ejecutaría al abrir el enlace. */
export const isActiveContent = (ext: string) => /^(x?html?|xht|svgz?|xml|m?js|php|exe)$/i.test(ext);

/** Algunos navegadores no informan el tipo: en ese caso se deduce por la extensión. */
export function resolveFormat(fileName: string, mime: string): FileFormat | null {
  const ext = getExtension(fileName);
  if (isActiveContent(ext)) return null;
  const clean = mime.split(';')[0]!.trim().toLowerCase();
  if (clean && clean !== 'application/octet-stream') return formatByMime(clean);
  return FORMATS.find((f) => f.exts.includes(ext)) ?? null;
}

const ascii = (bytes: Uint8Array, start: number, end: number) =>
  String.fromCharCode(...bytes.subarray(start, end));

const isImage = (bytes: Uint8Array) =>
  (bytes[0] === 0x89 && ascii(bytes, 1, 4) === 'PNG') ||
  (bytes[0] === 0xff && bytes[1] === 0xd8) ||
  ascii(bytes, 0, 4) === 'GIF8' ||
  (ascii(bytes, 0, 4) === 'RIFF' && ascii(bytes, 8, 12) === 'WEBP');

/** Comprueba los primeros bytes: el nombre y el tipo los declara el cliente. */
export function matchesSignature(bytes: Uint8Array, mime: string): boolean {
  switch (mime) {
    case 'image/png':
    case 'image/jpeg':
    case 'image/gif':
    case 'image/webp':
      // Es habitual una foto JPEG con nombre .png: basta con que sea una imagen
      return isImage(bytes);
    case 'application/pdf':
      return ascii(bytes, 0, 1024).includes('%PDF-');
    case 'application/zip':
      return ascii(bytes, 0, 2) === 'PK';
    default:
      return !/^\s*<(!doctype|html|script|svg|\?xml)/i.test(ascii(bytes, 0, 256).replace(/^\xEF\xBB\xBF/, ''));
  }
}
