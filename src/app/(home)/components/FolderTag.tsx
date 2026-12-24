import { folderColor, folderLabel } from '@/lib/labels';
import { cn } from '@/lib/utils';

export function FolderTag({ folder, className }: { folder: string; className?: string }) {
  return (
    <span className={cn('inline-flex items-center gap-1.5 whitespace-nowrap', className)}>
      <span aria-hidden className={cn('size-2 shrink-0 rounded-full', folderColor(folder))} />
      {folderLabel(folder)}
    </span>
  );
}
