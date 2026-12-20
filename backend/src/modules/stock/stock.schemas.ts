import { z } from "zod";

const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Use o formato AAAA-MM-DD");

const quantity = z
  .number()
  .positive("Quantidade deve ser maior que zero")
  .max(1_000_000)
  .refine((value) => Math.abs(value * 1000 - Math.round(value * 1000)) < 1e-6, {
    message: "Use no máximo 3 casas decimais",
  });

export const stockMovementTypes = [
  "ENTRADA",
  "ENTRADA_AVULSA",
  "SAIDA",
  "BAIXA",
  "AJUSTE",
  "VENDA",
  "ESTORNO_VENDA",
  "ESTORNO_COMPRA",
] as const;

export const listStockMovementsQuerySchema = z.object({
  from: isoDate.optional(),
  to: isoDate.optional(),
  type: z.enum([...stockMovementTypes, "all"]).default("all"),
  userId: z.string().trim().min(1).optional(),
  productId: z.string().trim().min(1).optional(),
  q: z.string().trim().max(120).optional(),
  page: z.coerce.number().int().positive().optional(),
  pageSize: z.coerce.number().int().positive().max(100).optional(),
});

export const quickEntrySchema = z.object({
  productId: z.string().min(1, "Produto inválido"),
  quantity,
  unitCostCents: z.number().int().min(0).max(1_000_000_000).optional(),
  reason: z.string().trim().min(3, "Informe o motivo").max(300),
});

export const manualExitSchema = z.object({
  productId: z.string().min(1, "Produto inválido"),
  quantity,
  reason: z.string().trim().min(3, "Informe o motivo").max(300),
});

export const inventorySchema = z.object({
  productId: z.string().min(1, "Produto inválido"),
  countedStock: z
    .number()
    .min(0, "Contagem inválida")
    .max(1_000_000_000)
    .refine((value) => Math.abs(value * 1000 - Math.round(value * 1000)) < 1e-6, {
      message: "Use no máximo 3 casas decimais",
    }),
  reason: z.string().trim().min(3, "Informe o motivo").max(300),
});
