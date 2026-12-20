import { Router } from "express";
import { prisma } from "../../lib/prisma.js";
import { asyncHandler } from "../../lib/http.js";
import { parse } from "../../lib/validation.js";
import { publicCompany, requireRole } from "../../middleware/auth.js";
import { recordAudit, clientIp } from "../../services/audit.js";
import { updateCompanySettingsSchema } from "./company.schemas.js";

export const companyRouter = Router();

companyRouter.get(
  "/",
  asyncHandler(async (req, res) => {
    res.json({ data: publicCompany(req.auth!.company) });
  }),
);

companyRouter.patch(
  "/settings",
  requireRole("ADMIN"),
  asyncHandler(async (req, res) => {
    const auth = req.auth!;
    const input = parse(updateCompanySettingsSchema, req.body);

    const company = await prisma.$transaction(async (tx) => {
      const updated = await tx.company.update({
        where: { id: auth.companyId },
        data: input,
      });
      await recordAudit(tx, {
        companyId: auth.companyId,
        userId: auth.userId,
        action: "CONFIGURACOES_ATUALIZADAS",
        entity: "COMPANY",
        entityId: auth.companyId,
        metadata: input,
        ip: clientIp(req),
      });
      return updated;
    });

    res.json({ data: publicCompany(company) });
  }),
);
