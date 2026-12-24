'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { DEFAULT_QUERY, parseFilesQuery, toSearchParams, type FilesQuery } from '@/lib/files/query';
import type { FileItem } from '@/lib/files/types';
import { fetchJson } from '@/lib/fetch-json';

export interface FilesPageData {
  items: FileItem[];
  nextCursor: string | null;
  total: number;
}

const fetchPage = (search: string, signal?: AbortSignal, cursor?: string) => {
  const params = new URLSearchParams(search);
  if (cursor) params.set('cursor', cursor);
  return fetchJson<FilesPageData>(`/api/archivos?${params}`, { signal }, 'No pudimos cargar los archivos');
};

/** Listado paginado. Los filtros están en la URL, así que atrás y adelante los recuperan. */
export function useFiles(initial: FilesPageData, initialSearch: string) {
  const searchParams = useSearchParams();
  const query = useMemo(() => parseFilesQuery(new URLSearchParams(searchParams)), [searchParams]);
  const search = toSearchParams(query).toString();

  const [data, setData] = useState({ ...initial, search: initialSearch });
  const [reloads, setReloads] = useState(0);
  // Un error solo vale para la petición que lo causó
  const [failure, setFailure] = useState<{ key: string; message: string } | null>(null);
  const key = `${reloads}|${search}`;
  const error = failure?.key === key ? failure.message : null;
  const [loadingMore, setLoadingMore] = useState(false);
  const loaded = useRef(`0|${initialSearch}`);

  useEffect(() => {
    if (loaded.current === key) return;
    const controller = new AbortController();
    fetchPage(search, controller.signal)
      .then((page) => {
        loaded.current = key;
        setData({ ...page, search });
        setFailure(null);
      })
      .catch((reason: Error) => {
        if (!controller.signal.aborted) setFailure({ key, message: reason.message });
      });
    return () => controller.abort();
  }, [search, key]);

  const setQuery = (patch: Partial<FilesQuery>, mode: 'push' | 'replace' = 'push') => {
    // Desde la URL real: dos cambios seguidos no se pisan
    const current = parseFilesQuery(new URLSearchParams(window.location.search));
    const next = toSearchParams({ ...current, ...patch }).toString();
    window.history[mode === 'push' ? 'pushState' : 'replaceState'](null, '', next ? `/?${next}` : '/');
  };

  const loadMore = async () => {
    if (!data.nextCursor || loadingMore) return;
    setLoadingMore(true);
    try {
      const page = await fetchPage(search, undefined, data.nextCursor);
      setData((prev) => {
        // Si los filtros cambiaron mientras tanto, esta página ya no corresponde
        if (prev.search !== search || prev.nextCursor !== data.nextCursor) return prev;
        return { ...prev, ...page, items: [...prev.items, ...page.items] };
      });
      setFailure(null);
    } catch (reason) {
      setFailure({ key, message: (reason as Error).message });
    } finally {
      setLoadingMore(false);
    }
  };

  return {
    query,
    /** Identifica la búsqueda actual. */
    search,
    setQuery,
    clearFilters: () => setQuery({ ...DEFAULT_QUERY, folderId: query.folderId, sort: query.sort }),
    items: data.items,
    total: data.total,
    hasMore: data.nextCursor !== null,
    loading: data.search !== search && !error,
    loadingMore,
    loadMore,
    error,
    reload: () => setReloads((n) => n + 1),
    updateItem: (id: number, patch: Partial<FileItem>) =>
      setData((prev) => ({
        ...prev,
        items: prev.items.map((f) => (f.id_file === id ? { ...f, ...patch } : f)),
      })),
    removeItems: (ids: number[]) =>
      setData((prev) => ({
        ...prev,
        items: prev.items.filter((f) => !ids.includes(f.id_file)),
        total: Math.max(0, prev.total - ids.length),
      })),
  };
}
