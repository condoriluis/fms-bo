'use client';

import { useState } from 'react';
import { Loader2 } from 'lucide-react';
import {
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui';
import { fetchJson } from '@/lib/fetch-json';

const FALLBACK = 'No se pudo completar la acción';
export const sendJson = <T = unknown>(url: string, method: string, body?: unknown) =>
  fetchJson<T>(
    url,
    body === undefined ? { method } : { method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) },
    FALLBACK
  );

/** Envío de un formulario: evita el doble envío y muestra el motivo del fallo. */
export function useSubmit(action: () => Promise<unknown>, onDone?: () => void) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await action();
    } catch (reason) {
      setError((reason as Error).message);
      setBusy(false);
      return;
    }
    onDone?.();
  };
  return { busy, error, submit };
}

interface FormDialogProps {
  title: string;
  description: string;
  submitLabel: string;
  destructive?: boolean;
  disabled?: boolean;
  form: ReturnType<typeof useSubmit>;
  onClose: () => void;
  children?: React.ReactNode;
}

export function FormDialog({ title, description, submitLabel, destructive, disabled, form, onClose, children }: FormDialogProps) {
  return (
    <Dialog open onOpenChange={(open) => !open && !form.busy && onClose()}>
      <DialogContent className="max-h-[95dvh] grid-cols-1 overflow-y-auto" onCloseAutoFocus={(e) => e.preventDefault()}>
        <form onSubmit={form.submit} className="grid min-w-0 gap-4">
          <DialogHeader>
            <DialogTitle className="pr-8 leading-snug break-words">{title}</DialogTitle>
            <DialogDescription>{description}</DialogDescription>
          </DialogHeader>
          {children}
          {form.error && <p id="form-error" role="alert" className="text-sm text-destructive">{form.error}</p>}
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose} disabled={form.busy}>Cancelar</Button>
            <Button type="submit" variant={destructive ? 'destructive' : 'default'} disabled={form.busy || disabled}>
              {form.busy && <Loader2 className="animate-spin" />}
              {submitLabel}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
