"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import useSWR from "swr";
import {
  AlertTriangle,
  Banknote,
  BellRing,
  CalendarDays,
  CircleDollarSign,
  HandCoins,
  History,
  Loader2,
  PackageSearch,
  ReceiptText,
  RefreshCw,
  ScanBarcode,
  ShoppingCart,
  TrendingUp,
  Truck,
  TriangleAlert,
  Wallet,
} from "lucide-react";
import {
  CategoriesChart,
  FinanceChart,
  PaymentMethodsChart,
  ProjectionChart,
  SalesEvolutionChart,
  SellersChart,
  TopProductsChart,
} from "@/components/dashboard/charts";
import { PageHeader } from "@/components/page-header";
import { StatCard } from "@/components/stat-card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { api, ApiError } from "@/lib/api";
import { useAuth } from "@/lib/auth-context";
import {
  DASHBOARD_PERIODS,
  type DashboardOverview,
  type DashboardPeriod,
} from "@/lib/dashboard";
import {
  firstDayOfMonthISO,
  formatBRL,
  formatDateTime,
  formatQuantity,
  paymentLabel,
  todayISO,
} from "@/lib/format";
import { isSalesRole, isStockRole } from "@/lib/permissions";
import { cn } from "@/lib/utils";

const activityLabels: Record<string, string> = {
  VENDA_CONCLUIDA: "Venda finalizada",
  VENDA_CANCELADA: "Venda cancelada",
  VENDA_DESCARTADA: "Venda em andamento excluída",
  CAIXA_ABERTO: "Caixa aberto",
  CAIXA_FECHADO: "Caixa fechado",
  FIADO_RECEBIDO: "Fiado recebido",
  FIADO_RECEBIDO_PARCIAL: "Fiado recebido (parcial)",
  ENTRADA_AVULSA: "Entrada de mercadoria",
  BAIXA_ESTOQUE: "Baixa de estoque",
  ESTOQUE_AJUSTADO: "Estoque ajustado",
  INVENTARIO_AJUSTADO: "Inventário ajustado",
  NOTA_CRIADA: "Nota de compra criada",
  NOTA_CONFIRMADA: "Nota de compra confirmada",
  NOTA_CANCELADA: "Nota de compra cancelada",
  CLIENTE_CRIADO: "Cliente cadastrado",
  FORNECEDOR_CRIADO: "Fornecedor cadastrado",
  PRODUTO_CRIADO: "Produto cadastrado",
  PRODUTOS_IMPORTADOS: "Produtos importados",
  USUARIO_CRIADO: "Funcionário criado",
  LOGIN: "Acesso ao sistema",
  CONFIGURACOES_ATUALIZADAS: "Configurações alteradas",
};

