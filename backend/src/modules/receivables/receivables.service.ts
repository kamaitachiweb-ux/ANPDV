import type { Prisma } from "../../generated/prisma/client.js";
import { ApiError, badRequest, conflict, notFound } from "../../lib/errors.js";
import {
  endOfDateSaoPaulo,
  endOfTodaySaoPaulo,
  startOfDateSaoPaulo,
  startOfTodaySaoPaulo,
} from "../../lib/dates.js";
import { recordAudit } from "../../services/audit.js";
import type { PaymentMethod } from "../../generated/prisma/client.js";

export const OPEN_STATUSES = ["EM_ABERTO", "PARCIAL", "ATRASADA"] as const;

/** Atualiza para ATRASADA as contas em aberto (ou parcialmente pagas) que venceram. */
export async function refreshOverdueReceivables(
  tx: Prisma.TransactionClient,
  companyId: string,
) {
  await tx.accountReceivable.updateMany({
    where: {
      companyId,
      status: { in: ["EM_ABERTO", "PARCIAL"] },
      dueDate: { lt: startOfTodaySaoPaulo() },
    },
    data: { status: "ATRASADA" },
  });
}

export function remainingCents(receivable: { amountCents: number; paidCents: number }): number {
  return Math.max(0, receivable.amountCents - receivable.paidCents);
}

export async function listReceivables(
  tx: Prisma.TransactionClient,
  input: {
    companyId: string;
    filters: {
      status:
        | "open"
        | "all"
        | "EM_ABERTO"
        | "PARCIAL"
        | "PAGA"
        | "ATRASADA"
        | "CANCELADA";
      q?: string;
      customerId?: string;
      from?: string;
      to?: string;
      skip: number;
      take: number;
    };
  },
) {
  await refreshOverdueReceivables(tx, input.companyId);

  const statusFilter =
    input.filters.status === "open"
      ? { in: [...OPEN_STATUSES] }
      : input.filters.status === "all"
        ? undefined
        : input.filters.status;

  const where: Prisma.AccountReceivableWhereInput = {
    companyId: input.companyId,
    ...(statusFilter ? { status: statusFilter } : {}),
    ...(input.filters.customerId ? { customerId: input.filters.customerId } : {}),
    ...(input.filters.from || input.filters.to
      ? {
          dueDate: {
            ...(input.filters.from ? { gte: startOfDateSaoPaulo(input.filters.from) } : {}),
            ...(input.filters.to ? { lte: endOfDateSaoPaulo(input.filters.to) } : {}),
          },
        }
      : {}),
    ...(input.filters.q
      ? {
          customer: {
            OR: [
              { name: { contains: input.filters.q, mode: "insensitive" } },
              { document: { contains: input.filters.q.replace(/\D/g, "") } },
            ],
          },
        }
      : {}),
  };

  const [total, receivables] = await Promise.all([
    tx.accountReceivable.count({ where }),
    tx.accountReceivable.findMany({
      where,
      orderBy: [{ dueDate: "asc" }, { createdAt: "asc" }],
      skip: input.filters.skip,
      take: input.filters.take,
      include: {
        customer: {
          select: { id: true, name: true, document: true, phone: true, creditLimitCents: true },
        },
        sale: { select: { id: true, number: true, totalCents: true, createdAt: true } },
        paidBy: { select: { id: true, name: true } },
        payments: {
          orderBy: { createdAt: "asc" },
          include: { user: { select: { id: true, name: true } } },
        },
      },
    }),
  ]);

  return {
    total,
    receivables: receivables.map((receivable) => ({
      ...receivable,
      remainingCents: remainingCents(receivable),
    })),
  };
}

/**
 * Resumo por cliente para a tela "Contas a Prazo": saldo devedor total,
 * contas em aberto e a mais antiga em atraso.
 */
