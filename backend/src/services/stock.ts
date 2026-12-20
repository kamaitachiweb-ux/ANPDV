import type { Prisma } from "../generated/prisma/client.js";

/** Aceita number ou o Decimal do Prisma e devolve number. */
export type QuantityLike = number | { toNumber(): number };

export function toQuantity(value: QuantityLike | null | undefined): number {
  if (value === null || value === undefined) return 0;
  return typeof value === "number" ? value : value.toNumber();
}

/**
 * Custo médio ponderado em centavos.
 * Quando o saldo anterior é zero/negativo, o custo passa a ser o custo da entrada.
 */
export function weightedAverageCostCents(input: {
  currentStock: number;
  currentCostCents: number;
  incomingQuantity: number;
  incomingUnitCostCents: number;
}): number {
  const { currentStock, currentCostCents, incomingQuantity, incomingUnitCostCents } = input;
  if (incomingQuantity <= 0) return Math.max(0, currentCostCents);
  if (currentStock <= 0) return Math.max(0, incomingUnitCostCents);

  const totalValue =
    currentStock * Math.max(0, currentCostCents) +
    incomingQuantity * Math.max(0, incomingUnitCostCents);
  const totalQuantity = currentStock + incomingQuantity;
  return totalQuantity > 0 ? Math.round(totalValue / totalQuantity) : 0;
}
/**
 * Bloqueia as linhas de produto em ordem determinística para evitar deadlocks
 * entre confirmações de compra, baixas e ajustes concorrentes.
 */
export async function lockProducts(
  tx: Prisma.TransactionClient,
  companyId: string,
  productIds: string[],
): Promise<void> {
  const uniqueIds = [...new Set(productIds)].sort();
  for (const productId of uniqueIds) {
    await tx.$queryRaw`SELECT id FROM "Product" WHERE id = ${productId} AND "companyId" = ${companyId} FOR UPDATE`;
  }
}

export function movementTotalCostCents(quantity: number, unitCostCents: number): number {
  return Math.round(Math.abs(quantity) * Math.max(0, unitCostCents));
}

/** Quantidades de estoque são decimais com até 3 casas (peso, litros etc.). */
export function roundQuantity(quantity: number): number {
  return Math.round(quantity * 1000) / 1000;
}

export function lineTotalCents(unitPriceCents: number, quantity: number): number {
  return Math.round(unitPriceCents * quantity);
}
