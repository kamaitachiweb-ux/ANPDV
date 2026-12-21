import type { Prisma } from "../../generated/prisma/client.js";
import { ApiError, conflict, notFound } from "../../lib/errors.js";
import { endOfDateSaoPaulo, startOfDateSaoPaulo, startOfTodaySaoPaulo } from "../../lib/dates.js";
import { recordAudit } from "../../services/audit.js";
import type { PaymentMethod } from "../../generated/prisma/client.js";

export async function refreshOverdueReceivables(
  tx: Prisma.TransactionClient,
  companyId: string,
) {
  await tx.accountReceivable.updateMany({
    where: {
      companyId,
      status: "PENDENTE",
      dueDate: { lt: startOfTodaySaoPaulo() },
    },
    data: { status: "ATRASADA" },
  });
}

export async function listReceivables(
  tx: Prisma.TransactionClient,
  input: {
    companyId: string;
    filters: {
      status: "open" | "all" | "PENDENTE" | "PAGO" | "ATRASADA" | "CANCELADA";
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
      ? { in: ["PENDENTE", "ATRASADA"] as Array<"PENDENTE" | "ATRASADA"> }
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
      },
    }),
  ]);

  return { total, receivables };
}

export async function receiveReceivable(
  tx: Prisma.TransactionClient,
  input: {
    companyId: string;
    userId: string;
    receivableId: string;
    paymentMethod: PaymentMethod;
    ip?: string | null;
  },
) {
  await tx.$queryRaw`SELECT id FROM "accounts_receivable" WHERE id = ${input.receivableId} AND "companyId" = ${input.companyId} FOR UPDATE`;
  const receivable = await tx.accountReceivable.findFirst({
    where: { id: input.receivableId, companyId: input.companyId },
    include: { customer: true, sale: { select: { number: true } } },
  });
  if (!receivable) throw notFound("Fiado nÃ£o encontrado.");
  if (receivable.status === "PAGO") {
    throw conflict("Este fiado jÃ¡ foi recebido.", "FIADO_JA_PAGO");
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

  const paidAt = new Date();
  await tx.accountReceivable.update({
    where: { id: receivable.id },
    data: {
      status: "PAGO",
      paidAt,
      paidByUserId: input.userId,
      paymentMethod: input.paymentMethod,
    },
  });

  await tx.cashMovement.create({
    data: {
      companyId: input.companyId,
      cashSessionId: freshSession.id,
      userId: input.userId,
      type: "RECEBIMENTO_FIADO",
      amountCents: receivable.amountCents,
      paymentMethod: input.paymentMethod,
      receivableId: receivable.id,
      reason: `Recebimento fiado - ${receivable.customer.name} - venda #${String(receivable.sale.number).padStart(6, "0")}`,
    },
  });

  await recordAudit(tx, {
    companyId: input.companyId,
    userId: input.userId,
    action: "FIADO_RECEBIDO",
    entity: "RECEIVABLE",
    entityId: receivable.id,
    metadata: {
      customerId: receivable.customerId,
      saleNumber: receivable.sale.number,
      amountCents: receivable.amountCents,
      paymentMethod: input.paymentMethod,
    },
    ip: input.ip ?? null,
  });

  return {
    receivableId: receivable.id,
    amountCents: receivable.amountCents,
    paymentMethod: input.paymentMethod,
    paidAt,
    cashSessionId: freshSession.id,
  };
}
