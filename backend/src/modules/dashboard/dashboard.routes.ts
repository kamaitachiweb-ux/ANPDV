import { Router } from "express";
import { prisma } from "../../lib/prisma.js";
import { asyncHandler } from "../../lib/http.js";
import { endOfTodaySaoPaulo, startOfTodaySaoPaulo } from "../../lib/dates.js";
import { dashboardOverviewRouter } from "./dashboard-overview.routes.js";

export const dashboardRouter = Router();

dashboardRouter.use(dashboardOverviewRouter);

dashboardRouter.get(
  "/summary",
  asyncHandler(async (req, res) => {
    const auth = req.auth!;
    const from = startOfTodaySaoPaulo();
    const to = endOfTodaySaoPaulo();
    const scopedUserId = auth.role === "VENDEDOR" ? auth.userId : undefined;

    const saleScope = {
      companyId: auth.companyId,
      status: "CONCLUIDA" as const,
      createdAt: { gte: from, lte: to },
      ...(scopedUserId ? { userId: scopedUserId } : {}),
    };

    const [aggregate, canceledCount, lowStockCount, lowStock, topProducts, recentSales, ownCash] =
      await Promise.all([
        prisma.sale.aggregate({
          where: saleScope,
          _count: { _all: true },
          _sum: { totalCents: true, profitCents: true, discountCents: true },
        }),
        prisma.sale.count({
          where: { ...saleScope, status: "CANCELADA" },
        }),
        prisma.product.count({
          where: {
            companyId: auth.companyId,
            active: true,
            stock: { lte: prisma.product.fields.minStock },
          },
        }),
        prisma.product.findMany({
          where: {
            companyId: auth.companyId,
            active: true,
            stock: { lte: prisma.product.fields.minStock },
          },
          orderBy: { stock: "asc" },
          take: 5,
          select: { id: true, name: true, sku: true, stock: true, minStock: true },
        }),
        prisma.saleItem.groupBy({
          by: ["productId", "productName"],
          where: { sale: saleScope },
          _sum: { quantity: true, totalCents: true },
          orderBy: { _sum: { totalCents: "desc" } },
          take: 5,
        }),
        prisma.sale.findMany({
          where: saleScope,
          orderBy: { createdAt: "desc" },
          take: 6,
          include: { user: { select: { name: true } }, payments: true },
        }),
        prisma.cashSession.findFirst({
          where: { companyId: auth.companyId, userId: auth.userId, status: "ABERTO" },
          select: { id: true, openedAt: true, openingAmountCents: true },
        }),
      ]);

    const salesCount = aggregate._count._all;
    const revenueCents = aggregate._sum.totalCents ?? 0;
    const cashMovements = ownCash
      ? await prisma.cashMovement.aggregate({
          where: { companyId: auth.companyId, cashSessionId: ownCash.id },
          _sum: { amountCents: true },
        })
      : null;

    res.json({
      data: {
        today: {
          salesCount,
          canceledCount,
          revenueCents,
          profitCents: aggregate._sum.profitCents ?? 0,
          discountCents: aggregate._sum.discountCents ?? 0,
          averageTicketCents: salesCount > 0 ? Math.round(revenueCents / salesCount) : 0,
        },
        lowStockCount,
        lowStock,
        topProducts: topProducts.map((row) => ({
          productId: row.productId,
          productName: row.productName,
          quantity: row._sum.quantity ?? 0,
          totalCents: row._sum.totalCents ?? 0,
        })),
        recentSales,
        cash: ownCash
          ? {
              open: true,
              ...ownCash,
              expectedCashCents:
                ownCash.openingAmountCents + (cashMovements?._sum.amountCents ?? 0),
            }
          : {
              open: false,
              id: null,
              openedAt: null,
              openingAmountCents: 0,
              expectedCashCents: 0,
            },
      },
    });
  }),
);
