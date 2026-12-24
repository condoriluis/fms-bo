'use client';

import { useState } from 'react';
import { Folder, Home } from 'lucide-react';
import { FormDialog, sendJson, useSubmit } from '@/components/dialogs/form-dialog';
import { Input, Label, RadioGroup, RadioGroupItem } from '@/components/ui';
import { filesLabel, type FileItem } from '@/lib/files/types';
import { childrenOf, flattenTree, getPlacementIssue, pathTo, type FolderItem } from '@/lib/folders/tree';

const ROOT = 'root';
const toId = (value: string) => (value === ROOT ? null : Number(value));

function FolderPicker({ folders, value, onChange, isDisabled }: {
  folders: FolderItem[];
  value: string;
  onChange: (value: string) => void;
  isDisabled: (id: number | null) => boolean;
}) {
  const options = [
    { id: null, name: 'Archivos (sin carpeta)', level: 0 },
    ...flattenTree(folders).map(({ folder, level }) => ({ id: folder.id, name: folder.name, level: level + 1 })),
  ];
  return (
    <RadioGroup aria-label="Carpeta de destino" value={value} onValueChange={onChange} className="max-h-72 gap-0 overflow-y-auto rounded-md border p-1">
      {options.map(({ id, name, level }) => {
        const key = id === null ? ROOT : String(id);
        const Icon = id === null ? Home : Folder;
        return (
          <Label
            key={key}
            htmlFor={`destino-${key}`}
            style={{ paddingLeft: `${0.5 + level * 1.25}rem` }}
            className="min-h-9 min-w-0 cursor-pointer rounded-md py-1.5 pr-2 leading-normal font-normal has-[:disabled]:cursor-default has-[:disabled]:opacity-50 has-[[data-state=checked]]:bg-accent max-md:min-h-11"
          >
            <RadioGroupItem id={`destino-${key}`} value={key} aria-label={name} disabled={isDisabled(id)} />
            <Icon aria-hidden className="size-4 shrink-0 text-muted-foreground" />
            <span className="truncate">{name}</span>
          </Label>
        );
      })}
    </RadioGroup>
  );
}

export function FolderNameDialog({ folder, parent, onClose, onDone }: {
  /** Sin carpeta, se crea una nueva dentro de `parent`. */
  folder?: FolderItem;
  parent: number | null;
  onClose: () => void;
  onDone: () => void;
}) {
  const [name, setName] = useState(folder?.name ?? '');
  const form = useSubmit(async () => {
    const next = name.trim();
    if (!next) throw new Error('El nombre no puede estar vacío');
    if (folder) await sendJson(`/api/carpetas/${folder.id}`, 'PATCH', { name: next });
    else await sendJson('/api/carpetas', 'POST', { name: next, parent_id: parent });
  }, onDone);

  return (
    <FormDialog
      title={folder ? 'Renombrar carpeta' : 'Nueva carpeta'}
      description="Las carpetas solo organizan la lista: los enlaces de los archivos no cambian."
      submitLabel={folder ? 'Guardar' : 'Crear carpeta'}
      form={form}
      onClose={onClose}
    >
      <div className="grid gap-2">
        <Label htmlFor="folder-name">Nombre</Label>
        <Input
          id="folder-name"
          autoFocus
          value={name}
          maxLength={100}
          readOnly={form.busy}
          aria-invalid={!!form.error}
          aria-describedby={form.error ? 'form-error' : undefined}
          onFocus={(e) => e.target.select()}
          onChange={(e) => setName(e.target.value)}
        />
      </div>
    </FormDialog>
  );
}

export function MoveDialog({ item, folders, onClose, onDone }: {
  item: { type: 'files'; files: FileItem[] } | { type: 'folder'; folder: FolderItem };
  folders: FolderItem[];
  onClose: () => void;
  onDone: (target: number | null) => void;
}) {
  const [value, setValue] = useState('');
  const form = useSubmit(
    () =>
      item.type === 'files'
        ? sendJson('/api/archivos/lote', 'POST', { action: 'move', ids: item.files.map((f) => f.id_file), folder_id: toId(value) })
        : sendJson(`/api/carpetas/${item.folder.id}`, 'PATCH', { parent_id: toId(value) }),
    () => onDone(toId(value))
  );

  return (
    <FormDialog
      title={`Mover ${item.type === 'folder' ? `«${item.folder.name}»` : filesLabel(item.files)}`}
      description={folders.length ? 'Elige la carpeta de destino. Los enlaces no cambian.' : 'Aún no hay carpetas. Crea una con «Nueva carpeta».'}
      submitLabel="Mover aquí"
      disabled={!value}
      form={form}
      onClose={onClose}
    >
      {folders.length > 0 && (
        <FolderPicker
          folders={folders}
          value={value}
          onChange={setValue}
          isDisabled={(id) =>
            item.type === 'files'
              ? item.files.every((f) => f.folder_id === id)
              : id === item.folder.parent_id || getPlacementIssue(folders, item.folder.id, id) !== null
          }
        />
      )}
    </FormDialog>
  );
}

export function DeleteFolderDialog({ folder, folders, onClose, onDone }: {
  folder: FolderItem;
  folders: FolderItem[];
  onClose: () => void;
  onDone: () => void;
}) {
  const children = childrenOf(folders, folder.id);
  const hasContent = folder.files > 0 || children.length > 0;
  const [value, setValue] = useState(folder.parent_id === null ? ROOT : String(folder.parent_id));
  const form = useSubmit(
    () => sendJson(`/api/carpetas/${folder.id}`, 'DELETE', hasContent ? { move_to: toId(value) } : {}),
    onDone
  );

  return (
    <FormDialog
      title={`¿Eliminar la carpeta «${folder.name}»?`}
      description={hasContent ? 'No se borra ningún archivo. Elige a dónde mover lo que contiene.' : 'La carpeta está vacía.'}
      submitLabel={hasContent ? 'Mover contenido y eliminar' : 'Eliminar'}
      destructive
      form={form}
      onClose={onClose}
    >
      {hasContent && (
        <FolderPicker
          folders={folders}
          value={value}
          onChange={setValue}
          isDisabled={(id) =>
            pathTo(folders, id).some((f) => f.id === folder.id) ||
            children.some((child) => getPlacementIssue(folders, child.id, id) !== null)
          }
        />
      )}
    </FormDialog>
  );
}
