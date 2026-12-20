import { z } from "zod";

const customerBase = {
  name: z.string().trim().min(2, "Nome muito curto").max(120),
  document: z.string().trim().max(20).optional().nullable(),
  phone: z.string().trim().max(30).optional().nullable(),
  email: z
    .union([z.string().trim().email("E-mail inválido"), z.literal("")])
    .optional()
    .nullable(),
  creditLimitCents: z.number().int().min(0).max(1_000_000_000).optional().nullable(),
};

export const createCustomerSchema = z.object(customerBase);

export const updateCustomerSchema = z
  .object({
    ...customerBase,
    name: customerBase.name.optional(),
    active: z.boolean().optional(),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: "Informe ao menos um campo",
  });

export const listCustomersQuerySchema = z.object({
  q: z.string().trim().max(120).optional(),
  active: z.enum(["true", "false", "all"]).default("true"),
  page: z.coerce.number().int().positive().optional(),
  pageSize: z.coerce.number().int().positive().max(100).optional(),
});
