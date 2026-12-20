import { z } from "zod";

export const listUsersQuerySchema = z.object({
  q: z.string().trim().max(120).optional(),
  role: z.enum(["ADMIN", "GERENTE", "VENDEDOR", "ESTOQUE"]).optional(),
  active: z.enum(["true", "false", "all"]).default("all"),
  page: z.coerce.number().int().positive().optional(),
  pageSize: z.coerce.number().int().positive().max(100).optional(),
});

export const createUserSchema = z.object({
  name: z.string().trim().min(3, "Nome muito curto").max(120),
  email: z.string().trim().toLowerCase().email("E-mail inválido"),
  password: z.string().min(8, "A senha deve ter ao menos 8 caracteres").max(72),
  role: z.enum(["ADMIN", "GERENTE", "VENDEDOR", "ESTOQUE"]),
});

export const updateUserSchema = z
  .object({
    name: z.string().trim().min(3).max(120).optional(),
    password: z.string().min(8, "A senha deve ter ao menos 8 caracteres").max(72).optional(),
    role: z.enum(["ADMIN", "GERENTE", "VENDEDOR", "ESTOQUE"]).optional(),
    active: z.boolean().optional(),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: "Informe ao menos um campo",
  });
