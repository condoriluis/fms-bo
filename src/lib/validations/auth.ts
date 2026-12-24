import { z } from "zod"

const email = z.string().trim().pipe(z.email("Email inválido"))

export const loginSchema = z.object({
  email,
  password: z.string().min(1, "Escribe tu contraseña"),
})

export const registerSchema = z.object({
  name: z.string().trim().min(2, "Mínimo 2 caracteres").max(100, "Máximo 100 caracteres"),
  email: email.pipe(z.string().toLowerCase().max(150, "Máximo 150 caracteres")),
  password: z
    .string()
    .min(8, "Mínimo 8 caracteres")
    // bcrypt ignora lo que pase de 72 bytes
    .refine((v) => new TextEncoder().encode(v).length <= 72, "Demasiado larga"),
  confirmPassword: z.string(),
  setupToken: z.string().optional(),
}).refine((data) => data.password === data.confirmPassword, {
  message: "Las contraseñas no coinciden",
  path: ["confirmPassword"],
})

export type LoginInput = z.infer<typeof loginSchema>
export type RegisterInput = z.infer<typeof registerSchema>
