import { z } from "zod";

const barcode = z
  .string()
  .trim()
  .max(64, "Código de barras muito longo")
  .optional()
  .nullable();

export const createProductSchema = z.object({
  name: z.string().trim().min(2, "Nome muito curto").max(120),
  sku: z.string().trim().min(1, "Informe o código interno").max(40),
  barcode: barcode,
  category: z.string().trim().max(80).optional().nullable(),
  description: z.string().trim().max(500).optional().nullable(),
  unit: z.string().trim().min(1).max(10).default("UN"),
  priceCents: z.number().int().min(0, "Preço inválido"),
  costCents: z.number().int().min(0, "Custo inválido").default(0),
  stock: z.number().min(0, "Estoque inicial inválido").default(0),
  minStock: z.number().min(0).default(0),
  active: z.boolean().default(true),
});

export const updateProductSchema = z
  .object({
    name: z.string().trim().min(2).max(120).optional(),
    sku: z.string().trim().min(1).max(40).optional(),
    barcode: barcode,
    category: z.string().trim().max(80).optional().nullable(),
    description: z.string().trim().max(500).optional().nullable(),
    unit: z.string().trim().min(1).max(10).optional(),
    priceCents: z.number().int().min(0).optional(),
    costCents: z.number().int().min(0).optional(),
    minStock: z.number().min(0).optional(),
    active: z.boolean().optional(),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: "Informe ao menos um campo",
  });

export const listProductsQuerySchema = z.object({
  q: z.string().trim().max(120).optional(),
  active: z.enum(["true", "false", "all"]).default("all"),
  lowStock: z.enum(["true", "false"]).optional(),
  page: z.coerce.number().int().positive().optional(),
  pageSize: z.coerce.number().int().positive().max(100).optional(),
});

export const lookupProductQuerySchema = z.object({
  code: z.string().trim().min(1, "Informe o código").max(64),
});

export const stockMovementSchema = z.object({
  type: z.enum(["ENTRADA", "SAIDA", "AJUSTE"]),
  quantity: z.number().min(0, "Quantidade inválida").max(1_000_000),
  reason: z.string().trim().min(3, "Informe o motivo").max(200),
});

export const importProductRowSchema = z.object({
  name: z.string().trim().min(2, "Nome muito curto").max(120),
  sku: z.string().trim().min(1, "Código interno obrigatório").max(40),
  barcode: z.string().trim().max(64).optional().nullable(),
  category: z.string().trim().max(80).optional().nullable(),
  unit: z.string().trim().min(1).max(10).default("UN"),
  priceCents: z.number().int().min(0, "Preço inválido"),
  costCents: z.number().int().min(0, "Custo inválido").default(0),
  stock: z.number().min(0, "Estoque inválido").default(0),
  minStock: z.number().min(0).default(0),
});

export const importProductsSchema = z.object({
  rows: z.array(importProductRowSchema).min(1, "Nenhuma linha para importar").max(1000),
});
