"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import useSWR from "swr";
import {
  ChevronRight,
  CircleDollarSign,
  ClipboardList,
  HandCoins,
  LayoutDashboard,
  LogOut,
  Menu,
  PackageSearch,
  Receipt,
  ScanBarcode,
  Settings,
  ShoppingCart,
  Store,
  Truck,
  Users,
  Wallet,
  X,
} from "lucide-react";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth-context";
import { formatBRL, getInitials, roleLabel } from "@/lib/format";
import { isSalesRole, isStockRole } from "@/lib/permissions";
import { cn } from "@/lib/utils";
import type { CashSummary } from "@/lib/types";

const navGroups = [
  {
    label: "Operação",
    items: [
      { href: "/", label: "Painel", icon: LayoutDashboard, roles: ["ADMIN", "GERENTE", "VENDEDOR", "ESTOQUE"] },
      { href: "/pdv", label: "PDV / Vender", icon: ShoppingCart, roles: ["ADMIN", "GERENTE", "VENDEDOR"] },
      { href: "/caixa", label: "Caixa", icon: Wallet, roles: ["ADMIN", "GERENTE", "VENDEDOR"] },
      { href: "/vendas", label: "Vendas", icon: Receipt, roles: ["ADMIN", "GERENTE", "VENDEDOR"] },
      { href: "/fiados", label: "Fiados", icon: HandCoins, roles: ["ADMIN", "GERENTE", "VENDEDOR"] },
    ],
  },
  {
    label: "Estoque e compras",
    items: [
      { href: "/produtos", label: "Produtos", icon: Store, roles: ["ADMIN", "GERENTE", "VENDEDOR", "ESTOQUE"] },
      { href: "/fornecedores", label: "Fornecedores", icon: Truck, roles: ["ADMIN", "GERENTE", "VENDEDOR", "ESTOQUE"] },
      { href: "/compras", label: "Notas de compra", icon: ClipboardList, roles: ["ADMIN", "GERENTE", "VENDEDOR", "ESTOQUE"] },
      { href: "/movimentacoes", label: "Movimentações", icon: PackageSearch, roles: ["ADMIN", "GERENTE", "VENDEDOR", "ESTOQUE"] },
    ],
  },
  {
    label: "Gestão",
    items: [
      { href: "/usuarios", label: "Equipe", icon: Users, roles: ["ADMIN"] },
      { href: "/configuracoes", label: "Configurações", icon: Settings, roles: ["ADMIN"] },
    ],
  },
];

const salesMobileNav = [
  { href: "/", label: "Painel", icon: LayoutDashboard },
  { href: "/pdv", label: "PDV", icon: ScanBarcode },
  { href: "/caixa", label: "Caixa", icon: Wallet },
  { href: "/vendas", label: "Vendas", icon: Receipt },
];

const stockMobileNav = [
  { href: "/", label: "Painel", icon: LayoutDashboard },
  { href: "/compras", label: "Notas", icon: ClipboardList },
  { href: "/movimentacoes", label: "Estoque", icon: PackageSearch },
  { href: "/produtos", label: "Produtos", icon: Store },
];

