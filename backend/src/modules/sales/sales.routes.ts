import { Router } from "express";
import { prisma } from "../../lib/prisma.js";
import { asyncHandler } from "../../lib/http.js";
import { pagination, parse } from "../../lib/validation.js";
import { requireRole } from "../../middleware/auth.js";
import { routeParam } from "../../lib/route-param.js";
import { clientIp } from "../../services/audit.js";
import {
  cancelSaleSchema,
  createSaleSchema,
  discardSaleSchema,
  listSalesQuerySchema,
} from "./sales.schemas.js";
import {
  cancelSale,
  createSale,
  discardSale,
  getSaleDetail,
  listSales,
  saleDetailInclude,
} from "./sales.service.js";

export const salesRouter = Router();

salesRouter.use(requireRole("ADMIN", "GERENTE", "VENDEDOR"));

salesRouter.get(
  "/",
  asyncHandler(async (req, res) => {
    const auth = req.auth!;
    const filters = parse(listSalesQuerySchema, req.query);
    const { skip, take, page, pageSize } = pagination(filters.page, filters.pageSize);
    const result = await listSales(prisma, {
      companyId: auth.companyId,
      role: auth.role,
      userId: auth.userId,
      filters: { ...filters, skip, take },
    });
    res.json({
      data: result.sales,
      meta: {
        total: result.total,
        page,
        pageSize,
        totals: result.totals,
      },
    });
  }),
);

salesRouter.get(
  "/:id",
  asyncHandler(async (req, res) => {
    const auth = req.auth!;
    const id = routeParam(req.params, "id");
    const sale = await getSaleDetail(prisma, {
      id,
      companyId: auth.companyId,
      userId: auth.userId,
      role: auth.role,
    });
    res.json({ data: sale });
  }),
);

salesRouter.post(
  "/",
  asyncHandler(async (req, res) => {
    const auth = req.auth!;
    const payload = parse(createSaleSchema, req.body);

    if (payload.clientRequestId) {
      const existing = await prisma.sale.findUnique({
        where: {
          companyId_clientRequestId: {
            companyId: auth.companyId,
            clientRequestId: payload.clientRequestId,
          },
        },
        include: saleDetailInclude,
      });
      if (existing) {
        res.json({ data: existing, meta: { idempotent: true } });
        return;
      }
    }

    try {
      const sale = await prisma.$transaction((tx) =>
        createSale(tx, {
          companyId: auth.companyId,
          userId: auth.userId,
          role: auth.role,
          payload,
          ip: clientIp(req),
        }),
      );

      const detail = await prisma.sale.findUniqueOrThrow({
        where: { id: sale.id },
        include: saleDetailInclude,
      });
      res.status(201).json({ data: detail });
    } catch (error) {
      // Duas requisições simultâneas com a mesma chave de idempotência:
      // a segunda devolve a venda já criada pela primeira.
      if (
        payload.clientRequestId &&
        (error as { code?: string })?.code === "P2002"
      ) {
        const existing = await prisma.sale.findUnique({
          where: {
            companyId_clientRequestId: {
              companyId: auth.companyId,
              clientRequestId: payload.clientRequestId,
            },
          },
          include: saleDetailInclude,
        });
        if (existing) {
          res.json({ data: existing, meta: { idempotent: true } });
          return;
        }
      }
      throw error;
    }
  }),
);

salesRouter.post(
  "/discard",
  asyncHandler(async (req, res) => {
    const auth = req.auth!;
    const payload = parse(discardSaleSchema, req.body);

    await prisma.$transaction((tx) =>
      discardSale(tx, {
        companyId: auth.companyId,
        userId: auth.userId,
        reason: payload.reason,
        itemCount: payload.itemCount,
        totalCents: payload.totalCents,
        ip: clientIp(req),
      }),
    );

    res.status(201).json({ data: { discarded: true } });
  }),
);

salesRouter.post(
  "/:id/cancel",
  requireRole("ADMIN", "GERENTE"),
  asyncHandler(async (req, res) => {
    const auth = req.auth!;
    const id = routeParam(req.params, "id");
    const payload = parse(cancelSaleSchema, req.body);

    await prisma.$transaction((tx) =>
      cancelSale(tx, {
        companyId: auth.companyId,
        userId: auth.userId,
        role: auth.role,
        saleId: id,
        payload,
        ip: clientIp(req),
      }),
    );

    const detail = await prisma.sale.findFirst({
      where: { id, companyId: auth.companyId },
      include: saleDetailInclude,
    });
    res.json({ data: detail });
  }),
);
