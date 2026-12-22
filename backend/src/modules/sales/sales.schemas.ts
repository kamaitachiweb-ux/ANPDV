import { z } from "zod";

const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Use o formato AAAA-MM-DD");

const quantitySchema = z
  .number()
  .positive("Quantidade deve ser maior que zero")
  .max(100_000)
  .refine((value) => Math.abs(value * 1000 - Math.round(value * 1000)) < 1e-6, {
    message: "Use no máximo 3 casas decimais",
  });

export const paymentSchema = z
  .object({
    method: z.enum(["DINHEIRO", "PIX", "DEBITO", "CREDITO", "OUTRO", "VENDA_A_PRAZO"]),
    amountCents: z.number().int().positive("Valor do pagamento inválido"),
    /** Apenas para dinheiro: valor entregue pelo cliente (para calcular troco). */
    receivedCents: z.number().int().positive().optional(),
    installments: z.number().int().min(1).max(12).optional(),
    identification: z.string().trim().max(60).optional().nullable(),
  })
  .superRefine((payment, ctx) => {
    if (
      payment.method === "DINHEIRO" &&
      payment.receivedCents !== undefined &&
      payment.receivedCents < payment.amountCents
    ) {
      ctx.addIssue({
        code: "custom",
        path: ["receivedCents"],
        message: "Valor recebido menor que o valor aplicado em dinheiro.",
      });
    }
  });

const discountSchema = z.object({
  type: z.enum(["VALOR", "PERCENT"]),
  value: z.number().int().min(0).max(100_000_000),
});

export const saleItemSchema = z
  .object({
    productId: z.string().min(1, "Produto inválido"),
    quantity: quantitySchema,
    discount: discountSchema.optional().nullable(),
  })
  .superRefine((item, ctx) => {
    if (item.discount?.type === "PERCENT" && item.discount.value > 100) {
      ctx.addIssue({
        code: "custom",
        path: ["discount", "value"],
        message: "Desconto percentual não pode passar de 100%.",
      });
    }
  });

export const createSaleSchema = z.object({
  items: z.array(saleItemSchema).min(1, "Carrinho vazio").max(200),
  discount: discountSchema.optional().nullable(),
  payments: z.array(paymentSchema).min(1, "Informe ao menos uma forma de pagamento").max(10),
  clientRequestId: z.string().trim().min(8).max(100).optional(),
  customerId: z.string().trim().min(1).optional().nullable(),
  receivableDueDate: z.coerce.date({ message: "Vencimento inválido" }).optional().nullable(),
});

export const cancelSaleSchema = z.object({
  reason: z
    .string()
    .trim()
    .min(10, "Informe um motivo com pelo menos 10 caracteres")
    .max(300),
});

/** Descarte de uma venda ainda em andamento: não cria venda, apenas registra a auditoria. */
export const discardSaleSchema = z.object({
  reason: z
    .string()
    .trim()
    .min(10, "Informe um motivo com pelo menos 10 caracteres")
    .max(300),
  itemCount: z.number().int().min(0).max(500),
  totalCents: z.number().int().min(0).max(100_000_000_000),
});

export const listSalesQuerySchema = z.object({
  from: isoDate.optional(),
  to: isoDate.optional(),
  status: z.enum(["CONCLUIDA", "CANCELADA", "all"]).default("all"),
  paymentMethod: z
    .enum(["all", "DINHEIRO", "PIX", "DEBITO", "CREDITO", "VENDA_A_PRAZO"])
    .default("all"),
  userId: z.string().trim().min(1).optional(),
  q: z.string().trim().max(30).optional(),
  page: z.coerce.number().int().positive().optional(),
  pageSize: z.coerce.number().int().positive().max(100).optional(),
});

export type CreateSaleInput = z.infer<typeof createSaleSchema>;
export type CancelSaleInput = z.infer<typeof cancelSaleSchema>;
