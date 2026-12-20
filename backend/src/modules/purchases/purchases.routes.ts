import { Router } from "express";
import { prisma } from "../../lib/prisma.js";
import { asyncHandler } from "../../lib/http.js";
import { pagination, parse } from "../../lib/validation.js";
import { notFound } from "../../lib/errors.js";
import { routeParam } from "../../lib/route-param.js";
import { requireRole } from "../../middleware/auth.js";
import { clientIp } from "../../services/audit.js";
import {
  cancelPurchaseSchema,
  createPurchaseSchema,
  listPurchasesQuerySchema,
  purchasePaymentSchema,
  updatePurchaseSchema,
} from "./purchases.schemas.js";
import {
  cancelPurchase,
  confirmPurchase,
  createPurchase,
  deleteDraftPurchase,
  listPurchases,
  purchaseDetail,
  setPurchasePaid,
  updatePurchase,
} from "./purchases.service.js";

export const purchasesRouter = Router();

const stockRoles = requireRole("ADMIN", "GERENTE", "ESTOQUE");
const cancelRoles = requireRole("ADMIN", "GERENTE");

purchasesRouter.get(
  "/",
  asyncHandler(async (req, res) => {
    const auth = req.auth!;
    const filters = parse(listPurchasesQuerySchema, req.query);
    const { skip, take, page, pageSize } = pagination(filters.page, filters.pageSize);
    const result = await listPurchases(prisma, {
      companyId: auth.companyId,
      filters: { ...filters, skip, take },
    });
    res.json({ data: result.purchases, meta: { total: result.total, page, pageSize } });
  }),
);

purchasesRouter.get(
  "/:id",
  asyncHandler(async (req, res) => {
    const auth = req.auth!;
    const id = routeParam(req.params, "id");
    const purchase = await purchaseDetail(prisma, id, auth.companyId);
    if (!purchase) throw notFound("Nota não encontrada.");
    res.json({ data: purchase });
  }),
);

purchasesRouter.post(
  "/",
  stockRoles,
  asyncHandler(async (req, res) => {
    const auth = req.auth!;
    const payload = parse(createPurchaseSchema, req.body);

    const created = await prisma.$transaction((tx) =>
      createPurchase(tx, {
        companyId: auth.companyId,
        userId: auth.userId,
        payload,
        ip: clientIp(req),
      }),
    );

    const detail = await purchaseDetail(prisma, created.id, auth.companyId);
    res.status(201).json({ data: detail });
  }),
);

purchasesRouter.put(
  "/:id",
  stockRoles,
  asyncHandler(async (req, res) => {
    const auth = req.auth!;
    const id = routeParam(req.params, "id");
    const payload = parse(updatePurchaseSchema, req.body);

    await prisma.$transaction((tx) =>
      updatePurchase(tx, {
        companyId: auth.companyId,
        userId: auth.userId,
        purchaseId: id,
        payload,
        ip: clientIp(req),
      }),
    );

    const detail = await purchaseDetail(prisma, id, auth.companyId);
    res.json({ data: detail });
  }),
);

purchasesRouter.post(
  "/:id/confirm",
  stockRoles,
  asyncHandler(async (req, res) => {
    const auth = req.auth!;
    const id = routeParam(req.params, "id");

    await prisma.$transaction((tx) =>
      confirmPurchase(tx, {
        companyId: auth.companyId,
        userId: auth.userId,
        purchaseId: id,
        ip: clientIp(req),
      }),
    );

    const detail = await purchaseDetail(prisma, id, auth.companyId);
    res.json({ data: detail });
  }),
);

purchasesRouter.post(
  "/:id/cancel",
  cancelRoles,
  asyncHandler(async (req, res) => {
    const auth = req.auth!;
    const id = routeParam(req.params, "id");
    const payload = parse(cancelPurchaseSchema, req.body);

    await prisma.$transaction((tx) =>
      cancelPurchase(tx, {
        companyId: auth.companyId,
        userId: auth.userId,
        purchaseId: id,
        reason: payload.reason,
        ip: clientIp(req),
      }),
    );

    const detail = await purchaseDetail(prisma, id, auth.companyId);
    res.json({ data: detail });
  }),
);

purchasesRouter.patch(
  "/:id/payment",
  cancelRoles,
  asyncHandler(async (req, res) => {
    const auth = req.auth!;
    const id = routeParam(req.params, "id");
    const payload = parse(purchasePaymentSchema, req.body);

    await prisma.$transaction((tx) =>
      setPurchasePaid(tx, {
        companyId: auth.companyId,
        userId: auth.userId,
        purchaseId: id,
        paid: payload.paid,
        ip: clientIp(req),
      }),
    );

    const detail = await purchaseDetail(prisma, id, auth.companyId);
    res.json({ data: detail });
  }),
);

purchasesRouter.delete(
  "/:id",
  stockRoles,
  asyncHandler(async (req, res) => {
    const auth = req.auth!;
    const id = routeParam(req.params, "id");

    await prisma.$transaction((tx) =>
      deleteDraftPurchase(tx, {
        companyId: auth.companyId,
        userId: auth.userId,
        purchaseId: id,
        ip: clientIp(req),
      }),
    );

    res.status(204).end();
  }),
);
