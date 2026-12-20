import type { Prisma } from "../../generated/prisma/client.js";
import { ApiError, badRequest, conflict, notFound } from "../../lib/errors.js";
import { endOfDateSaoPaulo, startOfDateSaoPaulo } from "../../lib/dates.js";
import {
  lockProducts,
  movementTotalCostCents,
  roundQuantity,
  toQuantity,
  weightedAverageCostCents,
} from "../../services/stock.js";
import type { CreatePurchaseInput } from "./purchases.schemas.js";

export const purchaseDetailInclude = {
  supplier: true,
  user: { select: { id: true, name: true, email: true } },
  canceledBy: { select: { id: true, name: true } },
  items: {
    orderBy: { productName: "asc" },
    include: {
      product: { select: { id: true, sku: true, barcode: true, unit: true, stock: true } },
    },
  },
} satisfies Prisma.PurchaseInclude;

export async function purchaseDetail(
  tx: Prisma.TransactionClient,
  id: string,
  companyId: string,
) {
  return tx.purchase.findFirst({
    where: { id, companyId },
    include: purchaseDetailInclude,
  });
}

async function prepareItems(
  tx: Prisma.TransactionClient,
  companyId: string,
  items: CreatePurchaseInput["items"],
) {
  const productIds = items.map((item) => item.productId);
  if (new Set(productIds).size !== productIds.length) {
    throw badRequest(
      "Há produtos repetidos na nota. Agrupe as quantidades em um único item.",
      "PRODUTO_DUPLICADO",
    );
  }

  const products = await tx.product.findMany({
    where: { companyId, id: { in: productIds } },
    select: { id: true, name: true, costCents: true, lastCostCents: true },
  });
  if (products.length !== productIds.length) {
    throw notFound("Um dos produtos da nota não foi encontrado.", "PRODUTO_NAO_ENCONTRADO");
  }
  const map = new Map(products.map((product) => [product.id, product]));

  return items.map((item) => {
    const product = map.get(item.productId)!;
    return {
      productId: product.id,
      productName: product.name,
      quantity: item.quantity,
      unitCostCents: item.unitCostCents,
      totalCents: Math.round(item.quantity * item.unitCostCents),
    };
  });
}

function calculateTotals(
  items: Array<{ totalCents: number }>,
  freightCents: number,
  discountCents: number,
) {
  const subtotalCents = items.reduce((acc, item) => acc + item.totalCents, 0);
  if (discountCents > subtotalCents + freightCents) {
    throw badRequest(
      "O desconto não pode ser maior que os produtos mais o frete.",
      "DESCONTO_INVALIDO",
    );
  }
  const totalCents = subtotalCents + freightCents - discountCents;
  return { subtotalCents, totalCents };
}

async function assertUniqueInvoice(
  tx: Prisma.TransactionClient,
  input: {
    companyId: string;
    supplierId: string;
    number: string;
    serie: string;
    ignoreId?: string;
  },
) {
  const duplicate = await tx.purchase.findFirst({
    where: {
      companyId: input.companyId,
      supplierId: input.supplierId,
      number: input.number,
      serie: input.serie,
      ...(input.ignoreId ? { id: { not: input.ignoreId } } : {}),
    },
  });
  if (duplicate) {
    throw conflict(
      "Já existe uma nota com este fornecedor, número e série.",
      "NOTA_DUPLICADA",
    );
  }
}

export async function createPurchase(
  tx: Prisma.TransactionClient,
  input: { companyId: string; userId: string; payload: CreatePurchaseInput; ip?: string | null },
) {
  const supplier = await tx.supplier.findFirst({
    where: { id: input.payload.supplierId, companyId: input.companyId },
  });
  if (!supplier) throw notFound("Fornecedor não encontrado.", "FORNECEDOR_NAO_ENCONTRADO");

  const items = await prepareItems(tx, input.companyId, input.payload.items);
  const totals = calculateTotals(
    items,
    input.payload.freightCents,
    input.payload.discountCents,
  );

  const number = input.payload.number.trim();
  const serie = input.payload.serie.trim();
  await assertUniqueInvoice(tx, {
    companyId: input.companyId,
    supplierId: supplier.id,
    number,
    serie,
  });

  const purchase = await tx.purchase.create({
    data: {
      companyId: input.companyId,
      supplierId: supplier.id,
      number,
      serie,
      issueDate: input.payload.issueDate,
      entryDate: input.payload.entryDate ?? new Date(),
      dueDate: input.payload.dueDate ?? null,
      freightCents: input.payload.freightCents,
      discountCents: input.payload.discountCents,
      totalCents: totals.totalCents,
      notes: input.payload.notes ?? null,
      status: "RASCUNHO",
      userId: input.userId,
      items: { create: items },
    },
  });

  await tx.auditLog.create({
    data: {
      companyId: input.companyId,
      userId: input.userId,
      action: "NOTA_CRIADA",
      entity: "PURCHASE",
      entityId: purchase.id,
      metadata: {
        number,
        serie,
        supplierId: supplier.id,
        totalCents: totals.totalCents,
        itemCount: items.length,
        status: "RASCUNHO",
      },
      ip: input.ip ?? null,
    },
  });

  return purchase;
}

