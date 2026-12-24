'use client';

import { useRef, useState } from 'react';
import type { FileItem } from '@/lib/files/types';

/** Selección ligada a la búsqueda actual: al cambiarla se vacía, para no actuar sobre lo que no se ve. */
export function useSelection(items: FileItem[], scope: string) {
  const [state, setState] = useState<{ scope: string; ids: ReadonlySet<number> }>({ scope, ids: new Set() });
  const last = useRef<number | null>(null);
  // Se vacía de verdad: volver a la búsqueda anterior no debe recuperarla
  if (state.scope !== scope) setState({ scope, ids: new Set() });
  const { ids } = state;
  const selected = items.filter((f) => ids.has(f.id_file));

  const save = (next: Set<number>) => setState({ scope, ids: next });

  return {
    selected,
    has: (id: number) => ids.has(id),
    /** Con `range`, aplica lo mismo a todos los que hay desde el último marcado. */
    toggle: (id: number, range = false) => {
      const next = new Set(ids);
      const add = !next.has(id);
      const from = range ? items.findIndex((f) => f.id_file === last.current) : -1;
      const to = items.findIndex((f) => f.id_file === id);
      const targets = from < 0 ? [id] : items.slice(Math.min(from, to), Math.max(from, to) + 1).map((f) => f.id_file);
      for (const target of targets) {
        if (add) next.add(target);
        else next.delete(target);
      }
      last.current = id;
      save(next);
    },
    toggleAll: () => save(selected.length === items.length ? new Set() : new Set(items.map((f) => f.id_file))),
    clear: () => save(new Set()),
  };
}

export type Selection = ReturnType<typeof useSelection>;
