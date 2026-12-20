import { z } from "zod";

export const updateCompanySettingsSchema = z
  .object({
    allowNegativeStock: z.boolean().optional(),
    sellerMaxDiscountPercent: z.number().int().min(0).max(100).optional(),
    managerMaxDiscountPercent: z.number().int().min(0).max(100).optional(),
    adminMaxDiscountPercent: z.number().int().min(0).max(100).optional(),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: "Informe ao menos uma configuração",
  });

export type UpdateCompanySettingsInput = z.infer<typeof updateCompanySettingsSchema>;
