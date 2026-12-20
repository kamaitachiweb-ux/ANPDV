import { z } from "zod";

const money = z.number().int().min(0).max(1_000_000_000);

const quantitySchema = z
  .number()
  .positive("Quantidade deve ser maior que zero")
  .max(100_000)
  .refine((value) => Math.abs(value * 1000 - Math.round(value * 1000)) < 1e-6, {
    message: "Use no máximo 3 casas decimais",
  });

const purchaseItemSchema = z.object({
  productId: z.string().min(1, "Produto inválido"),
  quantity: quantitySchema,
  unitCostCents: money,
});

export const createPurchaseSchema = z.object({
  supplierId: z.string().min(1, "Informe o fornecedor"),
  number: z.string().trim().min(1, "Informe o número da nota").max(60),
  serie: z.string().trim().max(20).default(""),
  issueDate: z.coerce.date({ message: "Data de emissão inválida" }),
  entryDate: z.coerce.date({ message: "Data de entrada inválida" }).optional(),
  dueDate: z.coerce.date({ message: "Vencimento inválido" }).optional().nullable(),
  freightCents: money.default(0),
  discountCents: money.default(0),
  notes: z.string().trim().max(1000).optional().nullable(),
  items: z.array(purchaseItemSchema).min(1, "Adicione ao menos um produto").max(300),
});

export const updatePurchaseSchema = createPurchaseSchema;

export const cancelPurchaseSchema = z.object({
  reason: z.string().trim().min(3, "Informe o motivo do cancelamento").max(300),
});

export const purchasePaymentSchema = z.object({
  paid: z.boolean(),
});

export const listPurchasesQuerySchema = z.object({
  q: z.string().trim().max(80).optional(),
  supplierId: z.string().trim().min(1).optional(),
  status: z.enum(["RASCUNHO", "CONFIRMADA", "CANCELADA", "all"]).default("all"),
  paymentStatus: z.enum(["PENDENTE", "PAGO", "CANCELADO", "all"]).default("all"),
  from: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  to: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  page: z.coerce.number().int().positive().optional(),
  pageSize: z.coerce.number().int().positive().max(100).optional(),
});

export type CreatePurchaseInput = z.infer<typeof createPurchaseSchema>;
