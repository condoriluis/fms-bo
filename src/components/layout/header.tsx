'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { signOut } from 'next-auth/react';
import { useTheme } from 'next-themes';
import { ChartNoAxesColumn, ChevronDown, FolderOpen, LogOut, Monitor, Moon, Sun, Trash2, UserRound } from 'lucide-react';
import { toast } from 'sonner';
import {
  Button,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui';
import { roleLabel } from '@/lib/labels';

const THEMES = [
  { value: 'system', label: 'Tema del sistema', icon: Monitor },
  { value: 'light', label: 'Tema claro', icon: Sun },
  { value: 'dark', label: 'Tema oscuro', icon: Moon },
];

export function Header({ user }: { user: { name: string; role?: string } | null }) {
  const router = useRouter();
  const { theme, setTheme } = useTheme();
  // El tema guardado solo se conoce en el navegador
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);

  const logout = async () => {
    await signOut({ redirect: false });
    toast.success('Sesión cerrada');
    router.refresh();
  };

  return (
    <header className="sticky top-0 z-40 border-b bg-background">
      <div className="container flex h-14 items-center justify-between gap-4">
        <Link href="/" className="flex items-center gap-2 rounded-md font-semibold">
          <span className="flex size-8 items-center justify-center rounded-lg bg-primary/10">
            <FolderOpen aria-hidden className="size-5" />
          </span>
          <span className="max-md:hidden">File Manager System</span>
          <span className="md:hidden">FMS</span>
        </Link>

        <div className="flex min-w-0 items-center gap-2">
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              {user ? (
                <Button variant="ghost" className="min-w-0 max-md:h-11" aria-label={`Menú de ${user.name}`}>
                  <span className="max-w-40 truncate">{user.name}</span>
                  <ChevronDown className="opacity-60" />
                </Button>
              ) : (
                <Button variant="ghost" size="icon" className="max-md:size-11" aria-label="Tema">
                  <Sun className="dark:hidden" />
                  <Moon className="hidden dark:block" />
                </Button>
              )}
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="min-w-56">
              {user && (
                <>
                  <DropdownMenuLabel>{roleLabel(user.role ?? '')}</DropdownMenuLabel>
                  <DropdownMenuSeparator />
                </>
              )}
              <DropdownMenuRadioGroup value={mounted ? theme : undefined} onValueChange={setTheme}>
                {THEMES.map(({ value, label, icon: Icon }) => (
                  <DropdownMenuRadioItem key={value} value={value}><Icon /> {label}</DropdownMenuRadioItem>
                ))}
              </DropdownMenuRadioGroup>
              {user && (
                <>
                  <DropdownMenuSeparator />
                  {user.role === 'ADMIN' && (
                    <>
                      <DropdownMenuItem asChild><Link href="/resumen"><ChartNoAxesColumn /> Resumen</Link></DropdownMenuItem>
                      <DropdownMenuItem asChild><Link href="/papelera"><Trash2 /> Papelera</Link></DropdownMenuItem>
                    </>
                  )}
                  <DropdownMenuItem asChild><Link href="/cuenta"><UserRound /> Mi cuenta</Link></DropdownMenuItem>
                  <DropdownMenuItem onSelect={logout}><LogOut /> Salir</DropdownMenuItem>
                </>
              )}
            </DropdownMenuContent>
          </DropdownMenu>
          {!user && (
            <Button asChild variant="outline" className="max-md:h-11">
              <Link href="/login">Iniciar sesión</Link>
            </Button>
          )}
        </div>
      </div>
    </header>
  );
}