export async function updatePurchase(
  tx: Prisma.TransactionClient,
  input: {
    companyId: string;
    userId: string;
    purchaseId: string;
    payload: CreatePurchaseInput;
    ip?: string | null;
  },
) {
  await tx.$queryRaw`SELECT id FROM "Purchase" WHERE id = ${input.purchaseId} AND "companyId" = ${input.companyId} FOR UPDATE`;
  const existing = await tx.purchase.findFirst({
    where: { id: input.purchaseId, companyId: input.companyId },
  });
  if (!existing) throw notFound("Nota não encontrada.");
  if (existing.status !== "RASCUNHO") {
    throw conflict("Somente notas em rascunho podem ser editadas.", "NOTA_NAO_EDITAVEL");
  }

  const supplier = await tx.supplier.findFirst({
    where: { id: input.payload.supplierId, companyId: input.companyId },
  });
  if (!supplier) throw notFound("Fornecedor não encontrado.", "FORNECEDOR_NAO_ENCONTRADO");

  const items = await prepareItems(tx, input.companyId, input.payload.items);
  const totals = calculateTotals(
    items,
    input.payload.freightCents,
    input.payload.discountCents,
  );

  const number = input.payload.number.trim();
  const serie = input.payload.serie.trim();
  await assertUniqueInvoice(tx, {
    companyId: input.companyId,
    supplierId: supplier.id,
    number,
    serie,
    ignoreId: existing.id,
  });

  const purchase = await tx.purchase.update({
    where: { id: existing.id },
    data: {
      supplierId: supplier.id,
      number,
      serie,
      issueDate: input.payload.issueDate,
      entryDate: input.payload.entryDate ?? existing.entryDate,
      dueDate: input.payload.dueDate ?? null,
      freightCents: input.payload.freightCents,
      discountCents: input.payload.discountCents,
      totalCents: totals.totalCents,
      notes: input.payload.notes ?? null,
      items: {
        deleteMany: {},
        create: items,
      },
    },
  });

  await tx.auditLog.create({
    data: {
      companyId: input.companyId,
      userId: input.userId,
      action: "NOTA_ATUALIZADA",
      entity: "PURCHASE",
      entityId: purchase.id,
      metadata: { number, serie, totalCents: totals.totalCents, itemCount: items.length },
      ip: input.ip ?? null,
    },
  });

  return purchase;
}

export async function confirmPurchase(
  tx: Prisma.TransactionClient,
  input: { companyId: string; userId: string; purchaseId: string; ip?: string | null },
) {
  await tx.$queryRaw`SELECT id FROM "Purchase" WHERE id = ${input.purchaseId} AND "companyId" = ${input.companyId} FOR UPDATE`;
  const purchase = await tx.purchase.findFirst({
    where: { id: input.purchaseId, companyId: input.companyId },
    include: { items: true, supplier: true },
  });
  if (!purchase) throw notFound("Nota não encontrada.");
  if (purchase.status !== "RASCUNHO") {
    throw conflict("Somente notas em rascunho podem ser confirmadas.", "NOTA_NAO_CONFIRMAVEL");
  }
  if (purchase.items.length === 0) {
    throw badRequest("A nota não possui itens.", "NOTA_SEM_ITENS");
  }

  await lockProducts(
    tx,
    input.companyId,
    purchase.items.map((item) => item.productId),
  );

  let totalCostCents = 0;
  for (const item of purchase.items) {
    const quantity = toQuantity(item.quantity);
    const product = await tx.product.findFirst({
      where: { id: item.productId, companyId: input.companyId },
    });
    if (!product) {
      throw notFound(`Produto "${item.productName}" não encontrado.`);
    }

    const previousStock = toQuantity(product.stock);
    const newStock = roundQuantity(previousStock + quantity);
    const newCost = weightedAverageCostCents({
      currentStock: previousStock,
      currentCostCents: product.costCents,
      incomingQuantity: quantity,
      incomingUnitCostCents: item.unitCostCents,
    });

    await tx.product.update({
      where: { id: product.id },
      data: {
        stock: newStock,
        costCents: newCost,
        lastCostCents: item.unitCostCents,
      },
    });

    const movementCost = movementTotalCostCents(quantity, item.unitCostCents);
    totalCostCents += movementCost;

    await tx.stockMovement.create({
      data: {
        companyId: input.companyId,
        productId: product.id,
        userId: input.userId,
        type: "ENTRADA",
        quantity,
        previousStock,
        newStock,
        unitCostCents: item.unitCostCents,
        totalCostCents: movementCost,
        reason: `Compra nota ${purchase.number}${purchase.serie ? ` série ${purchase.serie}` : ""}`,
        purchaseId: purchase.id,
      },
    });
  }

  await tx.purchase.update({
    where: { id: purchase.id },
    data: { status: "CONFIRMADA", confirmedAt: new Date() },
  });

  await tx.auditLog.create({
    data: {
      companyId: input.companyId,
      userId: input.userId,
      action: "NOTA_CONFIRMADA",
      entity: "PURCHASE",
      entityId: purchase.id,
      metadata: {
        number: purchase.number,
        serie: purchase.serie,
        supplierId: purchase.supplierId,
        totalCents: purchase.totalCents,
        totalCostCents,
        itemCount: purchase.items.length,
      },
      ip: input.ip ?? null,
    },
  });

  return purchase;
}

