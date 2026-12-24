'use client';

import { useEffect, useRef, useState } from 'react';
import { ArrowUpDown, ChevronDown, LayoutGrid, List, Search, SlidersHorizontal, X } from 'lucide-react';
import {
  Button,
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogTitle,
  DialogTrigger,
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
  Input,
} from '@/components/ui';
import { KINDS, SORTS, type FilesQuery, type SortKey } from '@/lib/files/query';
import { folderLabel } from '@/lib/labels';
import { STORAGE_FOLDERS } from '@/lib/storage/rules';
import { cn } from '@/lib/utils';

export type ViewMode = 'list' | 'grid';
type SetQuery = (patch: Partial<FilesQuery>, mode?: 'push' | 'replace') => void;

const SEARCH_DELAY_MS = 300;

function SearchBox({ value, setQuery }: { value: string; setQuery: SetQuery }) {
  const [text, setText] = useState(value);
  const input = useRef<HTMLInputElement>(null);
  const committed = useRef(value);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);

  // La búsqueda también cambia al ir atrás o limpiar filtros
  useEffect(() => {
    if (value === committed.current) return;
    clearTimeout(timer.current);
    committed.current = value;
    setText(value);
  }, [value]);

  useEffect(() => {
    const focus = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement;
      if (e.key !== '/' || e.ctrlKey || e.metaKey || target.closest('input, textarea, [role=dialog], [role=menu]')) return;
      e.preventDefault();
      input.current?.focus();
    };
    document.addEventListener('keydown', focus);
    return () => {
      document.removeEventListener('keydown', focus);
      clearTimeout(timer.current);
    };
  }, []);

  const commit = (next: string) => {
    clearTimeout(timer.current);
    const q = next.trim().slice(0, 200);
    if (q === committed.current) return;
    committed.current = q;
    setQuery({ q }, 'replace');
  };

  const change = (next: string) => {
    setText(next);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => commit(next), SEARCH_DELAY_MS);
  };

  return (
    <div className="relative min-w-0 flex-1">
      <Search aria-hidden className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
      <Input
        ref={input}
        type="text"
        role="searchbox"
        aria-label="Buscar archivos"
        aria-keyshortcuts="/"
        placeholder="Buscar por nombre…"
        maxLength={200}
        value={text}
        onChange={(e) => change(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter') commit(text);
          if (e.key === 'Escape' && text) {
            setText('');
            commit('');
          }
        }}
        className="px-9 max-md:h-11"
      />
      {text && (
        <Button
          variant="ghost"
          size="icon"
          aria-label="Borrar búsqueda"
          className="absolute top-1/2 right-1 size-7 -translate-y-1/2"
          onClick={() => {
            setText('');
            commit('');
            input.current?.focus();
          }}
        >
          <X />
        </Button>
      )}
    </div>
  );
}

const triggerClass = 'justify-between font-normal max-md:h-11 max-md:w-full';

/** `modal` hace falta dentro de un diálogo, que si no retiene el foco y cierra el menú. */
function FilterMenus({ query, setQuery, modal = false }: { query: FilesQuery; setQuery: SetQuery; modal?: boolean }) {
  const kind = KINDS.find((k) => k.value === query.kind)?.label ?? 'todos';
  const folders =
    query.folders.length === 0
      ? 'todos'
      : query.folders.length === 1
        ? folderLabel(query.folders[0]!)
        : `${query.folders.length} elegidos`;

  return (
    <>
      <DropdownMenu modal={modal}>
        <DropdownMenuTrigger asChild>
          <Button variant="outline" className={triggerClass}>Tipo: {kind}<ChevronDown className="opacity-60" /></Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="start">
          <DropdownMenuRadioGroup
            value={query.kind ?? 'all'}
            onValueChange={(value) => setQuery({ kind: KINDS.find((k) => k.value === value)?.value ?? null })}
          >
            <DropdownMenuRadioItem value="all">Todos</DropdownMenuRadioItem>
            {KINDS.map((k) => (
              <DropdownMenuRadioItem key={k.value} value={k.value}>{k.label}</DropdownMenuRadioItem>
            ))}
          </DropdownMenuRadioGroup>
        </DropdownMenuContent>
      </DropdownMenu>

      <DropdownMenu modal={modal}>
        <DropdownMenuTrigger asChild>
          <Button variant="outline" className={triggerClass}>Origen: {folders}<ChevronDown className="opacity-60" /></Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="start">
          {STORAGE_FOLDERS.map((folder) => (
            <DropdownMenuCheckboxItem
              key={folder}
              checked={query.folders.includes(folder)}
              // Se pueden marcar varios sin que el menú se cierre
              onSelect={(e) => e.preventDefault()}
              onCheckedChange={(checked) =>
                setQuery({
                  folders: checked ? [...query.folders, folder] : query.folders.filter((f) => f !== folder),
                })
              }
            >
              {folderLabel(folder)}
            </DropdownMenuCheckboxItem>
          ))}
        </DropdownMenuContent>
      </DropdownMenu>

      <DropdownMenu modal={modal}>
        <DropdownMenuTrigger asChild>
          <Button variant="outline" aria-label={`Ordenar: ${SORTS.find((s) => s.value === query.sort)!.label}`} className={triggerClass}>
            <span className="flex items-center gap-2">
              <ArrowUpDown className="opacity-60" />
              {SORTS.find((s) => s.value === query.sort)!.label}
            </span>
            <ChevronDown className="opacity-60" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="start">
          <DropdownMenuRadioGroup value={query.sort} onValueChange={(sort) => setQuery({ sort: sort as SortKey })}>
            {SORTS.map((s) => (
              <DropdownMenuRadioItem key={s.value} value={s.value}>{s.label}</DropdownMenuRadioItem>
            ))}
          </DropdownMenuRadioGroup>
        </DropdownMenuContent>
      </DropdownMenu>
    </>
  );
}

