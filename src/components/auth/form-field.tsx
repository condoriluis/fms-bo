'use client';

import { useState } from 'react';
import { Eye, EyeOff } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';

interface FormFieldProps extends React.ComponentProps<typeof Input> {
  id: string;
  label: string;
  error?: string;
  help?: string;
}

/** Campo con etiqueta, ayuda y error enlazados para lectores de pantalla. */
export function FormField({ id, label, error, help, type, ...props }: FormFieldProps) {
  const [visible, setVisible] = useState(false);
  const isPassword = type === 'password';
  const describedBy = [error && `${id}-error`, help && `${id}-help`].filter(Boolean).join(' ') || undefined;

  return (
    <div className="space-y-2">
      <Label htmlFor={id}>{label}</Label>
      <div className="relative">
        <Input
          id={id}
          type={isPassword && visible ? 'text' : type}
          aria-invalid={!!error}
          aria-describedby={describedBy}
          className={isPassword ? 'h-11 pr-12' : 'h-11'}
          {...props}
        />
        {isPassword && (
          <Button
            variant="ghost"
            size="icon"
            type="button"
            aria-label={`Mostrar ${label.toLowerCase()}`}
            aria-pressed={visible}
            onClick={() => setVisible(!visible)}
            className="absolute top-1/2 right-1 -translate-y-1/2 text-muted-foreground"
          >
            {visible ? <EyeOff /> : <Eye />}
          </Button>
        )}
      </div>
      {help && <p id={`${id}-help`} className="text-xs text-muted-foreground">{help}</p>}
      {error && <p id={`${id}-error`} role="alert" className="text-sm text-destructive">{error}</p>}
    </div>
  );
}