export async function cancelPurchase(
  tx: Prisma.TransactionClient,
  input: {
    companyId: string;
    userId: string;
    purchaseId: string;
    reason: string;
    ip?: string | null;
  },
) {
  await tx.$queryRaw`SELECT id FROM "Purchase" WHERE id = ${input.purchaseId} AND "companyId" = ${input.companyId} FOR UPDATE`;
  const purchase = await tx.purchase.findFirst({
    where: { id: input.purchaseId, companyId: input.companyId },
    include: { items: true },
  });
  if (!purchase) throw notFound("Nota não encontrada.");
  if (purchase.status === "CANCELADA") {
    throw conflict("Esta nota já foi cancelada.", "NOTA_JA_CANCELADA");
  }
  if (purchase.status !== "CONFIRMADA") {
    throw conflict(
      "Somente notas confirmadas podem ser canceladas. Exclua o rascunho se necessário.",
      "NOTA_NAO_CANCELAVEL",
    );
  }

  await lockProducts(
    tx,
    input.companyId,
    purchase.items.map((item) => item.productId),
  );

  const products = new Map<string, { id: string; name: string; stock: number }>();
  for (const item of purchase.items) {
    const product = await tx.product.findFirst({
      where: { id: item.productId, companyId: input.companyId },
      select: { id: true, name: true, stock: true },
    });
    if (!product) throw notFound(`Produto "${item.productName}" não encontrado.`);
    products.set(product.id, { ...product, stock: toQuantity(product.stock) });
  }

  // Verifica todos antes de alterar qualquer saldo.
  for (const item of purchase.items) {
    const quantity = toQuantity(item.quantity);
    const product = products.get(item.productId)!;
    if (product.stock + 1e-9 < quantity) {
      throw new ApiError(
        409,
        "ESTOQUE_INSUFICIENTE_ESTORNO",
        `Não é possível cancelar: "${product.name}" tem ${product.stock} em estoque e a nota devolveria ${quantity}.`,
        { productId: product.id, available: product.stock, required: quantity },
      );
    }
  }

  for (const item of purchase.items) {
    const quantity = toQuantity(item.quantity);
    const product = products.get(item.productId)!;
    const previousStock = product.stock;
    const newStock = roundQuantity(previousStock - quantity);

    await tx.product.update({
      where: { id: product.id },
      data: { stock: newStock },
    });

    const movementCost = movementTotalCostCents(quantity, item.unitCostCents);
    await tx.stockMovement.create({
      data: {
        companyId: input.companyId,
        productId: product.id,
        userId: input.userId,
        type: "ESTORNO_COMPRA",
        quantity,
        previousStock,
        newStock,
        unitCostCents: item.unitCostCents,
        totalCostCents: movementCost,
        reason: `Cancelamento da nota ${purchase.number}${purchase.serie ? ` série ${purchase.serie}` : ""}: ${input.reason}`,
        purchaseId: purchase.id,
      },
    });
  }

  await tx.purchase.update({
    where: { id: purchase.id },
    data: {
      status: "CANCELADA",
      canceledAt: new Date(),
      canceledByUserId: input.userId,
      cancelReason: input.reason,
      paymentStatus: "CANCELADO",
    },
  });

  await tx.auditLog.create({
    data: {
      companyId: input.companyId,
      userId: input.userId,
      action: "NOTA_CANCELADA",
      entity: "PURCHASE",
      entityId: purchase.id,
      metadata: {
        number: purchase.number,
        serie: purchase.serie,
        reason: input.reason,
        totalCents: purchase.totalCents,
      },
      ip: input.ip ?? null,
    },
  });

  return purchase;
}

