'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowLeft, Copy, Link2, MoreVertical, Shield, ShieldOff, Trash2, UserCheck, UserPlus, UserX } from 'lucide-react';
import { toast } from 'sonner';
import { FormDialog, sendJson, useSubmit } from '@/components/dialogs/form-dialog';
import {
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
  Input,
  Label,
  RadioGroup,
  RadioGroupItem,
} from '@/components/ui';
import { formatDateTime } from '@/lib/format';
import { plural, roleLabel } from '@/lib/labels';
import type { UserItem } from '@/lib/user-admin';
import { copyText } from '../utils';

type Action = 'link' | 'role' | 'active' | 'delete';
type OpenDialog = { type: 'new' } | { type: Action; user: UserItem } | { type: 'token'; name: string; token: string };

const statusOf = (user: UserItem) => (!user.active ? 'Desactivado' : user.pending ? 'Invitación pendiente' : 'Activo');

export function UsersClient({ users, currentId, linkHours }: { users: UserItem[]; currentId: number; linkHours: number }) {
  const router = useRouter();
  const [dialog, setDialog] = useState<OpenDialog | null>(null);
  const [opener, setOpener] = useState('nuevo-usuario');

  const close = () => {
    setDialog(null);
    // Si la fila ya no existe, el foco vuelve al título
    setTimeout(() => (document.getElementById(opener) ?? document.querySelector('h1'))?.focus());
  };
  const done = (message: string) => {
    close();
    router.refresh();
    toast.success(message);
  };
  const showToken = (name: string, token: string) => {
    setDialog({ type: 'token', name, token });
    router.refresh();
  };

  return (
    <div className="container space-y-4 py-6">
      <Button asChild variant="ghost" size="sm" className="-ml-2 max-md:h-11">
        <Link href="/"><ArrowLeft /> Volver a los archivos</Link>
      </Button>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 tabIndex={-1} className="text-2xl font-semibold tracking-tight outline-none">Usuarios</h1>
          <p aria-live="polite" className="text-sm text-muted-foreground">{plural(users.length, 'cuenta', 'cuentas')}</p>
        </div>
        <Button
          id="nuevo-usuario"
          className="max-md:h-11"
          onClick={() => {
            setOpener('nuevo-usuario');
            setDialog({ type: 'new' });
          }}
        >
          <UserPlus /> Nuevo usuario
        </Button>
      </div>

      <ul aria-label="Usuarios" className="divide-y rounded-lg border bg-card">
        {users.map((user) => (
          <li key={user.id} className="flex items-center gap-3 px-4 py-3">
            <div className="min-w-0 flex-1 text-sm">
              <p className="truncate font-medium">
                {user.name}
                {user.id === currentId && <span className="font-normal text-muted-foreground"> (tú)</span>}
              </p>
              <p className="truncate text-muted-foreground">{user.email}</p>
              <p className="text-xs text-muted-foreground">
                {roleLabel(user.role)} · <span className={user.active && !user.pending ? '' : 'font-medium text-foreground'}>{statusOf(user)}</span>
                {!user.pending && (
                  <span className="max-md:block">
                    <span className="max-md:hidden"> · </span>
                    {user.last_login_at ? `Último acceso: ${formatDateTime(user.last_login_at)}` : 'Sin accesos registrados'}
                  </span>
                )}
              </p>
            </div>
            {user.id !== currentId && (
              <UserMenu
                user={user}
                onSelect={(type) => {
                  setOpener(`acciones-${user.id}`);
                  setDialog({ type, user });
                }}
              />
            )}
          </li>
        ))}
      </ul>

      {dialog?.type === 'new' && <NewUserDialog onClose={close} onDone={showToken} />}
      {dialog?.type === 'token' && <TokenDialog {...dialog} hours={linkHours} onClose={close} />}
      {dialog && 'user' in dialog && (
        <ConfirmDialog action={dialog.type} user={dialog.user} hours={linkHours} onClose={close} onDone={done} onToken={showToken} />
      )}
    </div>
  );
}

