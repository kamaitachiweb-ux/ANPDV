import type {
  PaymentMethod,
  Prisma,
  Role,
  Sale,
} from "../../generated/prisma/client.js";
import { ApiError, badRequest, conflict, forbidden, notFound } from "../../lib/errors.js";
import {
  endOfDateSaoPaulo,
  startOfDateSaoPaulo,
  startOfTodaySaoPaulo,
} from "../../lib/dates.js";
import { lineTotalCents, roundQuantity, toQuantity } from "../../services/stock.js";
import type { CancelSaleInput, CreateSaleInput } from "./sales.schemas.js";

export const saleDetailInclude = {
  items: { orderBy: { productName: "asc" } },
  payments: true,
  user: { select: { id: true, name: true, email: true } },
  customer: { select: { id: true, name: true, document: true, phone: true, creditLimitCents: true } },
  receivable: {
    select: {
      id: true,
      amountCents: true,
      dueDate: true,
      status: true,
      installments: true,
      paidAt: true,
      canceledAt: true,
      paymentMethod: true,
    },
  },
  canceledBy: { select: { id: true, name: true } },
  cashSession: {
    select: {
      id: true,
      openedAt: true,
      closedAt: true,
      status: true,
      openingAmountCents: true,
    },
  },
  company: { select: { id: true, name: true, document: true, phone: true } },
} satisfies Prisma.SaleInclude;

export function saleNumber(sale: Pick<Sale, "number">): string {
  return `#${String(sale.number).padStart(6, "0")}`;
}

export function discountFor(
  baseCents: number,
  discount: { type: "VALOR" | "PERCENT"; value: number } | null | undefined,
): number {
  if (!discount || discount.value === 0) return 0;
  const raw =
    discount.type === "VALOR"
      ? discount.value
      : Math.floor((baseCents * discount.value) / 100);
  return Math.min(Math.max(0, raw), baseCents);
}

export function discountLimitForRole(
  role: Role,
  company: {
    sellerMaxDiscountPercent: number;
    managerMaxDiscountPercent: number;
    adminMaxDiscountPercent: number;
  },
): number {
  if (role === "ADMIN") return company.adminMaxDiscountPercent;
  if (role === "GERENTE") return company.managerMaxDiscountPercent;
  return company.sellerMaxDiscountPercent;
}

interface PricedItem {
  productId: string;
  productName: string;
  quantity: number;
  unitPriceCents: number;
  unitCostCents: number;
  discountCents: number;
  totalCents: number;
  newStock: number;
  previousStock: number;
}

export function buildSaleTotals(
  items: Array<{
    quantity: number;
    unitPriceCents: number;
    unitCostCents: number;
    discountCents: number;
    productId: string;
    productName: string;
  }>,
  saleDiscount: { type: "VALOR" | "PERCENT"; value: number } | null | undefined,
) {
  const subtotalCents = items.reduce(
    (acc, item) => acc + lineTotalCents(item.unitPriceCents, item.quantity),
    0,
  );
  const itemDiscountCents = items.reduce((acc, item) => acc + item.discountCents, 0);
  const afterItemsCents = subtotalCents - itemDiscountCents;
  const saleDiscountCents = discountFor(afterItemsCents, saleDiscount);
  const totalCents = afterItemsCents - saleDiscountCents;
  const costTotalCents = items.reduce(
    (acc, item) => acc + lineTotalCents(item.unitCostCents, item.quantity),
    0,
  );
  return {
    subtotalCents,
    itemDiscountCents,
    saleDiscountCents,
    discountCents: itemDiscountCents + saleDiscountCents,
    totalCents,
    costTotalCents,
    profitCents: totalCents - costTotalCents,
  };
}

