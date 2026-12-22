import { z } from "zod";

const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Use AAAA-MM-DD");

export const dashboardQuerySchema = z.object({
  period: z.enum(["today", "7d", "30d", "month", "custom"]).default("30d"),
  from: isoDate.optional(),
  to: isoDate.optional(),
});

export type DashboardQuery = z.infer<typeof dashboardQuerySchema>;
