import { X } from 'lucide-react';
import { Button } from '@/components/ui';
import type { UploadFile } from '@/lib/constants/typeFile';

/** Estado de un archivo en cola: listo, subiendo (con porcentaje) o con error. */
export function UploadStatus({ file }: { file: UploadFile }) {
  if (file.status === 'uploading') {
    const percent = file.progress ?? 0;
    return (
      <div className="min-w-28 space-y-1">
        <div
          role="progressbar"
          aria-label={`Subiendo ${file.name_file}`}
          aria-valuenow={percent}
          aria-valuemin={0}
          aria-valuemax={100}
          className="h-1.5 overflow-hidden rounded-full bg-muted"
        >
          <div className="h-full bg-blue-600 transition-[width]" style={{ width: `${percent}%` }} />
        </div>
        <span className="text-xs tabular-nums text-muted-foreground">
          {percent < 100 ? `Subiendo ${percent} %` : 'Guardando…'}
        </span>
      </div>
    );
  }

  if (file.error) {
    return <span className="block text-xs text-destructive">{file.error}</span>;
  }

  return <span className="text-xs italic text-muted-foreground">Listo para subir</span>;
}

export function RemoveFromQueue({ file, onRemove }: { file: UploadFile; onRemove: (file: UploadFile) => void }) {
  const label = file.status === 'uploading' ? 'Cancelar' : 'Quitar';
  return (
    <Button
      type="button"
      variant="ghost"
      size="sm"
      aria-label={`${label} ${file.name_file}`}
      className="h-8 cursor-pointer px-2 text-destructive hover:text-destructive"
      onClick={() => onRemove(file)}
    >
      <X className="size-4" /> {label}
    </Button>
  );
}