export async function createSale(
  tx: Prisma.TransactionClient,
  input: {
    companyId: string;
    userId: string;
    role: Role;
    payload: CreateSaleInput;
    ip?: string | null;
  },
) {
  const { companyId, userId, role, payload, ip } = input;

  const productIds = payload.items.map((item) => item.productId);
  if (new Set(productIds).size !== productIds.length) {
    throw badRequest(
      "HÃ¡ produtos repetidos no carrinho. Agrupe as quantidades em um Ãºnico item.",
      "PRODUTO_DUPLICADO",
    );
  }

  const cashSession = await tx.cashSession.findFirst({
    where: { companyId, userId, status: "ABERTO" },
  });
  if (!cashSession) {
    throw conflict(
      "OperaÃ§Ã£o bloqueada: abra o seu caixa antes de vender.",
      "CAIXA_NAO_ABERTO",
    );
  }

  // Serializa operaÃ§Ãµes concorrentes no caixa (fechamento, vendas e sangrias).
  await tx.$queryRaw`SELECT id FROM "CashSession" WHERE id = ${cashSession.id} FOR UPDATE`;
  const lockedSession = await tx.cashSession.findUnique({ where: { id: cashSession.id } });
  if (!lockedSession || lockedSession.status !== "ABERTO") {
    throw conflict("Este caixa foi fechado. Abra um novo caixa para vender.", "CAIXA_FECHADO");
  }

  const products = await tx.product.findMany({
    where: { companyId, id: { in: productIds } },
  });
  const productMap = new Map(products.map((product) => [product.id, product]));

  const pricedItems: PricedItem[] = [];
  for (const item of payload.items) {
    const product = productMap.get(item.productId);
    if (!product) throw notFound("Produto nÃ£o encontrado.", "PRODUTO_NAO_ENCONTRADO");
    if (!product.active) {
      throw badRequest(`O produto "${product.name}" estÃ¡ inativo.`, "PRODUTO_INATIVO");
    }
    const lineTotal = lineTotalCents(product.priceCents, item.quantity);
    const discountCents = discountFor(lineTotal, item.discount);
    pricedItems.push({
      productId: product.id,
      productName: product.name,
      quantity: item.quantity,
      unitPriceCents: product.priceCents,
      unitCostCents: product.costCents,
      discountCents,
      totalCents: lineTotal - discountCents,
      newStock: 0,
      previousStock: 0,
    });
  }

  const totals = buildSaleTotals(pricedItems, payload.discount);

  // A empresa Ã© travada pelo incremento do sequencial de vendas.
  const company = await tx.company.update({
    where: { id: companyId },
    data: { saleSequence: { increment: 1 } },
  });

  if (totals.totalCents <= 0) {
    throw badRequest("O total da venda deve ser maior que zero.", "TOTAL_INVALIDO");
  }

  const limitPercent = discountLimitForRole(role, company);
  if (
    totals.subtotalCents > 0 &&
    totals.discountCents * 100 > totals.subtotalCents * limitPercent
  ) {
    throw new ApiError(
      403,
      "LIMITE_DESCONTO",
      `Desconto de ${(totals.discountCents / totals.subtotalCents * 100).toFixed(1)}% acima do limite do seu perfil (${limitPercent}%).`,
    );
  }

  const paymentsByMethod = new Map<
    PaymentMethod,
    {
      amountCents: number;
      receivedCents: number;
      installments?: number | null;
      identification?: string | null;
    }
  >();

  for (const payment of payload.payments) {
    const current = paymentsByMethod.get(payment.method) ?? {
      amountCents: 0,
      receivedCents: 0,
      installments: null,
      identification: null,
    };
    current.amountCents += payment.amountCents;
    if (payment.method === "DINHEIRO") {
      current.receivedCents += payment.receivedCents ?? payment.amountCents;
    }
    if (payment.installments) current.installments = payment.installments;
    if (payment.identification) current.identification = payment.identification;
    paymentsByMethod.set(payment.method, current);
  }

  const requestedPaidCents = [...paymentsByMethod.values()].reduce(
    (acc, payment) => acc + payment.amountCents,
    0,
  );
  if (requestedPaidCents < totals.totalCents) {
    throw badRequest(
      `Faltam ${formatCents(totals.totalCents - requestedPaidCents)} para completar o pagamento.`,
      "PAGAMENTO_INSUFICIENTE",
    );
  }

  // Excesso de pagamento sÃ³ pode vir do dinheiro e vira troco.
  const excessCents = requestedPaidCents - totals.totalCents;
  const cashEntry = paymentsByMethod.get("DINHEIRO");
  if (excessCents > 0) {
    if (!cashEntry || excessCents > cashEntry.amountCents) {
      throw badRequest(
        "O valor pago passou do total. O excesso sÃ³ pode ser em dinheiro (troco).",
        "PAGAMENTO_EXCEDENTE",
      );
    }
    cashEntry.amountCents -= excessCents;
  }

  const appliedPaidCents = [...paymentsByMethod.values()].reduce(
    (acc, payment) => acc + payment.amountCents,
    0,
  );
  if (appliedPaidCents !== totals.totalCents) {
    throw badRequest(
      `Pagamento aplicado (${formatCents(appliedPaidCents)}) diferente do total (${formatCents(totals.totalCents)}).`,
      "PAGAMENTO_DIVERGENTE",
    );
  }

  if (cashEntry && cashEntry.receivedCents < cashEntry.amountCents) {
    throw badRequest(
      "O valor recebido em dinheiro Ã© menor que a parte aplicada em dinheiro.",
      "TROCO_INVALIDO",
    );
  }
  const changeCents = cashEntry
    ? Math.max(0, cashEntry.receivedCents - cashEntry.amountCents)
    : 0;
  if (!cashEntry && changeCents !== 0) {
    throw badRequest("Troco sÃ³ pode existir para pagamento em dinheiro.", "TROCO_INVALIDO");
  }

  const prazoEntry = paymentsByMethod.get("VENDA_A_PRAZO");
  let customerId: string | null = null;
  let customerName: string | null = null;

  if (prazoEntry && prazoEntry.amountCents > 0) {
    if (!payload.customerId) {
      throw badRequest("Venda a prazo exige um cliente cadastrado.", "CLIENTE_OBRIGATORIO");
    }
    if (!payload.receivableDueDate) {
      throw badRequest("Venda a prazo exige data de vencimento.", "VENCIMENTO_OBRIGATORIO");
    }
    if (payload.receivableDueDate.getTime() < startOfTodaySaoPaulo().getTime()) {
      throw badRequest("O vencimento do fiado nÃ£o pode estar no passado.", "VENCIMENTO_INVALIDO");
    }

    const customer = await tx.customer.findFirst({
      where: { id: payload.customerId, companyId },
    });
    if (!customer || !customer.active) {
      throw notFound("Cliente nÃ£o encontrado ou inativo.", "CLIENTE_NAO_ENCONTRADO");
    }

    // Serializa vendas a prazo do mesmo cliente para o limite nÃ£o ser furado em corrida.
    await tx.$queryRaw`SELECT id FROM "Customer" WHERE id = ${customer.id} AND "companyId" = ${companyId} FOR UPDATE`;

    if (customer.creditLimitCents !== null) {
      const open = await tx.accountReceivable.aggregate({
        where: {
          companyId,
          customerId: customer.id,
          status: { in: ["EM_ABERTO", "PARCIAL", "ATRASADA"] },
        },
        _sum: { amountCents: true, paidCents: true },
      });
      const usedCents = Math.max(
        0,
        (open._sum.amountCents ?? 0) - (open._sum.paidCents ?? 0),
      );
      const available = customer.creditLimitCents - usedCents;
      if (prazoEntry.amountCents > available) {
        throw new ApiError(
          409,
          "CREDITO_EXCEDIDO",
          `Limite de crÃ©dito excedido. DisponÃ­vel: ${formatCents(Math.max(0, available))}.`,
          {
            creditLimitCents: customer.creditLimitCents,
            usedCents,
            availableCents: Math.max(0, available),
            requestedCents: prazoEntry.amountCents,
          },
        );
      }
    }
    customerId = customer.id;
    customerName = customer.name;
  } else if (payload.customerId) {
    const customer = await tx.customer.findFirst({
      where: { id: payload.customerId, companyId },
    });
    if (!customer) throw notFound("Cliente nÃ£o encontrado.", "CLIENTE_NAO_ENCONTRADO");
    customerId = customer.id;
    customerName = customer.name;
  }

  const appliedPayments = [...paymentsByMethod.entries()].filter(
    ([, data]) => data.amountCents > 0,
  );

  const sale = await tx.sale.create({
    data: {
      companyId,
      number: company.saleSequence,
      cashSessionId: lockedSession.id,
      userId,
      customerId,
      subtotalCents: totals.subtotalCents,
      discountCents: totals.discountCents,
      totalCents: totals.totalCents,
      costTotalCents: totals.costTotalCents,
      profitCents: totals.profitCents,
      changeCents,
      clientRequestId: payload.clientRequestId ?? null,
      items: {
        create: pricedItems.map((item) => ({
          productId: item.productId,
          productName: item.productName,
          quantity: item.quantity,
          unitPriceCents: item.unitPriceCents,
          unitCostCents: item.unitCostCents,
          discountCents: item.discountCents,
          totalCents: item.totalCents,
        })),
      },
      payments: {
        create: appliedPayments.map(([method, data]) => ({
          method,
          amountCents: data.amountCents,
          receivedCents: method === "DINHEIRO" ? data.receivedCents : null,
          changeCents: method === "DINHEIRO" ? changeCents : 0,
          installments:
            method === "CREDITO" || method === "VENDA_A_PRAZO"
              ? data.installments ?? 1
              : null,
          identification: data.identification ?? null,
        })),
      },
    },
  });

  if (prazoEntry && prazoEntry.amountCents > 0 && customerId && payload.receivableDueDate) {
    await tx.accountReceivable.create({
      data: {
        companyId,
        customerId,
        saleId: sale.id,
        amountCents: prazoEntry.amountCents,
        dueDate: payload.receivableDueDate,
        installments: prazoEntry.installments ?? 1,
        status: "EM_ABERTO",
      },
    });
  }

  // Baixa de estoque condicional: no modo bloqueante o UPDATE sÃ³ afeta linha com saldo.
  for (const item of pricedItems) {
    if (!company.allowNegativeStock) {
      const result = await tx.product.updateMany({
        where: {
          id: item.productId,
          companyId,
          stock: { gte: item.quantity },
        },
        data: { stock: { decrement: item.quantity } },
      });
      if (result.count === 0) {
        const product = productMap.get(item.productId)!;
        throw new ApiError(
          409,
          "ESTOQUE_INSUFICIENTE",
          `Estoque insuficiente para "${product.name}". DisponÃ­vel: ${toQuantity(product.stock)}.`,
          { productId: product.id, available: toQuantity(product.stock), requested: item.quantity },
        );
      }
    } else {
      await tx.product.updateMany({
        where: { id: item.productId, companyId },
        data: { stock: { decrement: item.quantity } },
      });
    }

    const updated = await tx.product.findUnique({
      where: { id: item.productId },
      select: { stock: true },
    });
    item.newStock = roundQuantity(toQuantity(updated?.stock ?? 0));
    item.previousStock = roundQuantity(item.newStock + item.quantity);
    if (updated && Math.abs(toQuantity(updated.stock) - item.newStock) > 1e-9) {
      await tx.product.update({
        where: { id: item.productId },
        data: { stock: item.newStock },
      });
    }

    await tx.stockMovement.create({
      data: {
        companyId,
        productId: item.productId,
        userId,
        type: "VENDA",
        quantity: item.quantity,
        previousStock: item.previousStock,
        newStock: item.newStock,
        unitCostCents: item.unitCostCents,
        totalCostCents: Math.round(item.unitCostCents * item.quantity),
        reason: `Venda ${saleNumber(sale)}`,
        saleId: sale.id,
      },
    });
  }

  // O dinheiro que fica na gaveta Ã© o valor aplicado da venda: o cliente
  // entrega `receivedCents` e recebe o troco de volta. O troco nÃ£o altera o lÃ­quido.
  const netCashCents = cashEntry ? cashEntry.amountCents : 0;
  if (netCashCents > 0) {
    await tx.cashMovement.create({
      data: {
        companyId,
        cashSessionId: lockedSession.id,
        userId,
        type: "VENDA",
        amountCents: netCashCents,
        reason: `Venda ${saleNumber(sale)}`,
        saleId: sale.id,
      },
    });
  }

  await tx.auditLog.create({
    data: {
      companyId,
      userId,
      action: "VENDA_CONCLUIDA",
      entity: "SALE",
      entityId: sale.id,
      metadata: {
        number: sale.number,
        totalCents: sale.totalCents,
        discountCents: sale.discountCents,
        costTotalCents: sale.costTotalCents,
        profitCents: sale.profitCents,
        changeCents,
        itemCount: pricedItems.length,
        customerId,
        customerName,
        receivableCents: prazoEntry?.amountCents ?? 0,
        payments: [...paymentsByMethod.entries()].map(([method, data]) => ({
          method,
          amountCents: data.amountCents,
          installments: data.installments ?? null,
          identification: data.identification ?? null,
        })),
      },
      ip: ip ?? null,
    },
  });

  return sale;
}

