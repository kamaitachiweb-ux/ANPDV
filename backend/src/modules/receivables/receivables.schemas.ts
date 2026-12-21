import { z } from "zod";

export const listReceivablesQuerySchema = z.object({
  status: z.enum(["open", "all", "PENDENTE", "PAGO", "ATRASADA", "CANCELADA"]).default("open"),
  q: z.string().trim().max(120).optional(),
  customerId: z.string().trim().min(1).optional(),
  from: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  to: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  page: z.coerce.number().int().positive().optional(),
  pageSize: z.coerce.number().int().positive().max(100).optional(),
});

export const receiveReceivableSchema = z.object({
  paymentMethod: z.enum(["DINHEIRO", "PIX", "DEBITO", "CREDITO", "OUTRO"]),
});