function UserMenu({ user, onSelect }: { user: UserItem; onSelect: (action: Action) => void }) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button id={`acciones-${user.id}`} variant="ghost" size="icon" className="max-md:size-11" aria-label={`Acciones de ${user.name}`}>
          <MoreVertical />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="max-md:min-w-56">
        {user.active && (
          <DropdownMenuItem onSelect={() => onSelect('link')}>
            <Link2 /> {user.pending ? 'Nuevo enlace de invitación' : 'Enlace para cambiar la contraseña'}
          </DropdownMenuItem>
        )}
        <DropdownMenuItem onSelect={() => onSelect('role')}>
          {user.role === 'ADMIN' ? <><ShieldOff /> Quitar administrador</> : <><Shield /> Hacer administrador</>}
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        {user.pending ? (
          <DropdownMenuItem variant="destructive" onSelect={() => onSelect('delete')}><Trash2 /> Eliminar invitación</DropdownMenuItem>
        ) : user.active ? (
          <DropdownMenuItem variant="destructive" onSelect={() => onSelect('active')}><UserX /> Desactivar</DropdownMenuItem>
        ) : (
          <DropdownMenuItem onSelect={() => onSelect('active')}><UserCheck /> Reactivar</DropdownMenuItem>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function ConfirmDialog({ action, user, hours, onClose, onDone, onToken }: {
  action: Action;
  user: UserItem;
  hours: number;
  onClose: () => void;
  onDone: (message: string) => void;
  onToken: (name: string, token: string) => void;
}) {
  const { name } = user;
  const url = `/api/usuarios/${user.id}`;
  const toAdmin = user.role !== 'ADMIN';
  const options = {
    link: {
      title: `Crear enlace para ${name}`,
      description: `Con él podrá elegir ${user.pending ? 'su' : 'una nueva'} contraseña durante ${hours} horas. Si había otro enlace, dejará de funcionar.`,
      label: 'Crear enlace',
      run: async () => onToken(name, (await sendJson<{ token: string }>(`${url}/enlace`, 'POST')).token),
    },
    role: {
      title: toAdmin ? `¿Hacer administrador a ${name}?` : `¿Quitar el rol de administrador a ${name}?`,
      description: toAdmin
        ? 'Podrá subir, mover y eliminar archivos, y gestionar a los demás usuarios.'
        : 'Solo podrá ver, copiar y descargar archivos.',
      label: toAdmin ? 'Hacer administrador' : 'Quitar administrador',
      run: async () => {
        await sendJson(url, 'PATCH', { role: toAdmin ? 'ADMIN' : 'USER' });
        onDone(toAdmin ? `${name} ahora es administrador` : `${name} ya no es administrador`);
      },
    },
    active: {
      title: user.active ? `¿Desactivar a ${name}?` : `¿Reactivar a ${name}?`,
      description: user.active
        ? 'Se cerrará su sesión y no podrá volver a entrar hasta que lo reactives. Sus archivos no cambian.'
        : 'Podrá volver a entrar con la contraseña que tenía.',
      label: user.active ? 'Desactivar' : 'Reactivar',
      run: async () => {
        await sendJson(url, 'PATCH', { active: !user.active });
        onDone(user.active ? `${name} se desactivó` : `${name} se reactivó`);
      },
    },
    delete: {
      title: `¿Eliminar la invitación de ${name}?`,
      description: 'El enlace que le hayas enviado dejará de funcionar.',
      label: 'Eliminar invitación',
      run: async () => {
        await sendJson(url, 'DELETE');
        onDone(`Invitación de ${name} eliminada`);
      },
    },
  }[action];
  const form = useSubmit(options.run);
  return (
    <FormDialog
      title={options.title}
      description={options.description}
      submitLabel={options.label}
      destructive={action === 'delete' || (action === 'active' && user.active)}
      form={form}
      onClose={onClose}
    />
  );
}

const ROLE_OPTIONS = [
  { value: 'USER', hint: 'Solo ve, copia y descarga' },
  { value: 'ADMIN', hint: 'Además sube, mueve, elimina y gestiona usuarios' },
] as const;

function NewUserDialog({ onClose, onDone }: { onClose: () => void; onDone: (name: string, token: string) => void }) {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [role, setRole] = useState('USER');
  const form = useSubmit(async () => {
    const { token } = await sendJson<{ token: string }>('/api/usuarios', 'POST', { name, email, role });
    onDone(name.trim(), token);
  });
  const field = { required: true, readOnly: form.busy, autoComplete: 'off', className: 'max-md:h-11' };
  return (
    <FormDialog
      title="Nuevo usuario"
      description="Recibirás un enlace para enviárselo. Esa persona elegirá su propia contraseña."
      submitLabel="Crear usuario"
      form={form}
      onClose={onClose}
    >
      <div className="grid gap-2">
        <Label htmlFor="user-name">Nombre</Label>
        <Input id="user-name" autoFocus minLength={2} maxLength={100} value={name} onChange={(e) => setName(e.target.value)} {...field} />
      </div>
      <div className="grid gap-2">
        <Label htmlFor="user-email">Email</Label>
        <Input id="user-email" type="email" maxLength={150} value={email} onChange={(e) => setEmail(e.target.value)} {...field} />
      </div>
      <RadioGroup aria-label="Rol" value={role} onValueChange={setRole} className="gap-2">
        {ROLE_OPTIONS.map(({ value, hint }) => (
          <Label
            key={value}
            htmlFor={`rol-${value}`}
            className="cursor-pointer items-start rounded-md border p-3 leading-normal font-normal has-[[data-state=checked]]:border-primary"
          >
            <RadioGroupItem id={`rol-${value}`} value={value} aria-label={roleLabel(value)} className="mt-0.5" />
            <span>
              <span className="block font-medium">{roleLabel(value)}</span>
              <span className="text-muted-foreground">{hint}</span>
            </span>
          </Label>
        ))}
      </RadioGroup>
    </FormDialog>
  );
}

function TokenDialog({ name, token, hours, onClose }: { name: string; token: string; hours: number; onClose: () => void }) {
  const url = `${window.location.origin}/acceso/${token}`;
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      {/* Un clic fuera no debe cerrarlo: el enlace no se puede volver a ver */}
      <DialogContent className="grid-cols-1" onInteractOutside={(e) => e.preventDefault()} onCloseAutoFocus={(e) => e.preventDefault()}>
        <DialogHeader>
          <DialogTitle className="pr-8 leading-snug break-words">Enlace para {name}</DialogTitle>
          <DialogDescription>
            Envíaselo solo a esa persona: quien lo tenga puede entrar en su cuenta. Sirve una vez, durante {hours} horas, y
            no se volverá a mostrar.
          </DialogDescription>
        </DialogHeader>
        <div className="flex gap-2">
          <Input readOnly aria-label="Enlace de acceso" value={url} className="min-w-0 max-md:h-11" onFocus={(e) => e.target.select()} />
          <Button className="max-md:h-11" onClick={() => copyText(url)}><Copy /> Copiar</Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