export async function listCustomerDebts(
  tx: Prisma.TransactionClient,
  input: { companyId: string; q?: string; skip: number; take: number },
) {
  await refreshOverdueReceivables(tx, input.companyId);

  const where: Prisma.AccountReceivableWhereInput = {
    companyId: input.companyId,
    status: { in: [...OPEN_STATUSES] },
    ...(input.q
      ? {
          customer: {
            OR: [
              { name: { contains: input.q, mode: "insensitive" } },
              { document: { contains: input.q.replace(/\D/g, "") } },
            ],
          },
        }
      : {}),
  };

  const grouped = await tx.accountReceivable.groupBy({
    by: ["customerId"],
    where,
    _sum: { amountCents: true, paidCents: true },
    _count: { _all: true },
    _min: { dueDate: true },
  });

  const customers = await tx.customer.findMany({
    where: {
      id: { in: grouped.map((row) => row.customerId) },
    },
    select: {
      id: true,
      name: true,
      document: true,
      phone: true,
      creditLimitCents: true,
    },
  });
  const customerMap = new Map(customers.map((customer) => [customer.id, customer]));

  const overdue = await tx.accountReceivable.groupBy({
    by: ["customerId"],
    where: { ...where, status: "ATRASADA" },
    _count: { _all: true },
    _min: { dueDate: true },
  });
  const overdueMap = new Map(overdue.map((row) => [row.customerId, row]));

  const rows = grouped
    .map((row) => {
      const customer = customerMap.get(row.customerId);
      if (!customer) return null;
      const totalCents = row._sum.amountCents ?? 0;
      const paidCents = row._sum.paidCents ?? 0;
      const debtCents = Math.max(0, totalCents - paidCents);
      const overdueRow = overdueMap.get(row.customerId);
      return {
        customer,
        openCount: row._count._all,
        debtCents,
        overdueCount: overdueRow?._count._all ?? 0,
        oldestDueDate: row._min.dueDate,
        oldestOverdueDueDate: overdueRow?._min.dueDate ?? null,
        creditLimitCents: customer.creditLimitCents,
        availableCreditCents:
          customer.creditLimitCents === null
            ? null
            : Math.max(0, customer.creditLimitCents - debtCents),
      };
    })
    .filter((row): row is NonNullable<typeof row> => row !== null)
    .filter((row) => row.debtCents > 0)
    .sort((a, b) => {
      if (a.overdueCount !== b.overdueCount) return b.overdueCount - a.overdueCount;
      return b.debtCents - a.debtCents;
    });

  const total = rows.length;

  const today = startOfTodaySaoPaulo();
  const inSevenDays = new Date(today.getTime() + 7 * 24 * 60 * 60 * 1000);
  const [dueTodayCount, dueSoonCount] = await Promise.all([
    tx.accountReceivable.count({
      where: {
        companyId: input.companyId,
        status: { in: [...OPEN_STATUSES] },
        dueDate: { gte: today, lte: endOfTodaySaoPaulo(today) },
      },
    }),
    tx.accountReceivable.count({
      where: {
        companyId: input.companyId,
        status: { in: [...OPEN_STATUSES] },
        dueDate: { gte: today, lte: endOfTodaySaoPaulo(inSevenDays) },
      },
    }),
  ]);

  return {
    total,
    customers: rows.slice(input.skip, input.skip + input.take),
    totals: {
      debtCents: rows.reduce((acc, row) => acc + row.debtCents, 0),
      overdueCount: rows.reduce((acc, row) => acc + row.overdueCount, 0),
      dueTodayCount,
      dueSoonCount,
    },
  };
}

