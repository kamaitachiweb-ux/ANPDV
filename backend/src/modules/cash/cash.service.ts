import type { CashSession, PaymentMethod, Prisma, Role } from "../../generated/prisma/client.js";
import { ApiError, forbidden, notFound } from "../../lib/errors.js";
import { conflict } from "../../lib/errors.js";
import { endOfDateSaoPaulo, startOfDateSaoPaulo } from "../../lib/dates.js";

const EMPTY_PAYMENTS: Record<PaymentMethod, number> = {
  DINHEIRO: 0,
  PIX: 0,
  DEBITO: 0,
  CREDITO: 0,
  OUTRO: 0,
  VENDA_A_PRAZO: 0,
};

export function movementAffectsCash(movement: {
  type: string;
  paymentMethod?: string | null;
}): boolean {
  if (movement.type === "RECEBIMENTO_FIADO") {
    return movement.paymentMethod === "DINHEIRO";
  }
  return true;
}

export async function lockCashSession(
  tx: Prisma.TransactionClient,
  id: string,
  companyId: string,
): Promise<CashSession> {
  await tx.$queryRaw`SELECT id FROM "CashSession" WHERE id = ${id} AND "companyId" = ${companyId} FOR UPDATE`;
  const session = await tx.cashSession.findFirst({ where: { id, companyId } });
  if (!session) throw notFound("Caixa não encontrado.");
  return session;
}

export async function getCashSummary(tx: Prisma.TransactionClient, session: CashSession) {
  const [payments, salesAgg, canceledCount, movements] = await Promise.all([
    tx.salePayment.groupBy({
      by: ["method"],
      where: {
        sale: { companyId: session.companyId, cashSessionId: session.id, status: "CONCLUIDA" },
      },
      _sum: { amountCents: true },
    }),
    tx.sale.aggregate({
      where: { companyId: session.companyId, cashSessionId: session.id, status: "CONCLUIDA" },
      _count: { _all: true },
      _sum: { totalCents: true, discountCents: true, profitCents: true },
    }),
    tx.sale.count({
      where: { companyId: session.companyId, cashSessionId: session.id, status: "CANCELADA" },
    }),
    tx.cashMovement.findMany({
      where: { cashSessionId: session.id, companyId: session.companyId },
      orderBy: { createdAt: "desc" },
      include: { user: { select: { id: true, name: true } } },
    }),
  ]);

  const paymentTotals: Record<PaymentMethod, number> = { ...EMPTY_PAYMENTS };
  for (const row of payments) {
    paymentTotals[row.method] = row._sum.amountCents ?? 0;
  }

  const movementSum = movements
    .filter((movement) => movementAffectsCash(movement))
    .reduce((acc, movement) => acc + movement.amountCents, 0);
  const computedExpected = session.openingAmountCents + movementSum;
  const expectedCashCents =
    session.status === "FECHADO" && session.expectedCashCents !== null
      ? session.expectedCashCents
      : computedExpected;

  const sangriasCents = movements
    .filter((m) => m.type === "SANGRIA")
    .reduce((acc, m) => acc + Math.abs(m.amountCents), 0);
  const reforcosCents = movements
    .filter((m) => m.type === "REFORCO")
    .reduce((acc, m) => acc + m.amountCents, 0);
  const estornosCents = movements
    .filter((m) => m.type === "ESTORNO_VENDA")
    .reduce((acc, m) => acc + Math.abs(m.amountCents), 0);

  const salesCount = salesAgg._count._all;
  const salesTotalCents = salesAgg._sum.totalCents ?? 0;

  const totals = {
    salesCount,
    canceledSalesCount: canceledCount,
    salesTotalCents,
    discountCents: salesAgg._sum.discountCents ?? 0,
    profitCents: salesAgg._sum.profitCents ?? 0,
    averageTicketCents: salesCount > 0 ? Math.round(salesTotalCents / salesCount) : 0,
    openingAmountCents: session.openingAmountCents,
    sangriasCents,
    reforcosCents,
    estornosCents,
    expectedCashCents,
    countedCashCents: session.countedCashCents,
    differenceCents:
      session.countedCashCents === null ? null : session.countedCashCents - expectedCashCents,
  };

  // Caixa fechado é imutável: devolve o retrato do fechamento, mesmo que
  // uma venda tenha sido cancelada depois (o estorno vai para outro caixa).
  if (session.status === "FECHADO" && session.closingSnapshot) {
    const snapshot = session.closingSnapshot as {
      payments?: Partial<Record<PaymentMethod, number>>;
      totals?: Partial<typeof totals>;
    };
    const snapshotPayments: Record<PaymentMethod, number> = { ...EMPTY_PAYMENTS };
    for (const method of Object.keys(EMPTY_PAYMENTS) as PaymentMethod[]) {
      const value = snapshot.payments?.[method];
      if (typeof value === "number") snapshotPayments[method] = value;
    }
    const snapshotTotals = {
      ...totals,
      ...(snapshot.totals ?? {}),
      countedCashCents: session.countedCashCents,
      differenceCents:
        session.countedCashCents === null ? null : session.countedCashCents - expectedCashCents,
    };
    return {
      session: {
        ...session,
        closingSnapshot: undefined,
        expectedCashCents,
        computedExpectedCashCents: computedExpected,
        differenceCents: snapshotTotals.differenceCents,
      },
      payments: snapshotPayments,
      totals: snapshotTotals,
      movements,
    };
  }

  return {
    session: {
      ...session,
      expectedCashCents,
      computedExpectedCashCents: computedExpected,
      differenceCents:
        session.countedCashCents === null ? null : session.countedCashCents - expectedCashCents,
    },
    payments: paymentTotals,
    totals,
    movements,
  };
}

