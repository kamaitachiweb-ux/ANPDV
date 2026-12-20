"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import useSWR from "swr";
import {
  BarChart3,
  Boxes,
  ChevronRight,
  CircleDollarSign,
  ClipboardList,
  CreditCard,
  FileText,
  HandCoins,
  Info,
  LayoutDashboard,
  LogOut,
  Menu,
  ScanBarcode,
  Settings,
  Store,
  Truck,
  UserRound,
  Users,
  Wallet,
  X,
} from "lucide-react";
import { AnpdvLogo } from "@/components/brand/anpdv-logo";
import { ThemeSwitcher } from "@/components/theme-switcher";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth-context";
import { BRAND } from "@/lib/brand";
import { formatBRL, getInitials, roleLabel } from "@/lib/format";
import {
  canManageFinance,
  canManageTeam,
  canSeeFiscal,
  canSeeReports,
  isSalesRole,
  isStockRole,
} from "@/lib/permissions";
import { cn } from "@/lib/utils";
import type { CashSummary } from "@/lib/types";

const navGroups = [
  {
    label: "Operação",
    items: [
      { href: "/", label: "Dashboard", icon: LayoutDashboard, visible: () => true },
      { href: "/pdv", label: "Vendas (PDV)", icon: ScanBarcode, visible: isSalesRole },
      { href: "/caixa", label: "Caixa", icon: Wallet, visible: isSalesRole },
    ],
  },
  {
    label: "Cadastros",
    items: [
      { href: "/produtos", label: "Produtos", icon: Store, visible: () => true },
      { href: "/estoque", label: "Estoque", icon: Boxes, visible: () => true },
      {
        href: "/compras",
        label: "Entrada de Mercadorias",
        icon: ClipboardList,
        visible: () => true,
      },
      { href: "/clientes", label: "Clientes", icon: UserRound, visible: isSalesRole },
      { href: "/fornecedores", label: "Fornecedores", icon: Truck, visible: () => true },
    ],
  },
  {
    label: "Financeiro",
    items: [
      {
        href: "/contas-a-pagar",
        label: "Contas a Pagar",
        icon: CreditCard,
        visible: canManageFinance,
      },
      {
        href: "/contas-a-receber",
        label: "Contas a Receber",
        icon: HandCoins,
        visible: isSalesRole,
      },
      { href: "/notas-fiscais", label: "Notas Fiscais", icon: FileText, visible: canSeeFiscal },
    ],
  },
  {
    label: "Gestão",
    items: [
      { href: "/relatorios", label: "Relatórios", icon: BarChart3, visible: canSeeReports },
      { href: "/usuarios", label: "Funcionários", icon: Users, visible: canManageTeam },
      { href: "/configuracoes", label: "Configurações", icon: Settings, visible: canManageTeam },
    ],
  },
];

const salesMobileNav = [
  { href: "/", label: "Dashboard", icon: LayoutDashboard },
  { href: "/pdv", label: "PDV", icon: ScanBarcode },
  { href: "/caixa", label: "Caixa", icon: Wallet },
  { href: "/clientes", label: "Clientes", icon: UserRound },
];

