'use server'

import bcrypt from 'bcryptjs'
import { z } from 'zod'
import {
  changePasswordSchema,
  loginSchema,
  registerSchema,
  type ChangePasswordInput,
} from '@/lib/validations/auth'
import { getIp, signIn, RATE_LIMITED } from '@/lib/auth'
import { isValidSetupToken } from '@/lib/setup-token'
import { db } from '@/lib/db'
import { getCurrentUser } from '@/lib/auth-guard'
import { clearAttempts, registerAttempt } from '@/lib/login-throttle'
import { changePassword } from '@/lib/users'
import { headers } from 'next/headers'
import { CredentialsSignin } from 'next-auth'

const TOO_MANY = 'Demasiados intentos. Prueba de nuevo en 15 minutos.'

/**
 * Inicia sesión de un usuario
 */
export async function loginAction(values: z.infer<typeof loginSchema>) {
  const validatedFields = loginSchema.safeParse(values)
  if (!validatedFields.success) {
    return { error: 'Campos inválidos' }
  }

  try {
    const result = await signIn('credentials', {
      email: validatedFields.data.email,
      password: validatedFields.data.password,
      redirect: false,
    })

    if (result?.error) {
      return { error: 'Email o contraseña incorrectos' }
    }

    return { success: true }
  } catch (error) {
    if (error instanceof CredentialsSignin) {
      return error.code === RATE_LIMITED
        ? { error: TOO_MANY }
        : { error: 'Email o contraseña incorrectos' }
    }
    return { error: 'Ocurrió un error' }
  }
}

/**
 * Registra un nuevo usuario (solo permitido si no hay admin todavía)
 */
export async function registerAction(values: z.infer<typeof registerSchema>) {
  const validatedFields = registerSchema.safeParse(values)
  if (!validatedFields.success) {
    return { error: 'Campos inválidos' }
  }

  const { name, email, password, setupToken } = validatedFields.data
  if (!isValidSetupToken(setupToken)) {
    return { error: 'El código de instalación no es correcto' }
  }

  try {
    const hashedPassword = await bcrypt.hash(password, 10)

    // Comprobar e insertar en una transacción serializable: dos registros a la
    // vez no pueden crear dos administradores
    const created = await db.$transaction(
      async (tx) => {
        const admin = await tx.user.findFirst({ where: { role: 'ADMIN' }, select: { id: true } })
        if (admin) return false
        await tx.user.create({
          data: { name, email, password: hashedPassword, role: 'ADMIN', active: true },
        })
        return true
      },
      { isolationLevel: 'Serializable' }
    )
    if (!created) {
      return { error: 'Ya existe un administrador registrado' }
    }

    // Inicia sesión automáticamente
    const loginResult = await signIn('credentials', {
      email,
      password,
      redirect: false,
    })

    if (loginResult?.error) {
      return { error: 'Registro exitoso, pero no se pudo iniciar sesión' }
    }

    return { success: true }
  } catch {
    return { error: 'Ocurrió un error al crear el usuario' }
  }
}

export async function changePasswordAction(values: ChangePasswordInput) {
  const parsed = changePasswordSchema.safeParse(values)
  if (!parsed.success) return { error: 'Campos inválidos' }

  try {
    const user = await getCurrentUser()
    if (!user) return { error: 'Tu sesión terminó. Vuelve a iniciar sesión.' }
    // Mismo límite que el login: con una sesión ajena no se puede adivinar la contraseña
    const ip = getIp(await headers())
    if (!(await registerAttempt(user.email, ip))) return { error: TOO_MANY }
    const { current, password } = parsed.data
    if (!(await changePassword(user.id, current, password))) return { error: 'La contraseña actual no es correcta' }
    await clearAttempts(user.email, ip)
    // Al cambiarla se anulan todas las sesiones, también esta: se abre una nueva
    const signedIn = await signIn('credentials', { email: user.email, password, redirect: false }).then(
      (result) => !result?.error,
      () => false
    )
    return { success: true, signedIn }
  } catch (error) {
    console.error('[cuenta]', error)
    return { error: 'No se pudo cambiar la contraseña. Inténtalo de nuevo.' }
  }
}
