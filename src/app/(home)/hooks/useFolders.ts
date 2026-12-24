'use client';

import { useState } from 'react';
import { toast } from 'sonner';
import { fetchJson } from '@/lib/fetch-json';
import type { FolderItem } from '@/lib/folders/tree';

export function useFolders(initial: FolderItem[]) {
  const [folders, setFolders] = useState(initial);
  const reload = () =>
    fetchJson<{ folders: FolderItem[] }>('/api/carpetas', {}, 'No pudimos actualizar las carpetas')
      .then((data) => setFolders(data.folders))
      .catch((error: Error) => {
        toast.error(error.message);
      });
  return { folders, reload };
}
