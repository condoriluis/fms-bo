'use client';

import { useEffect, useRef, useState } from 'react';

/** Arrastrar sobre cualquier parte de la página, o pegar con Ctrl+V. */
export function useDropFiles(enabled: boolean, onFiles: (files: File[]) => void) {
  const [dragging, setDragging] = useState(false);
  const handler = useRef(onFiles);
  useEffect(() => {
    handler.current = onFiles;
  });

  useEffect(() => {
    if (!enabled) return;
    const controller = new AbortController();
    const { signal } = controller;
    // Se cuentan entradas y salidas: pasar sobre un elemento hijo no debe parpadear
    let depth = 0;
    const hasFiles = (e: DragEvent) => !!e.dataTransfer?.types.includes('Files');

    window.addEventListener('dragenter', (e) => {
      if (!hasFiles(e)) return;
      depth++;
      setDragging(true);
    }, { signal });
    window.addEventListener('dragover', (e) => hasFiles(e) && e.preventDefault(), { signal });
    window.addEventListener('dragleave', (e) => {
      if (!hasFiles(e)) return;
      depth = Math.max(0, depth - 1);
      if (!depth) setDragging(false);
    }, { signal });
    window.addEventListener('drop', (e) => {
      if (!hasFiles(e)) return;
      e.preventDefault();
      depth = 0;
      setDragging(false);
      handler.current(Array.from(e.dataTransfer!.files));
    }, { signal });
    window.addEventListener('paste', (e) => {
      const files = Array.from(e.clipboardData?.files ?? []);
      if (!files.length) return;
      e.preventDefault();
      handler.current(files);
    }, { signal });

    return () => controller.abort();
  }, [enabled]);

  return dragging;
}
