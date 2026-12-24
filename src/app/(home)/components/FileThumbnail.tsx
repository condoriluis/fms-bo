'use client';

import { useState } from 'react';
import { FileArchive, File as FileIcon, FileText, Film, Image as ImageIcon, Music, Play, type LucideIcon } from 'lucide-react';
import { formatByMime } from '@/lib/storage/formats';
import type { FileItem } from '@/lib/files/types';
import { cn } from '@/lib/utils';

const ICONS: Record<string, { icon: LucideIcon; color: string }> = {
  image: { icon: ImageIcon, color: 'text-emerald-600 dark:text-emerald-400' },
  video: { icon: Film, color: 'text-violet-600 dark:text-violet-400' },
  audio: { icon: Music, color: 'text-amber-600 dark:text-amber-400' },
  pdf: { icon: FileText, color: 'text-red-600 dark:text-red-400' },
  document: { icon: FileText, color: 'text-muted-foreground' },
  archive: { icon: FileArchive, color: 'text-orange-600 dark:text-orange-400' },
};
const FALLBACK = { icon: FileIcon, color: 'text-muted-foreground' };

export function MimeIcon({ mime, className }: { mime: string; className?: string }) {
  const kind = mime === 'application/pdf' ? 'pdf' : (formatByMime(mime)?.kind ?? '');
  const { icon: Icon, color } = ICONS[kind] ?? FALLBACK;
  return <Icon aria-hidden className={cn('size-5', color, className)} />;
}

/** Cloudinary puede servir una versión reducida; si falla se usa la original. */
function smallImageUrls(url: string, size: number): string[] {
  const small = url.replace(
    /^(https:\/\/res\.cloudinary\.com\/[^/]+\/image\/upload\/)/,
    `$1c_limit,w_${size},h_${size},f_auto,q_auto/`
  );
  return small === url ? [url] : [small, url];
}

const RECENT_MS = 60 * 60 * 1000;

interface FileThumbnailProps {
  file: FileItem;
  size: number;
  fit?: 'cover' | 'contain';
  className?: string;
  iconClassName?: string;
}

export function FileThumbnail({ file, size, fit = 'cover', className, iconClassName }: FileThumbnailProps) {
  const [failures, setFailures] = useState(0);
  const isVideo = file.type_file.startsWith('video/');
  const sources = file.type_file.startsWith('image/')
    ? smallImageUrls(file.url_file, size)
    : file.thumbnail_vimeo_file
      ? [file.thumbnail_vimeo_file]
      : [];
  const src = sources[failures];

  return (
    <span className={cn('relative flex items-center justify-center overflow-hidden bg-muted', className)}>
      {src ? (
        <>
          {/* eslint-disable-next-line @next/next/no-img-element -- next/image tiene coste por uso en Vercel */}
          <img
            key={src}
            src={src}
            alt=""
            width={size}
            height={size}
            loading="lazy"
            decoding="async"
            // El fallo puede ocurrir antes de que React esté activo
            ref={(img) => {
              if (img?.complete && img.naturalWidth === 0) setFailures((n) => Math.max(n, failures + 1));
            }}
            onError={() => setFailures((n) => Math.max(n, failures + 1))}
            className={cn('size-full', fit === 'cover' ? 'object-cover' : 'object-contain')}
          />
          {isVideo && (
            <span className="absolute flex size-1/2 max-h-10 max-w-10 items-center justify-center rounded-full bg-black/60 text-white">
              <Play aria-hidden className="size-1/2 fill-current" />
            </span>
          )}
        </>
      ) : (
        <MimeIcon mime={file.type_file} className={iconClassName} />
      )}
    </span>
  );
}

/** Vimeo tarda unos minutos en preparar un video recién subido. */
export const isProcessing = (file: FileItem) =>
  file.name_folder_file === 'Vimeo' &&
  !file.thumbnail_vimeo_file &&
  Date.now() - new Date(file.date_created_file).getTime() < RECENT_MS;