export async function deleteDraftPurchase(
  tx: Prisma.TransactionClient,
  input: { companyId: string; userId: string; purchaseId: string; ip?: string | null },
) {
  await tx.$queryRaw`SELECT id FROM "Purchase" WHERE id = ${input.purchaseId} AND "companyId" = ${input.companyId} FOR UPDATE`;
  const purchase = await tx.purchase.findFirst({
    where: { id: input.purchaseId, companyId: input.companyId },
  });
  if (!purchase) throw notFound("Nota não encontrada.");
  if (purchase.status !== "RASCUNHO") {
    throw conflict("Somente rascunhos podem ser excluídos.", "NOTA_NAO_EXCLUIVEL");
  }

  await tx.purchase.delete({ where: { id: purchase.id } });
  await tx.auditLog.create({
    data: {
      companyId: input.companyId,
      userId: input.userId,
      action: "NOTA_RASCUNHO_EXCLUIDA",
      entity: "PURCHASE",
      entityId: purchase.id,
      metadata: { number: purchase.number, serie: purchase.serie, totalCents: purchase.totalCents },
      ip: input.ip ?? null,
    },
  });
}

export async function setPurchasePaid(
  tx: Prisma.TransactionClient,
  input: { companyId: string; userId: string; purchaseId: string; paid: boolean; ip?: string | null },
) {
  await tx.$queryRaw`SELECT id FROM "Purchase" WHERE id = ${input.purchaseId} AND "companyId" = ${input.companyId} FOR UPDATE`;
  const purchase = await tx.purchase.findFirst({
    where: { id: input.purchaseId, companyId: input.companyId },
  });
  if (!purchase) throw notFound("Nota não encontrada.");
  if (purchase.status === "CANCELADA") {
    throw conflict("Nota cancelada não pode ser marcada como paga.", "NOTA_CANCELADA");
  }
  if (purchase.status !== "CONFIRMADA") {
    throw conflict("Confirme a nota antes de alterar o pagamento.", "NOTA_NAO_CONFIRMADA");
  }

  const updated = await tx.purchase.update({
    where: { id: purchase.id },
    data: {
      paymentStatus: input.paid ? "PAGO" : "PENDENTE",
      paidAt: input.paid ? new Date() : null,
    },
  });

  await tx.auditLog.create({
    data: {
      companyId: input.companyId,
      userId: input.userId,
      action: input.paid ? "NOTA_PAGA" : "NOTA_PAGAMENTO_REABERTO",
      entity: "PURCHASE",
      entityId: purchase.id,
      metadata: { number: purchase.number, totalCents: purchase.totalCents },
      ip: input.ip ?? null,
    },
  });

  return updated;
}

export async function listPurchases(
  tx: Prisma.TransactionClient,
  input: {
    companyId: string;
    filters: {
      q?: string;
      supplierId?: string;
      status: "RASCUNHO" | "CONFIRMADA" | "CANCELADA" | "all";
      paymentStatus: "PENDENTE" | "PAGO" | "CANCELADO" | "all";
      from?: string;
      to?: string;
      skip: number;
      take: number;
    };
  },
) {
  const where: Prisma.PurchaseWhereInput = {
    companyId: input.companyId,
    ...(input.filters.status === "all" ? {} : { status: input.filters.status }),
    ...(input.filters.paymentStatus === "all"
      ? {}
      : { paymentStatus: input.filters.paymentStatus }),
    ...(input.filters.supplierId ? { supplierId: input.filters.supplierId } : {}),
    ...(input.filters.from || input.filters.to
      ? {
          entryDate: {
            ...(input.filters.from ? { gte: startOfDateSaoPaulo(input.filters.from) } : {}),
            ...(input.filters.to ? { lte: endOfDateSaoPaulo(input.filters.to) } : {}),
          },
        }
      : {}),
    ...(input.filters.q
      ? {
          OR: [
            { number: { contains: input.filters.q, mode: "insensitive" } },
            { serie: { contains: input.filters.q, mode: "insensitive" } },
            { supplier: { name: { contains: input.filters.q, mode: "insensitive" } } },
          ],
        }
      : {}),
  };

  const [total, purchases] = await Promise.all([
    tx.purchase.count({ where }),
    tx.purchase.findMany({
      where,
      orderBy: [{ entryDate: "desc" }, { createdAt: "desc" }],
      skip: input.filters.skip,
      take: input.filters.take,
      include: {
        supplier: { select: { id: true, name: true, document: true } },
        user: { select: { id: true, name: true } },
        _count: { select: { items: true } },
      },
    }),
  ]);

  return { total, purchases };
}