export default function DashboardPage() {
  const { user, company } = useAuth();
  const canSell = isSalesRole(user?.role);
  const canStock = isStockRole(user?.role);

  const [period, setPeriod] = useState<DashboardPeriod>("30d");
  const [from, setFrom] = useState(firstDayOfMonthISO());
  const [to, setTo] = useState(todayISO());

  const key = useMemo(() => {
    const params = new URLSearchParams({ period });
    if (period === "custom") {
      params.set("from", from);
      params.set("to", to);
    }
    return `/dashboard/overview?${params.toString()}`;
  }, [period, from, to]);

  const { data, error, isLoading, isValidating, mutate } = useSWR<DashboardOverview>(
    key,
    (path: string) => api.get<DashboardOverview>(path),
    { refreshInterval: 120_000, revalidateOnFocus: true },
  );

  const hour = new Date().getHours();
  const greeting = hour < 12 ? "Bom dia" : hour < 18 ? "Boa tarde" : "Boa noite";
  const today = new Intl.DateTimeFormat("pt-BR", {
    weekday: "long",
    day: "2-digit",
    month: "long",
  }).format(new Date());

  const kpis = data?.kpis;

  return (
    <div className="space-y-5">
      <PageHeader
        title="Dashboard"
        description={`${greeting}, ${user?.name.split(" ")[0] ?? ""} · ${today.charAt(0).toUpperCase()}${today.slice(1)} · ${company?.name ?? ""}`}
        actions={
          <>
            <Button variant="outline" onClick={() => void mutate()}>
              <RefreshCw className={cn("size-4", isValidating && "animate-spin")} />
              Atualizar
            </Button>
            {canSell ? (
              <Button asChild>
                <Link href="/pdv">
                  <ScanBarcode className="size-4" /> Nova venda
                </Link>
              </Button>
            ) : null}
            {canStock ? (
              <Button asChild variant="outline">
                <Link href="/compras/nova">
                  <Truck className="size-4" /> Nova nota
                </Link>
              </Button>
            ) : null}
          </>
        }
      />

      <div className="flex flex-wrap items-center gap-2">
        {DASHBOARD_PERIODS.map((option) => (
          <Button
            key={option.value}
            size="sm"
            variant={period === option.value ? "default" : "outline"}
            onClick={() => setPeriod(option.value)}
          >
            {option.label}
          </Button>
        ))}
        {period === "custom" ? (
          <div className="flex items-center gap-2">
            <Input
              type="date"
              value={from}
              max={to}
              onChange={(event) => setFrom(event.target.value)}
              className="h-9 w-36"
              aria-label="Data inicial"
            />
            <span className="text-xs text-muted-foreground">até</span>
            <Input
              type="date"
              value={to}
              min={from}
              onChange={(event) => setTo(event.target.value)}
              className="h-9 w-36"
              aria-label="Data final"
            />
          </div>
        ) : null}
        {data ? (
          <span className="ml-auto text-[11px] text-muted-foreground">
            {data.period.label} · {data.period.days} dia(s)
          </span>
        ) : null}
      </div>

      {error instanceof ApiError ? (
        <Card className="border-red-200 bg-red-50/60">
          <CardContent className="flex flex-col gap-3 p-5 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p className="font-semibold text-red-800">Não foi possível carregar o dashboard</p>
              <p className="text-sm text-red-700">{error.message}</p>
            </div>
            <Button variant="outline" onClick={() => void mutate()}>
              Tentar novamente
            </Button>
          </CardContent>
        </Card>
      ) : null}

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-6">
        {isLoading || !kpis ? (
          Array.from({ length: 6 }).map((_, index) => (
            <div
              key={index}
              className="h-[104px] animate-pulse rounded-2xl border border-border bg-card"
            />
          ))
        ) : (
          <>
            <StatCard
              label="Faturamento"
              value={formatBRL(kpis.revenueCents)}
              hint={`${kpis.salesCount} venda(s) · ${formatQuantity(kpis.itemsSold)} itens`}
              icon={Banknote}
              tone="emerald"
            />
            <StatCard
              label="Lucro estimado"
              value={formatBRL(kpis.profitCents)}
              hint="Preço de venda menos custo do produto"
              icon={TrendingUp}
              tone="sky"
            />
            <StatCard
              label="Ticket médio"
              value={formatBRL(kpis.averageTicketCents)}
              hint={`Descontos: ${formatBRL(kpis.discountCents)}`}
              icon={ShoppingCart}
              tone="violet"
            />
            <StatCard
              label="Estoque crítico"
              value={String(kpis.lowStockCount)}
              hint={`${kpis.outOfStockCount} sem estoque`}
              icon={PackageSearch}
              tone={kpis.lowStockCount > 0 ? "amber" : "zinc"}
            />
            <StatCard
              label="A receber"
              value={formatBRL(kpis.receivablesOpenCents)}
              hint={`${kpis.receivablesOverdueCount} conta(s) atrasada(s)`}
              icon={HandCoins}
              tone={kpis.receivablesOverdueCount > 0 ? "amber" : "zinc"}
            />
            <StatCard
              label="A pagar"
              value={formatBRL(kpis.payablesOpenCents)}
              hint={`${kpis.payablesOverdueCount} nota(s) vencida(s)`}
              icon={Wallet}
              tone={kpis.payablesOverdueCount > 0 ? "amber" : "zinc"}
            />
          </>
        )}
      </div>

      {isLoading ? (
        <div className="grid gap-4 xl:grid-cols-3">
          {Array.from({ length: 6 }).map((_, index) => (
            <div
              key={index}
              className="h-80 animate-pulse rounded-2xl border border-border bg-card"
            />
          ))}
        </div>
      ) : data ? (
        <>
          <div className="grid gap-4 xl:grid-cols-3">
            <div className="xl:col-span-2">
              <SalesEvolutionChart data={data.series} />
            </div>
            <PaymentMethodsChart data={data.paymentMethods} />
          </div>

          <div className="grid gap-4 xl:grid-cols-3">
            <div className="xl:col-span-2">
              <TopProductsChart data={data.topProducts} />
            </div>
            <SellersChart data={data.sellers} />
          </div>

          <div className="grid gap-4 xl:grid-cols-3">
            <CategoriesChart data={data.categories} />
            <FinanceChart data={data.finance.months} />
            <ProjectionChart data={data.projection} />
          </div>

          <div className="grid gap-4 xl:grid-cols-3">
            <Card>
              <CardHeader className="flex-row items-center justify-between">
                <CardTitle className="flex items-center gap-2">
                  <ReceiptText className="size-4 text-emerald-600" /> Últimas vendas
                </CardTitle>
                <Button asChild variant="ghost" size="sm">
                  <Link href="/vendas">Ver todas</Link>
                </Button>
              </CardHeader>
              <CardContent className="pt-0">
                {data.recentSales.length === 0 ? (
                  <p className="py-8 text-center text-sm text-muted-foreground">
                    Nenhuma venda no período.
                  </p>
                ) : (
                  <ul className="divide-y divide-border/70">
                    {data.recentSales.map((sale) => (
                      <li key={sale.id} className="flex items-center gap-3 py-2.5">
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-sm font-semibold">
                            #{String(sale.number).padStart(6, "0")}
                            {sale.customer ? (
                              <span className="ml-2 text-[11px] font-normal text-sky-700">
                                {sale.customer.name}
                              </span>
                            ) : null}
                          </p>
                          <p className="text-[11px] text-muted-foreground">
                            {formatDateTime(sale.createdAt)} · {sale.user.name} ·{" "}
                            {sale.items} item(ns)
                          </p>
                        </div>
                        <div className="text-right">
                          <p className="text-sm font-bold tabular-nums">
                            {formatBRL(sale.totalCents)}
                          </p>
                          <p className="text-[11px] text-muted-foreground">
                            {sale.payments.map((payment) => paymentLabel(payment.method)).join(" + ")}
                          </p>
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="flex-row items-center justify-between">
                <CardTitle className="flex items-center gap-2">
                  <TriangleAlert className="size-4 text-amber-600" /> Estoque baixo
                </CardTitle>
                <Button asChild variant="ghost" size="sm">
                  <Link href="/estoque">Ver estoque</Link>
                </Button>
              </CardHeader>
              <CardContent className="pt-0">
                {data.stock.lowStock.length === 0 ? (
                  <p className="py-8 text-center text-sm text-muted-foreground">
                    Nenhum produto abaixo do mínimo.
                  </p>
                ) : (
                  <ul className="divide-y divide-border/70">
                    {data.stock.lowStock.map((product) => (
                      <li key={product.id} className="flex items-center gap-3 py-2.5">
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-sm font-semibold">{product.name}</p>
                          <p className="text-[11px] text-muted-foreground">{product.sku}</p>
                        </div>
                        <Badge variant="warning" className="shrink-0">
                          {formatQuantity(product.stock)} / mín. {formatQuantity(product.minStock)}
                        </Badge>
                      </li>
                    ))}
                  </ul>
                )}
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <BellRing className="size-4 text-red-600" /> Alertas
                </CardTitle>
              </CardHeader>
              <CardContent className="pt-0">
                <ul className="space-y-2">
                  {data.alerts.map((alert) => (
                    <li key={`${alert.title}-${alert.href}`}>
                      <Link
                        href={alert.href}
                        className={cn(
                          "flex items-start gap-3 rounded-xl border p-3 transition hover:bg-muted/40",
                          alert.severity === "critical"
                            ? "border-red-200 bg-red-50/50"
                            : alert.severity === "warning"
                              ? "border-amber-200 bg-amber-50/50"
                              : "border-border",
                        )}
                      >
                        <AlertTriangle
                          className={cn(
                            "mt-0.5 size-4 shrink-0",
                            alert.severity === "critical"
                              ? "text-red-600"
                              : alert.severity === "warning"
                                ? "text-amber-600"
                                : "text-emerald-600",
                          )}
                        />
                        <div className="min-w-0">
                          <p className="text-sm font-semibold">{alert.title}</p>
                          <p className="text-[11px] text-muted-foreground">
                            {alert.description}
                          </p>
                        </div>
                      </Link>
                    </li>
                  ))}
                </ul>
              </CardContent>
            </Card>
          </div>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <History className="size-4 text-muted-foreground" /> Atividades recentes
              </CardTitle>
            </CardHeader>
            <CardContent className="pt-0">
              {data.activities.length === 0 ? (
                <p className="py-8 text-center text-sm text-muted-foreground">
                  Nenhuma atividade registrada.
                </p>
              ) : (
                <ul className="divide-y divide-border/70">
                  {data.activities.map((activity) => (
                    <li key={activity.id} className="flex items-center gap-3 py-2.5">
                      <CircleDollarSign className="size-4 shrink-0 text-muted-foreground" />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-medium">
                          {activityLabels[activity.action] ?? activity.action}
                        </p>
                        <p className="text-[11px] text-muted-foreground">
                          {activity.user?.name ?? "Sistema"} · {formatDateTime(activity.createdAt)}
                        </p>
                      </div>
                      <Badge variant="secondary" className="shrink-0">
                        {activity.entity}
                      </Badge>
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>
        </>
      ) : null}

      {!isLoading && !data && !error ? (
        <Card className="flex flex-col items-center gap-3 p-10 text-center">
          <Loader2 className="size-6 animate-spin text-muted-foreground" />
          <p className="text-sm text-muted-foreground">Carregando indicadores...</p>
        </Card>
      ) : null}

      <p className="flex items-center justify-center gap-1.5 pb-1 text-[10px] text-muted-foreground">
        <CalendarDays className="size-3" />
        Indicadores calculados no banco a partir das vendas, fiados e notas da empresa.
      </p>
    </div>
  );
}