function isActive(pathname: string, href: string) {
  if (href === "/") return pathname === "/";
  return pathname === href || pathname.startsWith(`${href}/`);
}

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const { user, company, logout } = useAuth();
  const [mobileOpen, setMobileOpen] = useState(false);
  const salesEnabled = isSalesRole(user?.role);
  const stockEnabled = isStockRole(user?.role);
  const mobileNav = salesEnabled ? salesMobileNav : stockMobileNav;

  const { data: cash, mutate: mutateCash } = useSWR<CashSummary | null>(
    user && salesEnabled ? "/cash-sessions/current" : null,
    (path: string) => api.get<CashSummary | null>(path),
    { refreshInterval: 60_000, revalidateOnFocus: true },
  );

  useEffect(() => {
    const onCashChanged = () => void mutateCash();
    window.addEventListener("cash:changed", onCashChanged);
    return () => window.removeEventListener("cash:changed", onCashChanged);
  }, [mutateCash]);

  const cashPending = cash === undefined;

  if (!user || !company) return null;

  // O PDV usa a tela inteira, sem sidebar, para reduzir distrações no balcão.
  if (pathname === "/pdv") {
    return <div className="min-h-dvh bg-background">{children}</div>;
  }

  const visibleGroups = navGroups
    .map((group) => ({
      ...group,
      items: group.items.filter((item) => item.roles.includes(user.role)),
    }))
    .filter((group) => group.items.length > 0);

  const sidebar = (
    <div className="flex h-full flex-col bg-sidebar text-sidebar-foreground">
      <div className="flex h-20 items-center gap-3 px-5">
        <div className="flex size-10 items-center justify-center rounded-xl bg-emerald-500 text-white shadow-lg shadow-emerald-500/25">
          <ScanBarcode className="size-5" />
        </div>
        <div className="min-w-0">
          <p className="text-base font-bold tracking-tight text-white">VendaPro</p>
          <p className="truncate text-[11px] text-slate-400">{company.name}</p>
        </div>
        <button
          type="button"
          onClick={() => setMobileOpen(false)}
          className="ml-auto rounded-lg p-2 text-slate-400 hover:bg-white/5 lg:hidden"
          aria-label="Fechar menu"
        >
          <X className="size-5" />
        </button>
      </div>

      <div className="mx-4 mb-4 rounded-xl border border-white/[0.07] bg-white/[0.04] p-3">
        <div className="flex items-center justify-between">
          <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">
            Empresa
          </span>
          <span className="rounded-full bg-emerald-500/15 px-2 py-0.5 text-[10px] font-semibold text-emerald-400">
            {company.subscriptionStatus === "ACTIVE"
              ? "Ativa"
              : company.subscriptionStatus === "TRIAL"
                ? "Trial"
                : company.subscriptionStatus}
          </span>
        </div>
        <p className="mt-1 truncate text-sm font-medium text-slate-200">{company.name}</p>
        <p className="truncate font-mono text-[11px] text-slate-500">{company.slug}</p>
      </div>

      <nav className="no-scrollbar flex-1 overflow-y-auto px-3 pb-4">
        {visibleGroups.map((group) => (
          <div key={group.label} className="mb-5">
            <p className="mb-1.5 px-3 text-[10px] font-semibold uppercase tracking-wider text-slate-500">
              {group.label}
            </p>
            <div className="space-y-0.5">
              {group.items.map((item) => {
                const active = isActive(pathname, item.href);
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    onClick={() => setMobileOpen(false)}
                    className={cn(
                      "group flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition",
                      active
                        ? "bg-emerald-500/15 text-emerald-300"
                        : "text-slate-400 hover:bg-white/[0.05] hover:text-slate-100",
                    )}
                  >
                    <item.icon
                      className={cn(
                        "size-[18px]",
                        active ? "text-emerald-400" : "text-slate-500 group-hover:text-slate-300",
                      )}
                    />
                    {item.label}
                    {active ? (
                      <span className="ml-auto size-1.5 rounded-full bg-emerald-400" />
                    ) : null}
                  </Link>
                );
              })}
            </div>
          </div>
        ))}
      </nav>

      <div className="px-3 pb-3">
        {salesEnabled ? (
          <Link
            href="/caixa"
            onClick={() => setMobileOpen(false)}
            className="block rounded-xl border border-white/[0.07] bg-white/[0.04] p-3 transition hover:bg-white/[0.07]"
          >
            <div className="flex items-center gap-2">
              <span
                className={cn(
                  "size-2 rounded-full",
                  cashPending
                    ? "bg-slate-500"
                    : cash?.session.status === "ABERTO"
                      ? "bg-emerald-400"
                      : "bg-slate-500",
                )}
              />
              <p className="text-xs font-semibold text-slate-300">
                {cashPending
                  ? "Consultando caixa"
                  : `Caixa ${cash?.session.status === "ABERTO" ? "aberto" : "fechado"}`}
              </p>
              <ChevronRight className="ml-auto size-3.5 text-slate-500" />
            </div>
            {cash?.session.status === "ABERTO" ? (
              <p className="mt-1.5 flex items-center gap-1 text-sm font-bold tabular-nums text-white">
                <CircleDollarSign className="size-4 text-emerald-400" />
                {formatBRL(cash.totals.expectedCashCents)}
              </p>
            ) : (
              <p className="mt-1 text-[11px] text-slate-500">Abra para começar a vender</p>
            )}
          </Link>
        ) : stockEnabled ? (
          <Link
            href="/compras/nova"
            onClick={() => setMobileOpen(false)}
            className="flex items-center gap-3 rounded-xl border border-white/[0.07] bg-white/[0.04] p-3 transition hover:bg-white/[0.07]"
          >
            <span className="flex size-8 items-center justify-center rounded-lg bg-emerald-500/15 text-emerald-400">
              <Truck className="size-4" />
            </span>
            <div>
              <p className="text-xs font-semibold text-slate-200">Entrada de mercadorias</p>
              <p className="text-[10px] text-slate-500">Lançar nota de compra</p>
            </div>
            <ChevronRight className="ml-auto size-3.5 text-slate-500" />
          </Link>
        ) : null}
      </div>

      <div className="border-t border-white/[0.07] p-3">
        <div className="flex items-center gap-3 rounded-xl p-2">
          <div className="flex size-9 shrink-0 items-center justify-center rounded-full bg-emerald-500/20 text-xs font-bold text-emerald-300">
            {getInitials(user.name)}
          </div>
          <div className="min-w-0">
            <p className="truncate text-sm font-medium text-slate-200">{user.name}</p>
            <p className="text-[11px] text-slate-500">{roleLabel(user.role)}</p>
          </div>
          <button
            type="button"
            onClick={() => void logout()}
            className="ml-auto rounded-lg p-2 text-slate-500 transition hover:bg-white/5 hover:text-red-400"
            title="Sair"
            aria-label="Sair"
          >
            <LogOut className="size-4" />
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <div className="min-h-dvh">
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-[264px] border-r border-white/5 lg:block">
        {sidebar}
      </aside>

      {mobileOpen ? (
        <div className="fixed inset-0 z-50 lg:hidden">
          <button
            type="button"
            className="absolute inset-0 bg-slate-950/60 backdrop-blur-sm"
            onClick={() => setMobileOpen(false)}
            aria-label="Fechar menu"
          />
          <aside className="animate-slide-in absolute inset-y-0 left-0 w-[288px] shadow-2xl">
            {sidebar}
          </aside>
        </div>
      ) : null}

      <div className="lg:pl-[264px]">
        <header className="sticky top-0 z-20 flex h-16 items-center gap-3 border-b border-border bg-background/90 px-4 backdrop-blur-md sm:px-6 lg:hidden">
          <button
            type="button"
            onClick={() => setMobileOpen(true)}
            className="rounded-xl border border-border bg-card p-2.5 shadow-sm"
            aria-label="Abrir menu"
          >
            <Menu className="size-5" />
          </button>
          <div className="flex items-center gap-2.5">
            <div className="flex size-8 items-center justify-center rounded-lg bg-emerald-500 text-white">
              <ScanBarcode className="size-4" />
            </div>
            <div className="min-w-0">
              <p className="text-sm font-bold leading-tight">VendaPro</p>
              <p className="truncate text-[10px] text-muted-foreground">{company.name}</p>
            </div>
          </div>
          <Link
            href={salesEnabled ? "/caixa" : "/compras/nova"}
            className={cn(
              "ml-auto rounded-full px-2.5 py-1 text-[11px] font-semibold",
              !salesEnabled
                ? "bg-emerald-50 text-emerald-700"
                : cashPending
                  ? "bg-muted text-muted-foreground"
                  : cash?.session.status === "ABERTO"
                    ? "bg-emerald-50 text-emerald-700"
                    : "bg-amber-50 text-amber-700",
            )}
          >
            {!salesEnabled
              ? "Nova nota"
              : cashPending
                ? "Caixa"
                : `Caixa ${cash?.session.status === "ABERTO" ? "aberto" : "fechado"}`}
          </Link>
        </header>

        <main className="mx-auto w-full max-w-[1440px] px-4 pb-24 pt-6 sm:px-6 lg:px-8 lg:pb-10 lg:pt-8">
          {children}
        </main>
      </div>

      <nav className="fixed inset-x-0 bottom-0 z-30 border-t border-border bg-card/95 backdrop-blur-md lg:hidden">
        <div className="mx-auto grid max-w-md grid-cols-4 py-1.5">
          {mobileNav.map((item) => {
            const active = isActive(pathname, item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                onClick={() => setMobileOpen(false)}
                className={cn(
                  "flex flex-col items-center gap-1 rounded-xl py-2 text-[10px] font-semibold transition",
                  active ? "text-emerald-600" : "text-muted-foreground",
                )}
              >
                <item.icon className="size-5" />
                {item.label}
              </Link>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