function ViewToggle({ view, setView }: { view: ViewMode; setView: (view: ViewMode) => void }) {
  return (
    <div role="group" aria-label="Vista" className="flex shrink-0 rounded-md border p-0.5">
      {([['list', 'Vista de lista', List], ['grid', 'Vista de cuadrícula', LayoutGrid]] as const).map(([value, label, Icon]) => (
        <Button
          key={value}
          variant={view === value ? 'secondary' : 'ghost'}
          size="icon"
          aria-label={label}
          aria-pressed={view === value}
          title={label}
          className="size-7.5 rounded-sm max-md:size-9.5"
          onClick={() => setView(value)}
        >
          <Icon />
        </Button>
      ))}
    </div>
  );
}

interface FilesToolbarProps {
  query: FilesQuery;
  setQuery: SetQuery;
  view: ViewMode;
  setView: (view: ViewMode) => void;
}

export function FilesToolbar({ query, setQuery, view, setView }: FilesToolbarProps) {
  const active = (query.kind ? 1 : 0) + query.folders.length;

  return (
    <div className="flex items-center gap-2">
      <SearchBox value={query.q} setQuery={setQuery} />
      <div className="flex items-center gap-2 max-md:hidden">
        <FilterMenus query={query} setQuery={setQuery} />
      </div>
      <Dialog>
        <DialogTrigger asChild>
          <Button
            variant="outline"
            className="h-11 md:hidden"
            aria-label={active ? `Filtros, ${active} activos` : 'Filtros'}
          >
            <SlidersHorizontal />
            {active > 0 && <span className="text-xs tabular-nums">{active}</span>}
          </Button>
        </DialogTrigger>
        <DialogContent className={cn('top-auto bottom-0 max-w-full translate-y-0 rounded-b-none pb-8')}>
          <DialogTitle>Filtros y orden</DialogTitle>
          <DialogDescription className="sr-only">Elige qué archivos ver y en qué orden</DialogDescription>
          <FilterMenus query={query} setQuery={setQuery} modal />
          <DialogClose asChild><Button className="h-11">Ver resultados</Button></DialogClose>
        </DialogContent>
      </Dialog>
      <ViewToggle view={view} setView={setView} />
    </div>
  );
}

export function ActiveFilters({ query, setQuery, onClear }: { query: FilesQuery; setQuery: SetQuery; onClear: () => void }) {
  const chips: Array<{ key: string; label: string; remove: () => void }> = [];
  const kind = KINDS.find((k) => k.value === query.kind);
  if (kind) chips.push({ key: 'kind', label: kind.label, remove: () => setQuery({ kind: null }) });
  for (const folder of query.folders) {
    chips.push({
      key: folder,
      label: folderLabel(folder),
      remove: () => setQuery({ folders: query.folders.filter((f) => f !== folder) }),
    });
  }
  if (!chips.length) return null;

  return (
    <div className="flex flex-wrap items-center gap-2">
      {chips.map((chip) => (
        <Button
          key={chip.key}
          variant="secondary"
          size="sm"
          className="rounded-full"
          aria-label={`Quitar filtro ${chip.label}`}
          onClick={chip.remove}
        >
          {chip.label} <X />
        </Button>
      ))}
      <Button variant="ghost" size="sm" onClick={onClear}>Limpiar todo</Button>
    </div>
  );
}
