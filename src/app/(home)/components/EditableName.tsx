'use client';

import { useRef, useState } from 'react';
import { Pencil } from 'lucide-react';
import { toast } from 'sonner';
import { Input } from '@/components/ui';
import { cn } from '@/lib/utils';

interface EditableNameProps {
  name: string;
  canEdit: boolean;
  /** Devuelve false si no se pudo guardar: se recupera el nombre anterior. */
  onSave: (name: string) => boolean | Promise<boolean>;
  className?: string;
}

/**
 * El borrador es local: la lista no se filtra ni se reordena mientras se escribe.
 */
export function EditableName({ name, canEdit, onSave, className }: EditableNameProps) {
  const [draft, setDraft] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const finished = useRef(false);

  const start = () => {
    finished.current = false;
    setDraft(name);
  };

  const finish = async (save: boolean) => {
    // Enter y Escape cierran el campo, lo que también dispara blur
    if (finished.current || draft === null) return;
    finished.current = true;

    const next = draft.trim();
    if (save && !next) toast.error('El nombre no puede estar vacío');
    if (save && next && next !== name) {
      setSaving(true);
      await onSave(next);
      setSaving(false);
    }
    setDraft(null);
  };

  if (draft !== null) {
    return (
      <Input
        autoFocus
        value={draft}
        maxLength={200}
        disabled={saving}
        aria-label={`Nuevo nombre de ${name}`}
        onFocus={(e) => e.target.select()}
        onChange={(e) => setDraft(e.target.value)}
        onBlur={() => finish(true)}
        onKeyDown={(e) => {
          if (e.key === 'Enter') finish(true);
          if (e.key === 'Escape') finish(false);
        }}
        className={cn('h-8 text-sm', className)}
      />
    );
  }

  if (!canEdit) {
    return (
      <span className={cn('block truncate text-sm', className)} title={name}>
        {name}
      </span>
    );
  }

  return (
    <button
      type="button"
      onClick={start}
      title={name}
      aria-label={`Renombrar ${name}`}
      className={cn(
        'group/name flex h-8 max-w-full min-w-0 cursor-pointer items-center gap-2 rounded-md px-2 -mx-2 text-left text-sm hover:bg-accent focus-visible:ring-[3px] focus-visible:ring-ring/50 outline-none',
        className
      )}
    >
      <span className="truncate">{name}</span>
      <Pencil className="size-3.5 shrink-0 text-muted-foreground" />
    </button>
  );
}