export async function receiveReceivable(
  tx: Prisma.TransactionClient,
  input: {
    companyId: string;
    userId: string;
    receivableId: string;
    amountCents: number;
    paymentMethod: PaymentMethod;
    note?: string | null;
    ip?: string | null;
  },
) {
  await tx.$queryRaw`SELECT id FROM "accounts_receivable" WHERE id = ${input.receivableId} AND "companyId" = ${input.companyId} FOR UPDATE`;
  const receivable = await tx.accountReceivable.findFirst({
    where: { id: input.receivableId, companyId: input.companyId },
    include: { customer: true, sale: { select: { number: true } } },
  });
  if (!receivable) throw notFound("Conta a prazo não encontrada.");
  if (receivable.status === "CANCELADA") {
    throw conflict("Esta conta a prazo foi cancelada.", "FIADO_CANCELADO");
  }
  if (receivable.status === "PAGA") {
    throw conflict("Esta conta a prazo já foi quitada.", "FIADO_JA_PAGO");
  }

  const remaining = remainingCents(receivable);
  if (remaining <= 0) {
    throw conflict("Esta conta a prazo não tem saldo em aberto.", "FIADO_SEM_SALDO");
  }
  if (!Number.isInteger(input.amountCents) || input.amountCents <= 0) {
    throw badRequest("Informe um valor maior que zero para receber.", "VALOR_INVALIDO");
  }
  if (input.amountCents > remaining) {
    throw badRequest(
      `O valor recebido é maior que o saldo em aberto (R$ ${(remaining / 100).toFixed(2)}).`,
      "VALOR_ACIMA_DO_SALDO",
    );
  }

  const cashSession = await tx.cashSession.findFirst({
    where: { companyId: input.companyId, userId: input.userId, status: "ABERTO" },
  });
  if (!cashSession) {
    throw conflict(
      "Abra o seu caixa antes de registrar o recebimento.",
      "CAIXA_NAO_ABERTO",
    );
  }
  await tx.$queryRaw`SELECT id FROM "CashSession" WHERE id = ${cashSession.id} FOR UPDATE`;
  const freshSession = await tx.cashSession.findUnique({ where: { id: cashSession.id } });
  if (!freshSession || freshSession.status !== "ABERTO") {
    throw conflict("O caixa foi fechado. Abra um novo caixa para receber.", "CAIXA_FECHADO");
  }

  const company = await tx.company.update({
    where: { id: input.companyId },
    data: { receivableSequence: { increment: 1 } },
  });

  const paidCents = receivable.paidCents + input.amountCents;
  const settled = paidCents >= receivable.amountCents;
  const paidAt = settled ? new Date() : null;

  const payment = await tx.receivablePayment.create({
    data: {
      companyId: input.companyId,
      receivableId: receivable.id,
      cashSessionId: freshSession.id,
      userId: input.userId,
      receiptNumber: company.receivableSequence,
      amountCents: input.amountCents,
      method: input.paymentMethod,
      note: input.note?.trim() || null,
    },
    include: { user: { select: { id: true, name: true } } },
  });

  await tx.accountReceivable.update({
    where: { id: receivable.id },
    data: {
      paidCents,
      status: settled ? "PAGA" : "PARCIAL",
      paidAt,
      paidByUserId: settled ? input.userId : receivable.paidByUserId,
      paymentMethod: input.paymentMethod,
    },
  });

  await tx.cashMovement.create({
    data: {
      companyId: input.companyId,
      cashSessionId: freshSession.id,
      userId: input.userId,
      type: "RECEBIMENTO_FIADO",
      amountCents: input.amountCents,
      paymentMethod: input.paymentMethod,
      receivableId: receivable.id,
      reason: `Recebimento de fiado - ${receivable.customer.name} - venda #${String(receivable.sale.number).padStart(6, "0")} - recibo ${String(company.receivableSequence).padStart(6, "0")}`,
    },
  });

  await recordAudit(tx, {
    companyId: input.companyId,
    userId: input.userId,
    action: settled ? "FIADO_RECEBIDO" : "FIADO_RECEBIDO_PARCIAL",
    entity: "RECEIVABLE",
    entityId: receivable.id,
    metadata: {
      customerId: receivable.customerId,
      saleNumber: receivable.sale.number,
      amountCents: input.amountCents,
      remainingCents: Math.max(0, receivable.amountCents - paidCents),
      receiptNumber: company.receivableSequence,
      paymentMethod: input.paymentMethod,
      note: input.note?.trim() || null,
    },
    ip: input.ip ?? null,
  });

  return {
    receivableId: receivable.id,
    amountCents: input.amountCents,
    paidCents,
    remainingCents: Math.max(0, receivable.amountCents - paidCents),
    status: settled ? "PAGA" : "PARCIAL",
    receiptNumber: company.receivableSequence,
    paymentMethod: input.paymentMethod,
    paidAt,
    cashSessionId: freshSession.id,
    payment,
  };
}

/** Recibo de um recebimento, para impressão. */
export async function getReceipt(
  tx: Prisma.TransactionClient,
  input: { companyId: string; receiptNumber: number },
) {
  const payment = await tx.receivablePayment.findFirst({
    where: { companyId: input.companyId, receiptNumber: input.receiptNumber },
    include: {
      user: { select: { id: true, name: true } },
      receivable: {
        include: {
          customer: { select: { id: true, name: true, document: true, phone: true } },
          sale: { select: { id: true, number: true, totalCents: true, createdAt: true } },
          payments: { orderBy: { createdAt: "asc" } },
        },
      },
    },
  });
  if (!payment) throw notFound("Recibo não encontrado.");
  return payment;
}
