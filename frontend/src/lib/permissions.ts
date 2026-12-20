import type { Role } from "./types";

export function isSalesRole(role: Role | undefined): boolean {
  return role === "ADMIN" || role === "GERENTE" || role === "VENDEDOR";
}

export function isStockRole(role: Role | undefined): boolean {
  return role === "ADMIN" || role === "GERENTE" || role === "ESTOQUE";
}

export function canCancelPurchase(role: Role | undefined): boolean {
  return role === "ADMIN" || role === "GERENTE";
}

export function canManagePayments(role: Role | undefined): boolean {
  return role === "ADMIN" || role === "GERENTE";
}

export function canManageTeam(role: Role | undefined): boolean {
  return role === "ADMIN";
}
