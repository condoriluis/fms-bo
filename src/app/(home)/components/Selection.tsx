'use client';

import { Copy, FolderInput, Trash2, X } from 'lucide-react';
import { Button } from '@/components/ui';
import { fullName, type FileItem } from '@/lib/files/types';
import { plural } from '@/lib/labels';
import { copyText } from '../utils';
import type { Selection } from '../hooks/useSelection';

const boxClass =
  'size-4 cursor-pointer accent-primary outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50';

export function SelectFile({ file, selection, className = '' }: { file: FileItem; selection: Selection; className?: string }) {
  return (
    // El área de toque es mayor que la casilla
    <label className={`flex size-8 cursor-pointer items-center justify-center select-none max-md:size-11 ${className}`}>
      <input
        type="checkbox"
        aria-label={`Seleccionar ${fullName(file)}`}
        checked={selection.has(file.id_file)}
        onChange={(e) => selection.toggle(file.id_file, (e.nativeEvent as MouseEvent).shiftKey)}
        className={boxClass}
      />
    </label>
  );
}

export function SelectAll({ total, selection }: { total: number; selection: Selection }) {
  const count = selection.selected.length;
  return (
    <label className="flex size-8 cursor-pointer items-center justify-center">
      <input
        type="checkbox"
        aria-label="Seleccionar todos los que se ven"
        checked={count > 0 && count === total}
        ref={(input) => {
          if (input) input.indeterminate = count > 0 && count < total;
        }}
        onChange={selection.toggleAll}
        className={boxClass}
      />
    </label>
  );
}

export function SelectionBar({ selection, onMove, onDelete }: { selection: Selection; onMove: () => void; onDelete: () => void }) {
  const { selected } = selection;
  if (!selected.length) return null;
  const copy = () =>
    copyText(selected.map((f) => f.url_file).join('\n'), plural(selected.length, 'enlace copiado', 'enlaces copiados'));

  return (
    <div
      role="region"
      aria-label="Selección"
      className="sticky bottom-4 z-40 mx-auto flex w-fit max-w-full items-center gap-1 rounded-full border bg-popover py-1.5 pr-1.5 pl-4 text-sm shadow-lg"
    >
      <span role="status" className="mr-1 whitespace-nowrap tabular-nums">
        {selected.length}<span className="max-sm:sr-only"> {selected.length === 1 ? 'seleccionado' : 'seleccionados'}</span>
      </span>
      {([
        ['Copiar enlaces', Copy, copy],
        ['Mover', FolderInput, onMove],
        ['Eliminar', Trash2, onDelete],
      ] as const).map(([label, Icon, action]) => (
        <Button key={label} variant="ghost" size="sm" aria-label={`${label} seleccionados`} className="rounded-full max-md:size-11" onClick={action}>
          <Icon /> <span className="max-md:hidden">{label}</span>
        </Button>
      ))}
      <Button variant="ghost" size="icon" className="rounded-full max-md:size-11" aria-label="Cancelar selección" title="Cancelar selección" onClick={selection.clear}>
        <X />
      </Button>
    </div>
  );
}
