import { z } from "zod";

const slug = z
  .string()
  .trim()
  .toLowerCase()
  .min(3, "Informe ao menos 3 caracteres")
  .max(40)
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, "Use apenas letras, números e hífen");

export const loginSchema = z.object({
  companySlug: slug,
  email: z.string().trim().toLowerCase().email("E-mail inválido"),
  password: z.string().min(1, "Informe a senha"),
});

export const registerSchema = z.object({
  companyName: z.string().trim().min(3).max(120),
  companySlug: slug,
  adminName: z.string().trim().min(3).max(120),
  email: z.string().trim().toLowerCase().email("E-mail inválido"),
  password: z.string().min(8, "A senha deve ter ao menos 8 caracteres").max(72),
});

export const refreshSchema = z.object({
  refreshToken: z.string().min(10).optional(),
});

export type LoginInput = z.infer<typeof loginSchema>;
export type RegisterInput = z.infer<typeof registerSchema>;
