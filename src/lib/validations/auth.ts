import { z } from "zod"

const email = z.string().trim().pipe(z.email("Email inválido"))

export const loginSchema = z.object({
  email,
  password: z.string().min(1, "Escribe tu contraseña"),
})

export const nameSchema = z.string().trim().min(2, "Mínimo 2 caracteres").max(100, "Máximo 100 caracteres")
export const emailSchema = email.pipe(z.string().toLowerCase().max(150, "Máximo 150 caracteres"))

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
  .object({ name: nameSchema, email: emailSchema, ...passwordFields, setupToken: z.string().optional() })
  .refine(samePassword, mismatch)

export const newPasswordSchema = z.object(passwordFields).refine(samePassword, mismatch)

export const changePasswordSchema = z
  .object({ current: z.string().min(1, "Escribe tu contraseña actual"), ...passwordFields })
  .refine(samePassword, mismatch)

export type LoginInput = z.infer<typeof loginSchema>
export type NewPasswordInput = z.infer<typeof newPasswordSchema>
export type ChangePasswordInput = z.infer<typeof changePasswordSchema>
export type RegisterInput = z.infer<typeof registerSchema>