export async function cancelSale(
  tx: Prisma.TransactionClient,
  input: {
    companyId: string;
    userId: string;
    role: Role;
    saleId: string;
    payload: CancelSaleInput;
    ip?: string | null;
  },
) {
  const { companyId, userId, payload, ip } = input;
  if (input.role !== "ADMIN" && input.role !== "GERENTE") {
    throw forbidden("Apenas administradores e gerentes podem cancelar vendas.");
  }

  await tx.$queryRaw`SELECT id FROM "Sale" WHERE id = ${input.saleId} AND "companyId" = ${companyId} FOR UPDATE`;
  const sale = await tx.sale.findFirst({
    where: { id: input.saleId, companyId },
    include: { items: true, payments: true, receivable: true },
  });
  if (!sale) throw notFound("Venda nÃ£o encontrada.");
  if (sale.status === "CANCELADA") {
    throw conflict("Esta venda jÃ¡ foi cancelada.", "VENDA_JA_CANCELADA");
  }

  if (sale.receivable) {
    if (sale.receivable.status === "PAGA") {
      throw conflict(
        "O fiado desta venda jÃ¡ foi recebido. NÃ£o Ã© possÃ­vel cancelar sem estornar o recebimento.",
        "FIADO_JA_RECEBIDO",
      );
    }
    // O fiado Ã© estornado (CANCELADA), nunca apagado: o histÃ³rico do
    // cliente precisa continuar mostrando a venda a prazo cancelada.
    await tx.accountReceivable.update({
      where: { id: sale.receivable.id },
      data: { status: "CANCELADA", canceledAt: new Date() },
    });
  }

  for (const item of sale.items) {
    const quantity = toQuantity(item.quantity);
    const updated = await tx.product.update({
      where: { id: item.productId },
      data: { stock: { increment: quantity } },
      select: { stock: true },
    });
    const newStock = roundQuantity(toQuantity(updated.stock));
    const previousStock = roundQuantity(newStock - quantity);
    if (Math.abs(newStock - toQuantity(updated.stock)) > 1e-9) {
      await tx.product.update({
        where: { id: item.productId },
        data: { stock: newStock },
      });
    }
    await tx.stockMovement.create({
      data: {
        companyId,
        productId: item.productId,
        userId,
        type: "ESTORNO_VENDA",
        quantity,
        previousStock,
        newStock,
        unitCostCents: item.unitCostCents,
        totalCostCents: Math.round(item.unitCostCents * quantity),
        reason: `Cancelamento da venda ${saleNumber(sale)}: ${payload.reason}`,
        saleId: sale.id,
      },
    });
  }

  const cashMovements = await tx.cashMovement.findMany({
    where: { companyId, saleId: sale.id, type: "VENDA" },
  });
  const cashToRefund = cashMovements.reduce((acc, movement) => acc + movement.amountCents, 0);

  if (cashToRefund > 0) {
    const originalSession = await tx.cashSession.findUnique({
      where: { id: sale.cashSessionId },
    });
    if (!originalSession) throw notFound("SessÃ£o de caixa da venda nÃ£o encontrada.");

    let refundSessionId: string | null = null;

    if (originalSession.status === "ABERTO") {
      await tx.$queryRaw`SELECT id FROM "CashSession" WHERE id = ${originalSession.id} FOR UPDATE`;
      const freshOriginal = await tx.cashSession.findUnique({ where: { id: originalSession.id } });
      if (freshOriginal?.status === "ABERTO") {
        refundSessionId = originalSession.id;
      }
    }

    if (!refundSessionId) {
      // A sessÃ£o original estÃ¡ fechada (somente leitura). O estorno em dinheiro
      // precisa sair de um caixa aberto do operador que estÃ¡ cancelando.
      const operatorSession = await tx.cashSession.findFirst({
        where: { companyId, userId, status: "ABERTO" },
      });
      if (!operatorSession) {
        throw conflict(
          "A sessÃ£o original jÃ¡ foi fechada. Abra um caixa para registrar o estorno em dinheiro.",
          "CAIXA_NECESSARIO_PARA_ESTORNO",
        );
      }
      await tx.$queryRaw`SELECT id FROM "CashSession" WHERE id = ${operatorSession.id} FOR UPDATE`;
      const freshOperator = await tx.cashSession.findUnique({ where: { id: operatorSession.id } });
      if (freshOperator?.status !== "ABERTO") {
        throw conflict(
          "O caixa do operador foi fechado. Abra um caixa para registrar o estorno em dinheiro.",
          "CAIXA_NECESSARIO_PARA_ESTORNO",
        );
      }
      refundSessionId = operatorSession.id;
    }

    await tx.cashMovement.create({
      data: {
        companyId,
        cashSessionId: refundSessionId,
        userId,
        type: "ESTORNO_VENDA",
        amountCents: -cashToRefund,
        reason: `Cancelamento da venda ${saleNumber(sale)}: ${payload.reason}`,
        saleId: sale.id,
      },
    });
  }

  const canceled = await tx.sale.update({
    where: { id: sale.id },
    data: {
      status: "CANCELADA",
      canceledAt: new Date(),
      canceledByUserId: userId,
      cancelReason: payload.reason,
    },
  });

  await tx.auditLog.create({
    data: {
      companyId,
      userId,
      action: "VENDA_CANCELADA",
      entity: "SALE",
      entityId: sale.id,
      metadata: {
        number: sale.number,
        totalCents: sale.totalCents,
        reason: payload.reason,
        cashRefundCents: cashToRefund,
        receivableCancelled: Boolean(sale.receivable),
        receivableStatus: sale.receivable ? "CANCELADA" : null,
      },
      ip: ip ?? null,
    },
  });

  return canceled;
}