export async function getCurrentCash(
  companyId: string,
  userId: string,
  tx: Prisma.TransactionClient,
) {
  const session = await tx.cashSession.findFirst({
    where: { companyId, userId, status: "ABERTO" },
    orderBy: { openedAt: "desc" },
  });
  if (!session) return null;
  return getCashSummary(tx, session);
}

export async function getCashSessionForUser(
  tx: Prisma.TransactionClient,
  input: { id: string; companyId: string; userId: string; role: Role },
) {
  const session = await tx.cashSession.findFirst({
    where: { id: input.id, companyId: input.companyId },
  });
  if (!session) throw notFound("Caixa não encontrado.");
  if (input.role === "VENDEDOR" && session.userId !== input.userId) {
    throw forbidden("Você só pode consultar os seus próprios caixas.");
  }
  return getCashSummary(tx, session);
}

export function assertCanOperateSession(
  session: CashSession,
  userId: string,
  role: Role,
  action: "close" | "movement",
) {
  if (session.userId !== userId && role === "VENDEDOR") {
    throw forbidden(
      action === "close"
        ? "Você só pode fechar o seu próprio caixa."
        : "Você só pode movimentar o seu próprio caixa.",
    );
  }
  if (session.status !== "ABERTO") {
    throw conflict("Este caixa já está fechado e é somente leitura.", "CAIXA_FECHADO");
  }
}

export async function listCashSessions(
  tx: Prisma.TransactionClient,
  input: {
    companyId: string;
    role: Role;
    userId: string;
    filters: {
      from?: string;
      to?: string;
      userId?: string;
      status: "ABERTO" | "FECHADO" | "all";
      skip: number;
      take: number;
    };
  },
) {
  const scopedUserId =
    input.role === "VENDEDOR" ? input.userId : input.filters.userId ?? undefined;

  const where: Prisma.CashSessionWhereInput = {
    companyId: input.companyId,
    ...(scopedUserId ? { userId: scopedUserId } : {}),
    ...(input.filters.status === "all" ? {} : { status: input.filters.status }),
    ...(input.filters.from || input.filters.to
      ? {
          openedAt: {
            ...(input.filters.from ? { gte: startOfDateSaoPaulo(input.filters.from) } : {}),
            ...(input.filters.to ? { lte: endOfDateSaoPaulo(input.filters.to) } : {}),
          },
        }
      : {}),
  };

  const [total, sessions] = await Promise.all([
    tx.cashSession.count({ where }),
    tx.cashSession.findMany({
      where,
      orderBy: { openedAt: "desc" },
      skip: input.filters.skip,
      take: input.filters.take,
      include: {
        user: { select: { id: true, name: true, role: true } },
        sales: { select: { id: true, status: true, totalCents: true } },
        movements: { select: { type: true, amountCents: true, paymentMethod: true } },
      },
    }),
  ]);

  return {
    total,
    sessions: sessions.map((session) => {
      const concluded = session.sales.filter((sale) => sale.status === "CONCLUIDA");
      const movementSum = session.movements
        .filter((movement) => movementAffectsCash(movement))
        .reduce((acc, movement) => acc + movement.amountCents, 0);
      const computedExpected = session.openingAmountCents + movementSum;
      return {
        id: session.id,
        userId: session.userId,
        user: session.user,
        status: session.status,
        openingAmountCents: session.openingAmountCents,
        openedAt: session.openedAt,
        closedAt: session.closedAt,
        expectedCashCents:
          session.status === "FECHADO"
            ? session.expectedCashCents ?? computedExpected
            : computedExpected,
        countedCashCents: session.countedCashCents,
        differenceCents: session.differenceCents,
        salesCount: concluded.length,
        salesTotalCents: concluded.reduce((acc, sale) => acc + sale.totalCents, 0),
      };
    }),
  };
}

export function ensureSangriaAvailable(expectedCashCents: number, amountCents: number) {
  if (amountCents > expectedCashCents) {
    throw new ApiError(
      409,
      "SANGRIA_INSUFICIENTE",
      `Sangria maior que o dinheiro disponível em caixa (${formatBRL(expectedCashCents)}).`,
    );
  }
}

export function formatBRL(cents: number): string {
  return new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(
    cents / 100,
  );
}
