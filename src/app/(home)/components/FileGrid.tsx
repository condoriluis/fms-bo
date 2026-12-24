import { fullName, type FileItem } from '@/lib/files/types';
import { formatBytes } from '@/lib/format';
import { FileActions, fileKeys, type FileHandlers } from './FileActions';
import { FileThumbnail, isProcessing } from './FileThumbnail';
import { FolderTag } from './FolderTag';
import { Place } from './Folders';
import { SelectFile } from './Selection';

interface FileGridProps extends FileHandlers {
  items: FileItem[];
  placeOf: (file: FileItem) => string | undefined;
}

export function FileGrid({ items, placeOf, ...handlers }: FileGridProps) {
  return (
    <ul aria-label="Lista de archivos" className="grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
      {items.map((file) => (
        <li key={file.id_file} className="relative flex min-w-0 flex-col overflow-hidden rounded-lg border bg-card has-[input:checked]:border-primary">
          {handlers.canEdit && (
            <SelectFile file={file} selection={handlers.selection} className="absolute top-1.5 left-1.5 z-10 rounded-md bg-background/85" />
          )}
          <button
            type="button"
            data-file-id={file.id_file}
            aria-label={`Ver ${fullName(file)}`}
            onClick={() => handlers.onPreview(file)}
            onKeyDown={fileKeys(file, handlers)}
            className="cursor-pointer outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:ring-inset"
          >
            <FileThumbnail
              file={file}
              size={480}
              fit={/image\/(png|webp|gif)/.test(file.type_file) ? 'contain' : 'cover'}
              className="aspect-4/3 w-full"
              iconClassName="size-12"
            />
          </button>
          <div className="p-3 pb-1">
            <p className="flex min-w-0 text-sm font-medium" title={fullName(file)}>
              <span className="truncate">{file.name_file}</span>
              <span className="shrink-0 font-normal text-muted-foreground">
                {file.extension_file && `.${file.extension_file.replace(/^\./, '')}`}
              </span>
            </p>
            <p className="mt-0.5 flex items-center gap-1.5 text-xs text-muted-foreground">
              <FolderTag folder={file.name_folder_file} />
              <span aria-hidden>·</span>
              <span className="truncate">{isProcessing(file) ? 'Procesando' : formatBytes(file.size_file)}</span>
            </p>
            <Place name={placeOf(file)} />
          </div>
          <div className="mt-auto px-1 pb-1"><FileActions file={file} {...handlers} /></div>
        </li>
      ))}
    </ul>
  );
}