const stockMobileNav = [
  { href: "/", label: "Dashboard", icon: LayoutDashboard },
  { href: "/produtos", label: "Produtos", icon: Store },
  { href: "/estoque", label: "Estoque", icon: Boxes },
  { href: "/compras", label: "Entrada", icon: ClipboardList },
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
      items: group.items.filter((item) => item.visible(user.role)),
    }))
    .filter((group) => group.items.length > 0);

  const sidebar = (
    <div className="flex h-full flex-col border-r border-border bg-card">
      <div className="flex h-[76px] items-center gap-3 px-5">
        <Link href="/" className="min-w-0 flex-1" onClick={() => setMobileOpen(false)}>
          <AnpdvLogo size="md" />
        </Link>
        <button
          type="button"
          onClick={() => setMobileOpen(false)}
          className="rounded-lg p-2 text-muted-foreground transition hover:bg-muted hover:text-foreground lg:hidden"
          aria-label="Fechar menu"
        >
          <X className="size-5" />
        </button>
      </div>

      <div className="mx-4 mb-4 rounded-xl border border-border bg-muted/50 p-3">
        <div className="flex items-center justify-between gap-2">
          <span className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
            Estabelecimento
          </span>
          <span className="chip-emerald rounded-full px-2 py-0.5 text-[10px] font-semibold">
            {company.subscriptionStatus === "ACTIVE"
              ? "Ativa"
              : company.subscriptionStatus === "TRIAL"
                ? "Trial"
                : company.subscriptionStatus}
          </span>
        </div>
        <p className="mt-1 truncate text-sm font-semibold text-foreground">{company.name}</p>
        <p className="truncate font-mono text-[11px] text-muted-foreground">{company.slug}</p>
      </div>

      <nav className="no-scrollbar flex-1 overflow-y-auto px-3 pb-4">
        {visibleGroups.map((group) => (
          <div key={group.label} className="mb-5">
            <p className="mb-1.5 px-3 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground/80">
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
                      "group relative flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm transition",
                      active
                        ? "bg-emerald-50 font-semibold text-emerald-800"
                        : "font-medium text-muted-foreground hover:bg-muted hover:text-foreground",
                    )}
                  >
                    {active ? (
                      <span className="absolute left-0 top-1/2 h-5 w-[3px] -translate-y-1/2 rounded-r-full bg-emerald-600" />
                    ) : null}
                    <item.icon
                      className={cn(
                        "size-[18px] shrink-0",
                        active
                          ? "text-emerald-700"
                          : "text-muted-foreground group-hover:text-foreground",
                      )}
                    />
                    <span className="truncate">{item.label}</span>
                    {active ? (
                      <span className="ml-auto size-1.5 shrink-0 rounded-full bg-emerald-500" />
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
            className={cn(
              "block rounded-xl border p-3 transition",
              cashPending
                ? "border-border bg-muted/50 hover:bg-muted"
                : cash?.session.status === "ABERTO"
                  ? "border-emerald-200 bg-emerald-50 hover:bg-emerald-100/70"
                  : "border-amber-200 bg-amber-50 hover:bg-amber-100/70",
            )}
          >
            <div className="flex items-center gap-2">
              <span
                className={cn(
                  "size-2 rounded-full",
                  cashPending
                    ? "bg-zinc-400"
                    : cash?.session.status === "ABERTO"
                      ? "bg-emerald-500"
                      : "bg-amber-500",
                )}
              />
              <p
                className={cn(
                  "text-xs font-semibold",
                  cash?.session.status === "ABERTO" ? "text-emerald-800" : "text-amber-800",
                )}
              >
                {cashPending
                  ? "Consultando caixa"
                  : `Caixa ${cash?.session.status === "ABERTO" ? "aberto" : "fechado"}`}
              </p>
              <ChevronRight className="ml-auto size-3.5 text-muted-foreground" />
            </div>
            {cash?.session.status === "ABERTO" ? (
              <p className="mt-1.5 flex items-center gap-1 text-sm font-bold tabular-nums text-emerald-900">
                <CircleDollarSign className="size-4 text-emerald-600" />
                {formatBRL(cash.totals.expectedCashCents)}
              </p>
            ) : (
              <p className="mt-1 text-[11px] text-amber-700/80">
                {cashPending ? "Verificando o caixa..." : "Abra para começar a vender"}
              </p>
            )}
          </Link>
        ) : stockEnabled ? (
          <Link
            href="/compras/nova"
            onClick={() => setMobileOpen(false)}
            className="flex items-center gap-3 rounded-xl border border-border bg-muted/40 p-3 transition hover:bg-muted"
          >
            <span className="flex size-8 items-center justify-center rounded-lg bg-emerald-100 text-emerald-700">
              <Truck className="size-4" />
            </span>
            <div>
              <p className="text-xs font-semibold text-foreground">Entrada de mercadorias</p>
              <p className="text-[10px] text-muted-foreground">Lançar nota de compra</p>
            </div>
            <ChevronRight className="ml-auto size-3.5 text-muted-foreground" />
          </Link>
        ) : null}
      </div>

      <div className="border-t border-border p-3">
        <ThemeSwitcher className="mb-2 w-full justify-between" />
        <div className="flex items-center gap-3 rounded-xl p-2">
          <div className="flex size-9 shrink-0 items-center justify-center rounded-full bg-emerald-100 text-xs font-bold text-emerald-800">
            {getInitials(user.name)}
          </div>
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold text-foreground">{user.name}</p>
            <p className="text-[11px] text-muted-foreground">{roleLabel(user.role)}</p>
          </div>
          <button
            type="button"
            onClick={() => void logout()}
            className="ml-auto rounded-lg p-2 text-muted-foreground transition hover:bg-red-50 hover:text-red-600"
            title="Sair"
            aria-label="Sair"
          >
            <LogOut className="size-4" />
          </button>
        </div>
        <Link
          href="/sobre"
          onClick={() => setMobileOpen(false)}
          className="mt-1 flex items-center justify-center gap-1.5 rounded-lg px-2 py-1 text-[10px] font-medium text-muted-foreground transition hover:bg-muted hover:text-foreground"
        >
          <Info className="size-3" />
          Sobre o ANPDV
        </Link>
        <p className="mt-0.5 px-2 text-center text-[9px] leading-relaxed text-muted-foreground/70">
          {BRAND.name} — Desenvolvido pela {BRAND.developer}
        </p>
      </div>
    </div>
  );

  return (
    <div className="min-h-dvh">
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-[268px] lg:block">{sidebar}</aside>

      {mobileOpen ? (
        <div className="fixed inset-0 z-50 lg:hidden">
          <button
            type="button"
            className="absolute inset-0 bg-slate-950/50 backdrop-blur-sm"
            onClick={() => setMobileOpen(false)}
            aria-label="Fechar menu"
          />
          <aside className="animate-slide-in absolute inset-y-0 left-0 w-[288px] bg-card shadow-2xl">
            {sidebar}
          </aside>
        </div>
      ) : null}

      <div className="lg:pl-[268px]">
        <header className="sticky top-0 z-20 flex h-16 items-center gap-3 border-b border-border bg-background/90 px-4 backdrop-blur-md sm:px-6 lg:hidden">
          <button
            type="button"
            onClick={() => setMobileOpen(true)}
            className="rounded-xl border border-border bg-card p-2.5 text-muted-foreground shadow-sm"
            aria-label="Abrir menu"
          >
            <Menu className="size-5" />
          </button>
          <Link href="/" className="flex min-w-0 items-center gap-2.5">
            <AnpdvLogo size="sm" showDeveloper={false} />
          </Link>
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
                  active ? "text-emerald-700" : "text-muted-foreground",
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
