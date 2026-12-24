'use server'

import bcrypt from 'bcryptjs'
import { z } from 'zod'
import { loginSchema, registerSchema } from '@/lib/validations/auth'
import { signIn, RATE_LIMITED } from '@/lib/auth'
import { isValidSetupToken } from '@/lib/setup-token'
import { db } from '@/lib/db'
import { CredentialsSignin } from 'next-auth'

/**
 * Verifica si ya existe un admin en la base de datos
 */
export async function hasExistingAdmin() {
  const admin = await db.user.findFirst({
    where: { role: 'ADMIN' },
  })
  return !!admin
}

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
        ? { error: 'Demasiados intentos. Prueba de nuevo en 15 minutos.' }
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