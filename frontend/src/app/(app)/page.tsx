"use client";

import { useState } from "react";
import Link from "next/link";
import useSWR from "swr";
import {
  AlertTriangle,
  ArrowRight,
  Banknote,
  ClipboardList,
  DollarSign,
  PackageOpen,
  PackageSearch,
  Plus,
  ReceiptText,
  ScanBarcode,
  ShoppingCart,
  TrendingUp,
  Truck,
  Wallet,
} from "lucide-react";
import { OpenCashDialog } from "@/components/cash-dialogs";
import { PageHeader } from "@/components/page-header";
import { StatCard } from "@/components/stat-card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { ApiError, api } from "@/lib/api";
import { useAuth } from "@/lib/auth-context";
import {
  formatBRL,
  formatDateTime,
  formatTime,
  roleLabel,
  saleStatusLabel,
} from "@/lib/format";
import { isSalesRole, isStockRole } from "@/lib/permissions";
import type { DashboardSummary } from "@/lib/types";import { cn } from "@/lib/utils";

export default function DashboardPage() {
  const { user, company } = useAuth();
  const [openCash, setOpenCash] = useState(false);
  const canSell = isSalesRole(user?.role);
  const canStock = isStockRole(user?.role);
  const { data, error, isLoading, mutate } = useSWR<DashboardSummary>(
    "/dashboard/summary",
    (path: string) => api.get<DashboardSummary>(path),
    { refreshInterval: 60_000, revalidateOnFocus: true },
  );

  const hour = new Date().getHours();
  const greeting = hour < 12 ? "Bom dia" : hour < 18 ? "Boa tarde" : "Boa noite";
  const today = new Intl.DateTimeFormat("pt-BR", {
    weekday: "long",
    day: "2-digit",
    month: "long",
  }).format(new Date());

  const maxTop = Math.max(1, ...(data?.topProducts.map((item) => item.totalCents) ?? [1]));

  return (
    <div className="space-y-6">
      <PageHeader
        title={`${greeting}, ${user?.name.split(" ")[0] ?? ""}`}
        description={`${today.charAt(0).toUpperCase()}${today.slice(1)} · ${company?.name ?? ""}`}
        actions={
          <>
            {canSell && !data?.cash.open ? (
              <Button variant="outline" onClick={() => setOpenCash(true)}>
                <Wallet className="size-4" /> Abrir caixa
              </Button>
            ) : null}
            {canStock ? (
              <Button asChild variant="outline">
                <Link href="/compras/nova">
                  <Truck className="size-4" /> Nova nota
                </Link>
              </Button>
            ) : null}
            {canSell ? (
              <>
                <Button variant="outline" asChild>
                  <Link href="/vendas">
                    <ReceiptText className="size-4" /> Histórico de vendas
                  </Link>
                </Button>
                <Button asChild>
                  <Link href="/pdv">
                    <ScanBarcode className="size-4" /> Nova venda
                  </Link>
                </Button>
              </>
            ) : (
              <Button asChild>
                <Link href="/movimentacoes">
                  <PackageSearch className="size-4" /> Movimentações
                </Link>
              </Button>
            )}
          </>
        }
      />

      {error instanceof ApiError && error.status !== 402 ? (
        <Card className="border-red-200 bg-red-50/60">
          <CardContent className="flex flex-col gap-3 p-5 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p className="font-semibold text-red-800">Não foi possível carregar o painel</p>
              <p className="text-sm text-red-700">{error.message}</p>
            </div>
            <Button variant="outline" onClick={() => void mutate()}>
              Tentar novamente
            </Button>
          </CardContent>
        </Card>
      ) : null}

      {canSell && data && !data.cash.open ? (
        <div className="flex flex-col gap-3 rounded-2xl border border-amber-200 bg-amber-50 p-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-3">
            <div className="rounded-xl bg-amber-100 p-2 text-amber-700">
              <Wallet className="size-5" />
            </div>
            <div>
              <p className="font-semibold text-amber-900">Seu caixa está fechado</p>
              <p className="text-sm text-amber-800">
                Abra o caixa para registrar vendas e movimentações de dinheiro.
              </p>
            </div>
          </div>
          <Button variant="outline" className="border-amber-300 bg-white" onClick={() => setOpenCash(true)}>
            Abrir agora <ArrowRight className="size-4" />
          </Button>
        </div>
      ) : null}

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {isLoading || !data ? (
          Array.from({ length: 4 }).map((_, index) => (
            <div key={index} className="h-[116px] animate-pulse rounded-2xl border border-border bg-card" />
          ))
        ) : (
          <>
            <StatCard
              label="Faturamento hoje"
              value={formatBRL(data.today.revenueCents)}
              hint={`${data.today.salesCount} venda(s) · ${data.today.canceledCount} cancelada(s)`}
              icon={DollarSign}
              tone="emerald"
            />
            <StatCard
              label="Lucro estimado"
              value={formatBRL(data.today.profitCents)}
              hint={`Descontos: ${formatBRL(data.today.discountCents)}`}
              icon={TrendingUp}
              tone="sky"
            />
            <StatCard
              label="Ticket médio"
              value={formatBRL(data.today.averageTicketCents)}
              hint="Média das vendas concluídas"
              icon={ShoppingCart}
              tone="violet"
            />
            <StatCard
              label="Estoque baixo"
              value={String(data.lowStockCount)}
              hint="Produtos no ponto de reposição"
              icon={AlertTriangle}
              tone={data.lowStockCount > 0 ? "amber" : "zinc"}
            />
          </>
        )}
      </div>

      <div className="grid gap-4 xl:grid-cols-[1.15fr_1fr]">
        <Card>
          <CardHeader className="flex-row items-center justify-between">
            <div>
              <CardTitle>Produtos mais vendidos hoje</CardTitle>
              <p className="text-sm text-muted-foreground">Por faturamento</p>
            </div>
            <Badge variant="secondary">Top 5</Badge>
          </CardHeader>
          <CardContent>
            {isLoading ? (
              <div className="space-y-3">
                {Array.from({ length: 4 }).map((_, index) => (
                  <div key={index} className="h-10 animate-pulse rounded-lg bg-muted" />
                ))}
              </div>
            ) : data && data.topProducts.length > 0 ? (
              <div className="space-y-4">
                {data.topProducts.map((product) => (
                  <div key={product.productId}>
                    <div className="flex items-baseline justify-between gap-3">
                      <p className="truncate text-sm font-medium">{product.productName}</p>
                      <p className="shrink-0 text-sm font-semibold tabular-nums">
                        {formatBRL(product.totalCents)}
                      </p>
                    </div>
                    <div className="mt-1.5 flex items-center gap-2">
                      <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-muted">
                        <div
                          className="h-full rounded-full bg-emerald-500"
                          style={{ width: `${Math.max(6, (product.totalCents / maxTop) * 100)}%` }}
                        />
                      </div>
                      <span className="w-16 text-right text-[11px] text-muted-foreground">
                        {product.quantity} un.
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-border py-10 text-center">
                <ReceiptText className="size-8 text-muted-foreground/50" />
                <p className="mt-2 text-sm font-medium">Nenhuma venda hoje</p>
                <p className="text-xs text-muted-foreground">As vendas aparecerão aqui.</p>
                <Button asChild size="sm" className="mt-4">
                  <Link href={canSell ? "/pdv" : "/compras/nova"}>
                    <Plus className="size-4" /> {canSell ? "Abrir PDV" : "Nova nota"}
                  </Link>
                </Button>
              </div>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex-row items-center justify-between">
            <div>
              <CardTitle>Reposição de estoque</CardTitle>
              <p className="text-sm text-muted-foreground">Produtos no limite mínimo</p>
            </div>
            <Button asChild variant="ghost" size="sm">
              <Link href="/produtos">
                Ver todos <ArrowRight className="size-3.5" />
              </Link>
            </Button>
          </CardHeader>
          <CardContent>
            {isLoading || !data ? (
              <div className="space-y-2">
                {Array.from({ length: 3 }).map((_, index) => (
                  <div key={index} className="h-12 animate-pulse rounded-xl bg-muted" />
                ))}
              </div>
            ) : data.lowStock.length > 0 ? (
              <div className="space-y-2">
                {data.lowStock.map((product) => (
                  <div
                    key={product.id}
                    className="flex items-center gap-3 rounded-xl border border-border/70 px-3 py-2.5"
                  >
                    <div
                      className={cn(
                        "flex size-9 items-center justify-center rounded-lg",
                        product.stock === 0
                          ? "bg-red-50 text-red-600"
                          : "bg-amber-50 text-amber-600",
                      )}
                    >
                      <PackageOpen className="size-4" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium">{product.name}</p>
                      <p className="text-[11px] text-muted-foreground">
                        {product.sku} · mínimo {product.minStock}
                      </p>
                    </div>
                    <Badge variant={product.stock === 0 ? "danger" : "warning"}>
                      {product.stock} em estoque
                    </Badge>
                  </div>
                ))}
              </div>
            ) : (
              <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-border py-10 text-center">
                <PackageOpen className="size-8 text-emerald-500/60" />
                <p className="mt-2 text-sm font-medium">Estoque saudável</p>
                <p className="text-xs text-muted-foreground">
                  Nenhum produto abaixo do mínimo.
                </p>
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      <div className="grid gap-4 xl:grid-cols-[1.4fr_1fr]">
        <Card>
          <CardHeader className="flex-row items-center justify-between">
            <div>
              <CardTitle>Últimas vendas</CardTitle>
              <p className="text-sm text-muted-foreground">Movimentações de hoje</p>
            </div>
            <Button asChild variant="ghost" size="sm">
              <Link href="/vendas">
                Histórico <ArrowRight className="size-3.5" />
              </Link>
            </Button>
          </CardHeader>
          <CardContent className="px-0 pb-0">
            {isLoading || !data ? (
              <div className="space-y-2 px-5 pb-5">
                {Array.from({ length: 3 }).map((_, index) => (
                  <div key={index} className="h-10 animate-pulse rounded-lg bg-muted" />
                ))}
              </div>
            ) : data.recentSales.length > 0 ? (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="pl-5">Venda</TableHead>
                    <TableHead>Operador</TableHead>
                    <TableHead>Hora</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead className="pr-5 text-right">Total</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {data.recentSales.map((sale) => (
                    <TableRow key={sale.id}>
                      <TableCell className="pl-5 font-semibold">
                        #{String(sale.number).padStart(6, "0")}
                      </TableCell>
                      <TableCell className="text-muted-foreground">{sale.user.name}</TableCell>
                      <TableCell className="text-muted-foreground">
                        {formatTime(sale.createdAt)}
                      </TableCell>
                      <TableCell>
                        <Badge variant={sale.status === "CANCELADA" ? "danger" : "success"}>
                          {saleStatusLabel(sale.status)}
                        </Badge>
                      </TableCell>
                      <TableCell className="pr-5 text-right font-semibold tabular-nums">
                        {formatBRL(sale.totalCents)}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            ) : (
              <div className="px-5 pb-6 text-sm text-muted-foreground">
                Nenhuma venda registrada hoje.
              </div>
            )}
          </CardContent>
        </Card>

        {canSell ? (
          <Card className="relative overflow-hidden bg-sidebar text-white">
            <div className="pointer-events-none absolute -right-16 -top-16 size-48 rounded-full bg-emerald-500/20 blur-2xl" />
            <CardContent className="relative p-6">
              <div className="flex items-center gap-2 text-emerald-300">
                <Wallet className="size-4" />
                <p className="text-[11px] font-semibold uppercase tracking-wider">
                  Caixa do operador
                </p>
              </div>
              {!data ? (
                <div className="mt-4 space-y-3">
                  <div className="h-9 w-32 animate-pulse rounded-lg bg-white/10" />
                  <div className="h-4 w-48 animate-pulse rounded bg-white/10" />
                  <div className="h-10 animate-pulse rounded-xl bg-white/10" />
                </div>
              ) : data.cash.open ? (
                <>
                  <p className="mt-3 text-3xl font-bold tabular-nums">
                    {formatBRL(data.cash.expectedCashCents)}
                  </p>
                  <p className="mt-1 text-sm text-slate-400">
                    Aberto em {formatDateTime(data.cash.openedAt)}
                  </p>
                  <div className="mt-4 rounded-xl border border-white/10 bg-white/5 p-3 text-sm">
                    <div className="flex items-center justify-between text-slate-300">
                      <span>Fundo de troco</span>
                      <span className="font-semibold tabular-nums text-white">
                        {formatBRL(data.cash.openingAmountCents)}
                      </span>
                    </div>
                  </div>
                  <Button asChild variant="success" className="mt-4 w-full">
                    <Link href="/caixa">
                      Ver resumo do caixa <ArrowRight className="size-4" />
                    </Link>
                  </Button>
                </>
              ) : (
                <>
                  <p className="mt-3 text-lg font-semibold">Caixa fechado</p>
                  <p className="mt-1 text-sm text-slate-400">
                    Você precisa abrir o caixa antes de realizar vendas.
                  </p>
                  <Button className="mt-4 w-full" onClick={() => setOpenCash(true)}>
                    <Banknote className="size-4" /> Abrir caixa agora
                  </Button>
                </>
              )}
              <p className="mt-4 text-[11px] text-slate-500">
                Operador: {user?.name} · {user ? roleLabel(user.role) : ""}
              </p>
            </CardContent>
          </Card>
        ) : (
          <Card className="relative overflow-hidden bg-sidebar text-white">
            <div className="pointer-events-none absolute -right-16 -top-16 size-48 rounded-full bg-sky-500/20 blur-2xl" />
            <CardContent className="relative p-6">
              <div className="flex items-center gap-2 text-sky-300">
                <Truck className="size-4" />
                <p className="text-[11px] font-semibold uppercase tracking-wider">
                  Entrada de mercadorias
                </p>
              </div>
              <p className="mt-3 text-lg font-semibold">Notas, custos e inventário</p>
              <p className="mt-1 text-sm text-slate-400">
                Lance a nota de compra para atualizar estoque e custo médio.
              </p>
              <div className="mt-4 grid gap-2">
                <Button asChild variant="success" className="w-full">
                  <Link href="/compras/nova">
                    <Truck className="size-4" /> Nova nota de compra
                  </Link>
                </Button>
                <Button asChild variant="outline" className="w-full border-white/15 bg-white/5 text-white hover:bg-white/10 hover:text-white">
                  <Link href="/movimentacoes">
                    <ClipboardList className="size-4" /> Entradas e baixas
                  </Link>
                </Button>
              </div>
              <p className="mt-4 text-[11px] text-slate-500">
                Operador: {user?.name} · {user ? roleLabel(user.role) : ""}
              </p>
            </CardContent>
          </Card>
        )}
      </div>

      {canSell ? (
        <OpenCashDialog
          key={openCash ? "cash-open" : "cash-closed"}
          open={openCash}
          onOpenChange={setOpenCash}
        />
      ) : null}
    </div>
  );
}
