import type { Role } from "./types";
import type { Company } from "./types";
import { parseMoneyToCents } from "./format";

export type DiscountType = "VALOR" | "PERCENT";

export interface Discount {
  type: DiscountType;
  value: number;
}

export interface CartItem {
  productId: string;
  name: string;
  sku: string;
  barcode: string | null;
  unitPriceCents: number;
  costCents: number;
  stock: number;
  quantity: number;
  discount: Discount;
}

export function discountCentsFor(
  unitPriceCents: number,
  quantity: number,
  discount: Discount | null | undefined,
): number {
  if (!discount || discount.value <= 0) return 0;
  const lineTotal = lineTotalCents(unitPriceCents, quantity);
  const raw =
    discount.type === "VALOR" ? discount.value : Math.floor((lineTotal * discount.value) / 100);
  return Math.min(Math.max(0, raw), lineTotal);
}

export function lineTotalCents(unitPriceCents: number, quantity: number): number {
  return Math.round(unitPriceCents * quantity);
}

export function roundQuantity(quantity: number): number {
  return Math.round(quantity * 1000) / 1000;
}

export function parseQuantityInput(value: string): number | null {
  const normalized = value.trim().replace(",", ".");
  if (!normalized) return null;
  if (!/^\d+(\.\d{1,3})?$/.test(normalized)) return null;
  const parsed = Number(normalized);
  if (!Number.isFinite(parsed) || parsed <= 0) return null;
  return roundQuantity(parsed);
}

export interface CartTotals {
  subtotalCents: number;
  itemDiscountCents: number;
  saleDiscountCents: number;
  discountCents: number;
  totalCents: number;
  itemCount: number;
  costTotalCents: number;
  profitCents: number;
}

export function calcCartTotals(items: CartItem[], saleDiscount: Discount): CartTotals {
  const subtotalCents = items.reduce(
    (acc, item) => acc + lineTotalCents(item.unitPriceCents, item.quantity),
    0,
  );
  const itemDiscountCents = items.reduce(
    (acc, item) => acc + discountCentsFor(item.unitPriceCents, item.quantity, item.discount),
    0,
  );
  const afterItems = subtotalCents - itemDiscountCents;
  const saleDiscountCents = discountCentsFor(1, afterItems, saleDiscount);
  const totalCents = Math.max(0, afterItems - saleDiscountCents);
  const costTotalCents = items.reduce(
    (acc, item) => acc + lineTotalCents(item.costCents, item.quantity),
    0,
  );
  return {
    subtotalCents,
    itemDiscountCents,
    saleDiscountCents,
    discountCents: itemDiscountCents + saleDiscountCents,
    totalCents,
    itemCount: items.reduce((acc, item) => acc + item.quantity, 0),
    costTotalCents,
    profitCents: totalCents - costTotalCents,
  };
}

export function discountLimitForRole(company: Company, role: Role): number {
  if (role === "ADMIN") return company.adminMaxDiscountPercent;
  if (role === "GERENTE") return company.managerMaxDiscountPercent;
  return company.sellerMaxDiscountPercent;
}

export function discountPercentOf(discountCents: number, subtotalCents: number): number {
  if (subtotalCents <= 0) return 0;
  return (discountCents / subtotalCents) * 100;
}

export function parseDiscountValue(type: DiscountType, input: string): number {
  if (type === "VALOR") return parseMoneyToCents(input);
  const parsed = Number(input.replace(/[^\d]/g, ""));
  return Number.isFinite(parsed) ? Math.min(100, Math.max(0, parsed)) : 0;
}

/** Venda em andamento guardada no navegador, por empresa e operador. */
export interface PendingSale {
  cart: CartItem[];
  discount: Discount;
  savedAt: string;
}

export function pendingSaleKey(companyId: string, userId: string): string {
  return `anpdv_pending_sale:${companyId}:${userId}`;
}

export function loadPendingSale(key: string): PendingSale | null {
  if (typeof window === "undefined" || !key) return null;
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as PendingSale;
    if (!parsed || !Array.isArray(parsed.cart)) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function savePendingSale(key: string, pending: PendingSale): void {
  if (typeof window === "undefined" || !key) return;
  try {
    window.localStorage.setItem(key, JSON.stringify(pending));
  } catch {
    // Navegador sem espaço ou modo restrito: a venda segue em memória.
  }
}

export function clearPendingSale(key: string): void {
  if (typeof window === "undefined" || !key) return;
  window.localStorage.removeItem(key);
}