/**
 * Descarte de uma venda ainda em andamento (carrinho cancelado pelo operador).
 * NÃ£o cria registro de venda: apenas guarda a auditoria do descarte.
 */
export async function discardSale(
  tx: Prisma.TransactionClient,
  input: {
    companyId: string;
    userId: string;
    reason: string;
    itemCount: number;
    totalCents: number;
    ip?: string | null;
  },
) {
  await tx.auditLog.create({
    data: {
      companyId: input.companyId,
      userId: input.userId,
      action: "VENDA_DESCARTADA",
      entity: "SALE",
      entityId: null,
      metadata: {
        reason: input.reason,
        itemCount: input.itemCount,
        totalCents: input.totalCents,
      },
      ip: input.ip ?? null,
    },
  });
}

export async function getSaleDetail(
  tx: Prisma.TransactionClient,
  input: { id: string; companyId: string; userId: string; role: Role },
) {
  const sale = await tx.sale.findFirst({
    where: { id: input.id, companyId: input.companyId },
    include: saleDetailInclude,
  });
  if (!sale) throw notFound("Venda nÃ£o encontrada.");
  if (input.role === "VENDEDOR" && sale.userId !== input.userId) {
    throw forbidden("VocÃª sÃ³ pode consultar as suas vendas.");
  }
  return sale;
}

