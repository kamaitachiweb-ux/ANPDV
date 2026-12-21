import { Router } from "express";
import { prisma } from "../../lib/prisma.js";
import { asyncHandler } from "../../lib/http.js";
import { pagination, parse } from "../../lib/validation.js";
import { routeParam } from "../../lib/route-param.js";
import { requireRole } from "../../middleware/auth.js";
import { clientIp } from "../../services/audit.js";
import {
  getReceipt,
  listCustomerDebts,
  listReceivables,
  receiveReceivable,
} from "./receivables.service.js";
import {
  listCustomerDebtsQuerySchema,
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

/** Resumo por cliente: saldo devedor, contas em aberto e a mais antiga em atraso. */
receivablesRouter.get(
  "/customers",
  asyncHandler(async (req, res) => {
    const auth = req.auth!;
    const filters = parse(listCustomerDebtsQuerySchema, req.query);
    const { skip, take, page, pageSize } = pagination(filters.page, filters.pageSize);

    const result = await prisma.$transaction((tx) =>
      listCustomerDebts(tx, {
        companyId: auth.companyId,
        q: filters.q,
        skip,
        take,
      }),
    );

    res.json({
      data: result.customers,
      meta: {
        total: result.total,
        page,
        pageSize,
        totals: result.totals,
      },
    });
  }),
);

/** Recibo numerado de um recebimento, para impressão. */
receivablesRouter.get(
  "/receipts/:receiptNumber",
  asyncHandler(async (req, res) => {
    const auth = req.auth!;
    const receiptNumber = Number(routeParam(req.params, "receiptNumber"));
    if (!Number.isInteger(receiptNumber) || receiptNumber <= 0) {
      res.status(400).json({
        error: { code: "RECIBO_INVALIDO", message: "Número de recibo inválido." },
      });
      return;
    }

    const receipt = await prisma.$transaction((tx) =>
      getReceipt(tx, { companyId: auth.companyId, receiptNumber }),
    );
    res.json({ data: receipt });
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
        amountCents: payload.amountCents,
        paymentMethod: payload.paymentMethod,
        note: payload.note ?? null,
        ip: clientIp(req),
      }),
    );

    res.json({ data: result });
  }),
);
