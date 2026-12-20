import { Router } from "express";
import { prisma } from "../../lib/prisma.js";
import { asyncHandler } from "../../lib/http.js";
import { pagination, parse } from "../../lib/validation.js";
import { routeParam } from "../../lib/route-param.js";
import { requireRole } from "../../middleware/auth.js";
import { clientIp } from "../../services/audit.js";
import { listReceivables, receiveReceivable } from "./receivables.service.js";
import {
  listReceivablesQuerySchema,
  receiveReceivableSchema,
} from "./receivables.schemas.js";

export const receivablesRouter = Router();

receivablesRouter.use(requireRole("ADMIN", "GERENTE", "VENDEDOR"));

receivablesRouter.get(
  "/",
  asyncHandler(async (req, res) => {
    const auth = req.auth!;
    const filters = parse(listReceivablesQuerySchema, req.query);
    const { skip, take, page, pageSize } = pagination(filters.page, filters.pageSize);

    const result = await prisma.$transaction((tx) =>
      listReceivables(tx, {
        companyId: auth.companyId,
        filters: { ...filters, skip, take },
      }),
    );

    res.json({ data: result.receivables, meta: { total: result.total, page, pageSize } });
  }),
);

receivablesRouter.post(
  "/:id/receive",
  asyncHandler(async (req, res) => {
    const auth = req.auth!;
    const id = routeParam(req.params, "id");
    const payload = parse(receiveReceivableSchema, req.body);

    const result = await prisma.$transaction((tx) =>
      receiveReceivable(tx, {
        companyId: auth.companyId,
        userId: auth.userId,
        receivableId: id,
        paymentMethod: payload.paymentMethod,
        ip: clientIp(req),
      }),
    );

    res.json({ data: result });
  }),
);
