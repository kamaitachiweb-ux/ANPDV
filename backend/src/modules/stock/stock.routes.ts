import { Router } from "express";
import type { Prisma } from "../../generated/prisma/client.js";
import { prisma } from "../../lib/prisma.js";
import { asyncHandler } from "../../lib/http.js";
import { pagination, parse } from "../../lib/validation.js";
import { ApiError, notFound } from "../../lib/errors.js";
import { requireRole } from "../../middleware/auth.js";
import { recordAudit, clientIp } from "../../services/audit.js";
import {
  endOfDateSaoPaulo,
  endOfTodaySaoPaulo,
  startOfDateSaoPaulo,
  startOfTodaySaoPaulo,
} from "../../lib/dates.js";
import {
  movementTotalCostCents,
  roundQuantity,
  toQuantity,
  weightedAverageCostCents,
} from "../../services/stock.js";
import {
  inventorySchema,
  listStockMovementsQuerySchema,
  manualExitSchema,
  quickEntrySchema,
} from "./stock.schemas.js";

export const stockRouter = Router();

const stockRoles = requireRole("ADMIN", "GERENTE", "ESTOQUE");

stockRouter.get(
  "/overview",
  asyncHandler(async (req, res) => {
    const auth = req.auth!;
    const from = startOfTodaySaoPaulo();
    const to = endOfTodaySaoPaulo();

    const [totals] = await prisma.$queryRaw<
      Array<{
        productCount: number;
        totalQuantity: Prisma.Decimal;
        costValueCents: Prisma.Decimal;
        retailValueCents: Prisma.Decimal;
        lowStockCount: number;
        outOfStockCount: number;
      }>
    >`
      SELECT
        COUNT(*)::int AS "productCount",
        COALESCE(SUM(p.stock), 0)::numeric AS "totalQuantity",
        COALESCE(SUM(p.stock * p."costCents"), 0)::numeric AS "costValueCents",
        COALESCE(SUM(p.stock * p."priceCents"), 0)::numeric AS "retailValueCents",
        COUNT(*) FILTER (WHERE p.stock <= p."minStock")::int AS "lowStockCount",
        COUNT(*) FILTER (WHERE p.stock <= 0)::int AS "outOfStockCount"
      FROM "Product" p
      WHERE p."companyId" = ${auth.companyId} AND p.active = true
    `;

    const [movementsToday, lowStock] = await Promise.all([
      prisma.stockMovement.groupBy({
        by: ["type"],
        where: { companyId: auth.companyId, createdAt: { gte: from, lte: to } },
        _count: { _all: true },
      }),
      prisma.product.findMany({
        where: {
          companyId: auth.companyId,
          active: true,
          stock: { lte: prisma.product.fields.minStock },
        },
        orderBy: { stock: "asc" },
        take: 8,
        select: {
          id: true,
          name: true,
          sku: true,
          stock: true,
          minStock: true,
          costCents: true,
          priceCents: true,
        },
      }),
    ]);

    const costValueCents = Math.round(Number(totals.costValueCents));
    const retailValueCents = Math.round(Number(totals.retailValueCents));
    const potentialMarginCents = retailValueCents - costValueCents;

    const movementCount = (type: string) =>
      movementsToday.find((movement) => movement.type === type)?._count._all ?? 0;

    res.json({
      data: {
        productCount: totals.productCount,
        totalQuantity: toQuantity(totals.totalQuantity),
        costValueCents,
        retailValueCents,
        potentialMarginCents,
        marginPercent:
          retailValueCents > 0
            ? Math.round((potentialMarginCents / retailValueCents) * 1000) / 10
            : 0,
        lowStockCount: totals.lowStockCount,
        outOfStockCount: totals.outOfStockCount,
        movementsToday: {
          total: movementsToday.reduce((acc, movement) => acc + movement._count._all, 0),
          entries:
            movementCount("ENTRADA") +
            movementCount("ENTRADA_AVULSA") +
            movementCount("ESTORNO_VENDA"),
          exits: movementCount("SAIDA") + movementCount("BAIXA") + movementCount("VENDA"),
        },
        lowStock: lowStock.map((product) => ({
          ...product,
          stock: toQuantity(product.stock),
        })),
      },
    });
  }),
);

stockRouter.get(
  "/movements",
  asyncHandler(async (req, res) => {
    const auth = req.auth!;
    const query = parse(listStockMovementsQuerySchema, req.query);
    const { skip, take, page, pageSize } = pagination(query.page, query.pageSize);

    const where = {
      companyId: auth.companyId,
      ...(query.type === "all" ? {} : { type: query.type }),
      ...(query.productId ? { productId: query.productId } : {}),
      ...(query.userId ? { userId: query.userId } : {}),
      ...(query.from || query.to
        ? {
            createdAt: {
              ...(query.from ? { gte: startOfDateSaoPaulo(query.from) } : {}),
              ...(query.to ? { lte: endOfDateSaoPaulo(query.to) } : {}),
            },
          }
        : {}),
      ...(query.q
        ? {
            OR: [
              { reason: { contains: query.q, mode: "insensitive" as const } },
              { product: { name: { contains: query.q, mode: "insensitive" as const } } },
              { product: { sku: { contains: query.q, mode: "insensitive" as const } } },
              { product: { barcode: { contains: query.q, mode: "insensitive" as const } } },
            ],
          }
        : {}),
    };

    const [total, movements] = await Promise.all([
      prisma.stockMovement.count({ where }),
      prisma.stockMovement.findMany({
        where,
        orderBy: { createdAt: "desc" },
        skip,
        take,
        include: {
          product: { select: { id: true, name: true, sku: true, barcode: true, unit: true } },
          user: { select: { id: true, name: true, role: true } },
          purchase: {
            select: {
              id: true,
              number: true,
              serie: true,
              supplier: { select: { id: true, name: true } },
            },
          },
          sale: { select: { id: true, number: true } },
        },
      }),
    ]);

    res.json({ data: movements, meta: { total, page, pageSize } });
  }),
);

