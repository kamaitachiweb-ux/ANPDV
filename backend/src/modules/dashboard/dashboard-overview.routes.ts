import { Router } from "express";
import { prisma } from "../../lib/prisma.js";
import { asyncHandler } from "../../lib/http.js";
import { parse } from "../../lib/validation.js";
import { endOfDateSaoPaulo, endOfTodaySaoPaulo, startOfDateSaoPaulo } from "../../lib/dates.js";
import { dashboardQuerySchema } from "./dashboard.schemas.js";
import {
  categories,
  fillSeries,
  paymentMethods,
  projection,
  resolveRange,
  salesSeries,
  sellers,
  topProducts,
} from "./dashboard.service.js";

export const dashboardOverviewRouter = Router();

/**
 * Visão consolidada do dashboard. Todos os agregados são calculados no banco
 * (SQL parametrizado ou groupBy) e sempre filtrados por company_id.
 */
dashboardOverviewRouter.get(
  "/overview",
  asyncHandler(async (req, res) => {
    const auth = req.auth!;
    const query = parse(dashboardQuerySchema, req.query);
    const range = resolveRange(query);
    const scopedUserId = auth.role === "VENDEDOR" ? auth.userId : undefined;

    const saleScope = {
      companyId: auth.companyId,
      status: "CONCLUIDA" as const,
      createdAt: { gte: range.from, lte: range.to },
      ...(scopedUserId ? { userId: scopedUserId } : {}),
    };

    const [
      salesAggregate,
      canceledCount,
      itemsAggregate,
      seriesRaw,
      methods,
      sellerRows,
      top,
      categoryRows,
      projectionData,
      lowStockCount,
      lowStock,
      outOfStockCount,
      receivablesAggregate,
      receivablesOverdueCount,
      payablesAggregate,
      payablesOverdueCount,
      receivableMonths,
      payableMonths,
      recentSales,
      activities,
    ] = await Promise.all([
      prisma.sale.aggregate({
        where: saleScope,
        _count: { _all: true },
        _sum: { totalCents: true, profitCents: true, discountCents: true },
      }),
      prisma.sale.count({
        where: {
          companyId: auth.companyId,
          status: "CANCELADA",
          createdAt: { gte: range.from, lte: range.to },
        },
      }),
      prisma.saleItem.aggregate({
        where: { sale: saleScope },
        _sum: { quantity: true },
      }),
      salesSeries(prisma, {
        companyId: auth.companyId,
        from: range.from,
        to: range.to,
      }),
      paymentMethods(prisma, {
        companyId: auth.companyId,
        from: range.from,
        to: range.to,
      }),
      sellers(prisma, {
        companyId: auth.companyId,
        from: range.from,
        to: range.to,
      }),
      topProducts(prisma, {
        companyId: auth.companyId,
        from: range.from,
        to: range.to,
        limit: 10,
      }),
      categories(prisma, {
        companyId: auth.companyId,
        from: range.from,
        to: range.to,
        limit: 8,
      }),
      projection(prisma, {
        companyId: auth.companyId,
        to: range.to,
        days: 30,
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
        take: 8,
        select: {
          id: true,
          name: true,
          sku: true,
          stock: true,
          minStock: true,
          priceCents: true,
        },
      }),
      prisma.product.count({
        where: { companyId: auth.companyId, active: true, stock: { lte: 0 } },
      }),
      prisma.accountReceivable.aggregate({
        where: {
          companyId: auth.companyId,
          status: { in: ["EM_ABERTO", "PARCIAL", "ATRASADA"] },
        },
        _sum: { amountCents: true, paidCents: true },
      }),
      prisma.accountReceivable.count({
        where: { companyId: auth.companyId, status: "ATRASADA" },
      }),
      prisma.purchase.aggregate({
        where: { companyId: auth.companyId, paymentStatus: "PENDENTE" },
        _sum: { totalCents: true },
      }),
      prisma.purchase.count({
        where: {
          companyId: auth.companyId,
          paymentStatus: "PENDENTE",
          dueDate: { lt: endOfTodaySaoPaulo() },
        },
      }),
      prisma.$queryRaw<Array<{ month: string; amountCents: number }>>`
        SELECT
          to_char(date_trunc('month', r."dueDate" AT TIME ZONE 'America/Sao_Paulo'), 'YYYY-MM') AS "month",
          COALESCE(SUM(r."amountCents" - r."paidCents"), 0)::numeric AS "amountCents"
        FROM "accounts_receivable" r
        WHERE r."companyId" = ${auth.companyId}
          AND r.status IN ('EM_ABERTO', 'PARCIAL', 'ATRASADA')
        GROUP BY 1
        ORDER BY 1
      `,
      prisma.$queryRaw<Array<{ month: string; amountCents: number }>>`
        SELECT
          to_char(date_trunc('month', p."dueDate" AT TIME ZONE 'America/Sao_Paulo'), 'YYYY-MM') AS "month",
          COALESCE(SUM(p."totalCents"), 0)::numeric AS "amountCents"
        FROM "Purchase" p
        WHERE p."companyId" = ${auth.companyId}
          AND p."paymentStatus" = 'PENDENTE'
          AND p."dueDate" IS NOT NULL
        GROUP BY 1
        ORDER BY 1
      `,
      prisma.sale.findMany({
        where: {
          companyId: auth.companyId,
          createdAt: { gte: range.from, lte: range.to },
          ...(scopedUserId ? { userId: scopedUserId } : {}),
        },
        orderBy: { createdAt: "desc" },
        take: 6,
        include: {
          user: { select: { name: true } },
          customer: { select: { name: true } },
          payments: true,
          _count: { select: { items: true } },
        },
      }),
      prisma.auditLog.findMany({
        where: { companyId: auth.companyId },
        orderBy: { createdAt: "desc" },
        take: 8,
        include: { user: { select: { name: true } } },
      }),
    ]);

    const revenueCents = salesAggregate._sum.totalCents ?? 0;
    const salesCount = salesAggregate._count._all;
    const receivablesOpenCents = Math.max(
      0,
      (receivablesAggregate._sum.amountCents ?? 0) - (receivablesAggregate._sum.paidCents ?? 0),
    );

    // Seis meses (o atual e os cinco anteriores) para o comparativo a pagar × a receber.
    const months: Array<{ month: string; receivableCents: number; payableCents: number }> = [];
    const receivableMap = new Map(
      receivableMonths.map((row) => [row.month, Number(row.amountCents)]),
    );
    const payableMap = new Map(
      payableMonths.map((row) => [row.month, Number(row.amountCents)]),
    );
    const now = new Date();
    for (let offset = 5; offset >= 0; offset -= 1) {
      const date = new Date(
        Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - offset, 1),
      );
      const month = date.toISOString().slice(0, 7);
      months.push({
        month,
        receivableCents: receivableMap.get(month) ?? 0,
        payableCents: payableMap.get(month) ?? 0,
      });
    }

    const alerts: Array<{
      severity: "critical" | "warning" | "info";
      title: string;
      description: string;
      href: string;
    }> = [];

    if (receivablesOverdueCount > 0) {
      alerts.push({
        severity: "critical",
        title: `${receivablesOverdueCount} conta(s) a prazo atrasada(s)`,
        description: "Cobrança recomendada para evitar perda de receita.",
        href: "/contas-a-prazo",
      });
    }
    if (payablesOverdueCount > 0) {
      alerts.push({
        severity: "critical",
        title: `${payablesOverdueCount} conta(s) a pagar vencida(s)`,
        description: "Notas de compra em aberto já passaram do vencimento.",
        href: "/compras",
      });
    }
    if (lowStockCount > 0) {
      alerts.push({
        severity: "warning",
        title: `${lowStockCount} produto(s) abaixo do estoque mínimo`,
        description: "Reponha para não perder vendas.",
        href: "/estoque",
      });
    }
    if (outOfStockCount > 0) {
      alerts.push({
        severity: "critical",
        title: `${outOfStockCount} produto(s) sem estoque`,
        description: "Itens indisponíveis para venda.",
        href: "/estoque",
      });
    }
    if (canceledCount > 0) {
      alerts.push({
        severity: "warning",
        title: `${canceledCount} venda(s) cancelada(s) no período`,
        description: "Confira o motivo do cancelamento no histórico.",
        href: "/vendas",
      });
    }
    if (alerts.length === 0) {
      alerts.push({
        severity: "info",
        title: "Nenhum alerta crítico",
        description: "Estoque, fiados e contas a pagar estão em dia.",
        href: "/",
      });
    }

    res.json({
      data: {
        period: {
          key: range.key,
          label: range.label,
          from: range.from.toISOString(),
          to: range.to.toISOString(),
          days: range.days,
        },
        kpis: {
          revenueCents,
          profitCents: salesAggregate._sum.profitCents ?? 0,
          discountCents: salesAggregate._sum.discountCents ?? 0,
          salesCount,
          canceledCount,
          averageTicketCents: salesCount > 0 ? Math.round(revenueCents / salesCount) : 0,
          itemsSold: Number(itemsAggregate._sum.quantity ?? 0),
          lowStockCount,
          outOfStockCount,
          receivablesOpenCents,
          receivablesOverdueCount,
          payablesOpenCents: payablesAggregate._sum.totalCents ?? 0,
          payablesOverdueCount,
        },
        series: fillSeries(seriesRaw, range),
        paymentMethods: methods,
        sellers: sellerRows,
        topProducts: top,
        categories: categoryRows,
        stock: {
          lowStock: lowStock.map((product) => ({
            ...product,
            stock: Number(product.stock),
            minStock: Number(product.minStock),
          })),
        },
        finance: { months },
        projection: projectionData,
        recentSales: recentSales.map((sale) => ({
          id: sale.id,
          number: sale.number,
          createdAt: sale.createdAt,
          totalCents: sale.totalCents,
          status: sale.status,
          user: sale.user,
          customer: sale.customer,
          payments: sale.payments,
          items: sale._count.items,
        })),
        alerts,
        activities: activities.map((activity) => ({
          id: activity.id,
          action: activity.action,
          entity: activity.entity,
          createdAt: activity.createdAt,
          user: activity.user,
        })),
      },
    });
  }),
);
