import { z } from "zod";

const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .optional()
    .nullable()
    .transform((value) => (value === "" ? null : value ?? null));

const supplierBase = {
  name: z.string().trim().min(2, "Nome muito curto").max(120),
  document: z.string().trim().max(20).optional().nullable(),
  phone: z.string().trim().max(30).optional().nullable(),
  email: z
    .union([z.string().trim().email("E-mail inválido"), z.literal("")])
    .optional()
    .nullable(),
  notes: optionalText(1000),
};

export const createSupplierSchema = z.object(supplierBase);

export const updateSupplierSchema = z
  .object({
    ...supplierBase,
    name: supplierBase.name.optional(),
    active: z.boolean().optional(),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: "Informe ao menos um campo",
  });

export const listSuppliersQuerySchema = z.object({
  q: z.string().trim().max(120).optional(),
  active: z.enum(["true", "false", "all"]).default("true"),
  page: z.coerce.number().int().positive().optional(),
  pageSize: z.coerce.number().int().positive().max(100).optional(),
});