export async function listSales(
  tx: Prisma.TransactionClient,
  input: {
    companyId: string;
    role: Role;
    userId: string;
    filters: {
      from?: string;
      to?: string;
      status: "CONCLUIDA" | "CANCELADA" | "all";
      paymentMethod:
        | "all"
        | "DINHEIRO"
        | "PIX"
        | "DEBITO"
        | "CREDITO"
        | "VENDA_A_PRAZO";
      userId?: string;
      q?: string;
      skip: number;
      take: number;
    };
  },
) {
  const scopedUserId = input.role === "VENDEDOR" ? input.userId : input.filters.userId;
  const numericQuery = input.filters.q?.replace(/[^0-9]/g, "");

  const where: Prisma.SaleWhereInput = {
    companyId: input.companyId,
    ...(scopedUserId ? { userId: scopedUserId } : {}),
    ...(input.filters.status === "all" ? {} : { status: input.filters.status }),
    ...(input.filters.paymentMethod === "all"
      ? {}
      : { payments: { some: { method: input.filters.paymentMethod } } }),
    ...(input.filters.from || input.filters.to
      ? {
          createdAt: {
            ...(input.filters.from ? { gte: startOfDateSaoPaulo(input.filters.from) } : {}),
            ...(input.filters.to ? { lte: endOfDateSaoPaulo(input.filters.to) } : {}),
          },
        }
      : {}),
    ...(numericQuery
      ? {
          OR: [
            { number: Number(numericQuery) },
            { user: { name: { contains: input.filters.q, mode: "insensitive" } } },
          ],
        }
      : {}),
  };

  const [total, sales, closedAggregate, canceledCount] = await Promise.all([
    tx.sale.count({ where }),
    tx.sale.findMany({
      where,
      orderBy: { createdAt: "desc" },
      skip: input.filters.skip,
      take: input.filters.take,
      include: {
        user: { select: { id: true, name: true } },
        customer: { select: { id: true, name: true } },
        canceledBy: { select: { id: true, name: true } },
        payments: true,
        receivable: { select: { id: true, dueDate: true, status: true } },
        _count: { select: { items: true } },
      },
    }),
    tx.sale.aggregate({
      where: { ...where, status: "CONCLUIDA" },
      _count: { _all: true },
      _sum: { totalCents: true, profitCents: true },
    }),
    tx.sale.count({ where: { ...where, status: "CANCELADA" } }),
  ]);

  const salesCount = closedAggregate._count._all;
  const revenueCents = closedAggregate._sum.totalCents ?? 0;

  return {
    total,
    sales,
    totals: {
      salesCount,
      canceledCount,
      revenueCents,
      profitCents: closedAggregate._sum.profitCents ?? 0,
      averageTicketCents: salesCount > 0 ? Math.round(revenueCents / salesCount) : 0,
    },
  };
}

export function formatCents(cents: number): string {
  return new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(
    cents / 100,
  );
}
