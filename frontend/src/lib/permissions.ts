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

/** Contas a Pagar e Relatórios ficam restritos à gerência. */
export function canManageFinance(role: Role | undefined): boolean {
  return role === "ADMIN" || role === "GERENTE";
}

export function canSeeReports(role: Role | undefined): boolean {
  return role === "ADMIN" || role === "GERENTE";
}

/** Notas Fiscais: operator e gerência; o cancelamento fica com a gerência. */
export function canSeeFiscal(role: Role | undefined): boolean {
  return role === "ADMIN" || role === "GERENTE" || role === "VENDEDOR";
}
