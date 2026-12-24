import { z } from "zod"

const email = z.string().trim().pipe(z.email("Email inválido"))

export const loginSchema = z.object({
  email,
  password: z.string().min(1, "Escribe tu contraseña"),
})

const passwordFields = {
  password: z
    .string()
    .min(8, "Mínimo 8 caracteres")
    // bcrypt ignora lo que pase de 72 bytes
    .refine((v) => new TextEncoder().encode(v).length <= 72, "Demasiado larga"),
  confirmPassword: z.string(),
}
const samePassword = (data: { password: string; confirmPassword: string }) => data.password === data.confirmPassword
const mismatch = { message: "Las contraseñas no coinciden", path: ["confirmPassword"] }

export const registerSchema = z
  .object({
    name: z.string().trim().min(2, "Mínimo 2 caracteres").max(100, "Máximo 100 caracteres"),
    email: email.pipe(z.string().toLowerCase().max(150, "Máximo 150 caracteres")),
    ...passwordFields,
    setupToken: z.string().optional(),
  })
  .refine(samePassword, mismatch)

export const changePasswordSchema = z
  .object({ current: z.string().min(1, "Escribe tu contraseña actual"), ...passwordFields })
  .refine(samePassword, mismatch)

export const recoverSchema = z
  .object({ email, setupToken: z.string().min(1, "Escribe el código"), ...passwordFields })
  .refine(samePassword, mismatch)

export type RecoverInput = z.infer<typeof recoverSchema>
export type LoginInput = z.infer<typeof loginSchema>
export type ChangePasswordInput = z.infer<typeof changePasswordSchema>
export type RegisterInput = z.infer<typeof registerSchema>