stockRouter.post(
  "/entries",
  stockRoles,
  asyncHandler(async (req, res) => {
    const auth = req.auth!;
    const input = parse(quickEntrySchema, req.body);

    const result = await prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM "Product" WHERE id = ${input.productId} AND "companyId" = ${auth.companyId} FOR UPDATE`;
      const product = await tx.product.findFirst({
        where: { id: input.productId, companyId: auth.companyId },
      });
      if (!product) throw notFound("Produto não encontrado.");

      const previousStock = toQuantity(product.stock);
      const newStock = roundQuantity(previousStock + input.quantity);
      const unitCostCents = input.unitCostCents ?? product.costCents;
      const newCost = weightedAverageCostCents({
        currentStock: previousStock,
        currentCostCents: product.costCents,
        incomingQuantity: input.quantity,
        incomingUnitCostCents: unitCostCents,
      });

      const updated = await tx.product.update({
        where: { id: product.id },
        data: {
          stock: newStock,
          costCents: newCost,
          lastCostCents: unitCostCents,
        },
      });

      const movement = await tx.stockMovement.create({
        data: {
          companyId: auth.companyId,
          productId: product.id,
          userId: auth.userId,
          type: "ENTRADA_AVULSA",
          quantity: input.quantity,
          previousStock,
          newStock,
          unitCostCents,
          totalCostCents: movementTotalCostCents(input.quantity, unitCostCents),
          reason: input.reason,
        },
      });

      await recordAudit(tx, {
        companyId: auth.companyId,
        userId: auth.userId,
        action: "ENTRADA_AVULSA",
        entity: "PRODUCT",
        entityId: product.id,
        metadata: {
          quantity: input.quantity,
          previousStock,
          newStock,
          unitCostCents,
          reason: input.reason,
          movementId: movement.id,
        },
        ip: clientIp(req),
      });

      return { product: updated, movement };
    });

    res.status(201).json({ data: result });
  }),
);

stockRouter.post(
  "/exits",
  stockRoles,
  asyncHandler(async (req, res) => {
    const auth = req.auth!;
    const input = parse(manualExitSchema, req.body);

    const result = await prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM "Product" WHERE id = ${input.productId} AND "companyId" = ${auth.companyId} FOR UPDATE`;
      const product = await tx.product.findFirst({
        where: { id: input.productId, companyId: auth.companyId },
      });
      if (!product) throw notFound("Produto não encontrado.");

      const previousStock = toQuantity(product.stock);
      const newStock = roundQuantity(previousStock - input.quantity);
      if (newStock < 0 && !auth.company.allowNegativeStock) {
        throw new ApiError(
          409,
          "ESTOQUE_INSUFICIENTE",
          `Estoque insuficiente para baixa. Disponível: ${previousStock}.`,
        );
      }

      const updated = await tx.product.update({
        where: { id: product.id },
        data: { stock: newStock },
      });

      const movement = await tx.stockMovement.create({
        data: {
          companyId: auth.companyId,
          productId: product.id,
          userId: auth.userId,
          type: "BAIXA",
          quantity: input.quantity,
          previousStock,
          newStock,
          unitCostCents: product.costCents,
          totalCostCents: movementTotalCostCents(input.quantity, product.costCents),
          reason: input.reason,
        },
      });

      await recordAudit(tx, {
        companyId: auth.companyId,
        userId: auth.userId,
        action: "BAIXA_ESTOQUE",
        entity: "PRODUCT",
        entityId: product.id,
        metadata: {
          quantity: input.quantity,
          previousStock,
          newStock,
          reason: input.reason,
          movementId: movement.id,
        },
        ip: clientIp(req),
      });

      return { product: updated, movement };
    });

    res.status(201).json({ data: result });
  }),
);

stockRouter.post(
  "/inventory",
  stockRoles,
  asyncHandler(async (req, res) => {
    const auth = req.auth!;
    const input = parse(inventorySchema, req.body);

    const result = await prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM "Product" WHERE id = ${input.productId} AND "companyId" = ${auth.companyId} FOR UPDATE`;
      const product = await tx.product.findFirst({
        where: { id: input.productId, companyId: auth.companyId },
      });
      if (!product) throw notFound("Produto não encontrado.");

      const previousStock = toQuantity(product.stock);
      const delta = roundQuantity(input.countedStock - previousStock);

      if (delta === 0) {
        return { product, movement: null, changed: false };
      }

      const updated = await tx.product.update({
        where: { id: product.id },
        data: { stock: input.countedStock },
      });

      const movement = await tx.stockMovement.create({
        data: {
          companyId: auth.companyId,
          productId: product.id,
          userId: auth.userId,
          type: "AJUSTE",
          quantity: delta,
          previousStock,
          newStock: input.countedStock,
          unitCostCents: product.costCents,
          totalCostCents: movementTotalCostCents(delta, product.costCents),
          reason: input.reason,
        },
      });

      await recordAudit(tx, {
        companyId: auth.companyId,
        userId: auth.userId,
        action: "INVENTARIO_AJUSTADO",
        entity: "PRODUCT",
        entityId: product.id,
        metadata: {
          previousStock,
          countedStock: input.countedStock,
          delta,
          reason: input.reason,
          movementId: movement.id,
        },
        ip: clientIp(req),
      });

      return { product: updated, movement, changed: true };
    });

    res.status(201).json({ data: result });
  }),
);
