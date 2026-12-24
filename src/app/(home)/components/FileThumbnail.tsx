'use client';

import { useEffect, useRef, useState } from 'react';
import { FileArchive, File as FileIcon, FileText, Film, Image as ImageIcon, Music, Play, type LucideIcon } from 'lucide-react';
import { formatByMime } from '@/lib/storage/formats';
import { thumbnailUrls } from '@/lib/files/thumbnail';
import type { FileItem } from '@/lib/files/types';
import type { Cover } from '@/lib/folders/tree';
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

/** Fotograma leído del propio video, para proveedores que no lo generan. Se pide al acercarse a la pantalla. */
function VideoFrame({ url, onError, className }: { url: string; onError: () => void; className: string }) {
  const video = useRef<HTMLVideoElement>(null);
  const [near, setNear] = useState(false);
  useEffect(() => {
    const observer = new IntersectionObserver(([entry]) => entry?.isIntersecting && setNear(true), { rootMargin: '200px' });
    observer.observe(video.current!);
    return () => observer.disconnect();
  }, []);
  return (
    <video
      ref={video}
      src={near ? `${url}#t=1` : undefined}
      preload="metadata"
      muted
      playsInline
      tabIndex={-1}
      aria-hidden
      onError={onError}
      // Un video sin imagen (solo sonido) o que el navegador no sabe leer
      onLoadedMetadata={(e) => !e.currentTarget.videoWidth && onError()}
      className={className}
    />
  );
}

const RECENT_MS = 60 * 60 * 1000;

interface FileThumbnailProps {
  file: Cover;
  size: number;
  fit?: 'cover' | 'contain';
  className?: string;
  iconClassName?: string;
  /** Sin el símbolo de reproducción en los videos. */
  plain?: boolean;
}

export function FileThumbnail({ file, size, fit = 'cover', className, iconClassName, plain }: FileThumbnailProps) {
  const [failures, setFailures] = useState(0);
  const isVideo = file.type_file.startsWith('video/');
  const sources = thumbnailUrls(file, size);
  const src = sources[failures];
  const fromVideo = isVideo && file.name_folder_file !== 'Vimeo' && failures === sources.length;
  const failed = () => setFailures((n) => Math.max(n, failures + 1));
  const mediaClass = cn('size-full', fit === 'cover' ? 'object-cover' : 'object-contain');

  return (
    <span className={cn('relative flex items-center justify-center overflow-hidden bg-muted', className)}>
      {src ? (
        // eslint-disable-next-line @next/next/no-img-element -- next/image tiene coste por uso en Vercel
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
            if (img?.complete && img.naturalWidth === 0) failed();
          }}
          onError={failed}
          className={mediaClass}
        />
      ) : fromVideo ? (
        <VideoFrame url={file.url_file} onError={failed} className={mediaClass} />
      ) : (
        <MimeIcon mime={file.type_file} className={iconClassName} />
      )}
      {!plain && isVideo && (src || fromVideo) && (
        <span className="absolute flex size-1/2 max-h-10 max-w-10 items-center justify-center rounded-full bg-black/60 text-white">
          <Play aria-hidden className="size-1/2 fill-current" />
        </span>
      )}
    </span>
  );
}

/** Vimeo tarda unos minutos en preparar un video recién subido. */
export const isProcessing = (file: FileItem) =>
  file.name_folder_file === 'Vimeo' &&
  !file.thumbnail_vimeo_file &&
  Date.now() - new Date(file.date_created_file).getTime() < RECENT_MS;
