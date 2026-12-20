import { mutate } from "swr";

export function refreshCash() {
  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent("cash:changed"));
  }
  return mutate((key) => typeof key === "string" && key.startsWith("/cash-sessions"));
}

export function refreshSales() {
  return mutate((key) => typeof key === "string" && key.startsWith("/sales"));
}

export function refreshProducts() {
  return mutate((key) => typeof key === "string" && key.startsWith("/products"));
}

export function refreshDashboard() {
  return mutate("/dashboard/summary");
}

export function refreshUsers() {
  return mutate((key) => typeof key === "string" && key.startsWith("/users"));
}

export function refreshSuppliers() {
  return mutate((key) => typeof key === "string" && key.startsWith("/suppliers"));
}

export function refreshPurchases() {
  return mutate((key) => typeof key === "string" && key.startsWith("/purchases"));
}

export function refreshStockMovements() {
  return mutate((key) => typeof key === "string" && key.startsWith("/stock/movements"));
}

export function refreshReceivables() {
  return mutate((key) => typeof key === "string" && key.startsWith("/receivables"));
}

export function refreshCustomers() {
  return mutate((key) => typeof key === "string" && key.startsWith("/customers"));
}
