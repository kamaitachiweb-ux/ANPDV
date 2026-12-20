import { z } from "zod";

const isoDate = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Use o formato AAAA-MM-DD");

export const openCashSchema = z.object({
  openingAmountCents: z
    .number()
    .int("Valor deve ser inteiro em centavos")
    .min(0, "Valor inicial não pode ser negativo")
    .max(100_000_000, "Valor inicial muito alto"),
});

export const closeCashSchema = z.object({
  countedCashCents: z
    .number()
    .int("Valor deve ser inteiro em centavos")
    .min(0, "Valor contado não pode ser negativo")
    .max(1_000_000_000),
  notes: z.string().trim().max(500).optional(),
});

export const cashMovementSchema = z.object({
  type: z.enum(["SANGRIA", "REFORCO"]),
  amountCents: z
    .number()
    .int("Valor deve ser inteiro em centavos")
    .positive("Valor deve ser maior que zero")
    .max(100_000_000),
  reason: z.string().trim().min(3, "Informe o motivo").max(200),
});

export const listCashSessionsQuerySchema = z.object({
  from: isoDate.optional(),
  to: isoDate.optional(),
  userId: z.string().trim().min(1).optional(),
  status: z.enum(["ABERTO", "FECHADO", "all"]).default("all"),
  page: z.coerce.number().int().positive().optional(),
  pageSize: z.coerce.number().int().positive().max(100).optional(),
});
