"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import useSWR from "swr";
import {
  ArrowDownToLine,
  ArrowUpFromLine,
  Boxes,
  ClipboardCheck,
  History,
  Loader2,
  Package,
  Plus,
  RefreshCw,
  Search,
  TrendingUp,
  TriangleAlert,
} from "lucide-react";
import { PageHeader } from "@/components/page-header";
import { StatCard } from "@/components/stat-card";
import { StockOperationDialog } from "@/components/stock/stock-operation-dialog";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { api, ApiError } from "@/lib/api";
import { useAuth } from "@/lib/auth-context";
import { formatBRL, formatQuantity } from "@/lib/format";
import { isStockRole } from "@/lib/permissions";
import type { PaginationMeta, Product, StockOverview } from "@/lib/types";
import { cn } from "@/lib/utils";

type OperationMode = "entry" | "exit" | "inventory";

export default function StockPage() {
  const { user } = useAuth();
  const canWrite = isStockRole(user?.role);

  const [query, setQuery] = useState("");
  const [debounced, setDebounced] = useState("");
  const [onlyLowStock, setOnlyLowStock] = useState(false);
  const [page, setPage] = useState(1);
  const [operation, setOperation] = useState<OperationMode | null>(null);

  const listKey = useMemo(() => {
    const params = new URLSearchParams({
      active: "true",
      page: String(page),
      pageSize: "10",
    });
    if (debounced) params.set("q", debounced);
    if (onlyLowStock) params.set("lowStock", "true");
    return `/products?${params.toString()}`;
  }, [debounced, onlyLowStock, page]);

  const { data: overview, error: overviewError, isLoading: overviewLoading, mutate } =
    useSWR<StockOverview>("/stock/overview", (path: string) => api.get<StockOverview>(path));

  const { data, error, isLoading } = useSWR<{ data: Product[]; meta?: PaginationMeta }>(
    listKey,
    (path: string) => api.getWithMeta<Product[]>(path),
  );

  const products = data?.data ?? [];
  const totalPages = Math.max(1, Math.ceil((data?.meta?.total ?? 0) / 10));

  function updateSearch(value: string) {
    setQuery(value);
    setPage(1);
    const timer = setTimeout(() => setDebounced(value.trim()), 250);
    return () => clearTimeout(timer);
  }

  return (
    <div className="space-y-5">
      <PageHeader
        title="Estoque"
        description="Saldos, valor da mercadoria, reposição e movimentações do dia."
        actions={
          <>
            <Button variant="outline" onClick={() => void mutate()}>
              <RefreshCw className={cn("size-4", overviewLoading && "animate-spin")} />
              Atualizar
            </Button>
            <Button variant="outline" asChild>
              <Link href="/movimentacoes">
                <History className="size-4" /> Histórico
              </Link>
            </Button>
            {canWrite ? (
              <>
                <Button variant="outline" onClick={() => setOperation("inventory")}>
                  <ClipboardCheck className="size-4" /> Inventário
                </Button>
                <Button onClick={() => setOperation("entry")}>
                  <ArrowUpFromLine className="size-4" /> Entrada avulsa
                </Button>
              </>
            ) : null}
          </>
        }
      />

      {overviewError instanceof ApiError ? (
        <Card className="border-red-200 bg-red-50/60">
          <CardContent className="p-5">
            <p className="font-semibold text-red-800">Não foi possível carregar o estoque</p>
            <p className="text-sm text-red-700">{overviewError.message}</p>
          </CardContent>
        </Card>
      ) : null}

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Produtos ativos"
          value={overview ? String(overview.productCount) : "—"}
          hint={`${overview ? formatQuantity(overview.totalQuantity) : "—"} unidades em estoque`}
          icon={Boxes}
          tone="emerald"
        />
        <StatCard
          label="Valor em estoque (custo)"
          value={overview ? formatBRL(overview.costValueCents) : "—"}
          hint={`Preço de venda: ${overview ? formatBRL(overview.retailValueCents) : "—"}`}
          icon={Package}
          tone="sky"
        />
        <StatCard
          label="Margem potencial"
          value={overview ? formatBRL(overview.potentialMarginCents) : "—"}
          hint={
            overview
              ? `${overview.marginPercent.toFixed(1)}% sobre o preço de venda`
              : "Calculada sobre o preço de venda"
          }
          icon={TrendingUp}
          tone="violet"
        />
        <StatCard
          label="Itens abaixo do mínimo"
          value={overview ? String(overview.lowStockCount) : "—"}
          hint={
            overview
              ? `${overview.outOfStockCount} sem estoque · ${overview.movementsToday.total} movimentação(ões) hoje`
              : "Requer reposição"
          }
          icon={TriangleAlert}
          tone={overview && overview.lowStockCount > 0 ? "amber" : "zinc"}
        />
      </div>

      {overview && overview.lowStock.length > 0 ? (
        <Card>
          <CardHeader className="flex-row items-center justify-between gap-2">
            <CardTitle className="flex items-center gap-2">
              <TriangleAlert className="size-4 text-amber-600" />
              Reposição prioritária
            </CardTitle>
            <span className="chip-amber rounded-full px-2.5 py-0.5 text-[11px] font-semibold">
              {overview.lowStockCount} item(ns)
            </span>
          </CardHeader>
          <CardContent className="space-y-2">
            {overview.lowStock.map((product) => (
              <div
                key={product.id}
                className="flex flex-wrap items-center gap-3 rounded-xl border border-border px-3 py-2.5"
              >
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold">{product.name}</p>
                  <p className="text-[11px] text-muted-foreground">{product.sku}</p>
                </div>
                <p className="text-sm font-bold tabular-nums">
                  {formatQuantity(product.stock)}
                  <span className="ml-1 text-[11px] font-normal text-muted-foreground">
                    / mín. {formatQuantity(product.minStock)}
                  </span>
                </p>
              </div>
            ))}
          </CardContent>
        </Card>
      ) : null}

      <Card>
        <CardHeader className="gap-3">
          <div className="flex items-center justify-between gap-2">
            <CardTitle>Produtos em estoque</CardTitle>
            <span className="text-[11px] text-muted-foreground">
              {data?.meta?.total ?? 0} produto(s)
            </span>
          </div>
          <div className="grid gap-2 sm:grid-cols-[minmax(0,1fr)_auto]">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                value={query}
                onChange={(event) => {
                  updateSearch(event.target.value);
                }}
                className="pl-9"
                placeholder="Buscar por nome, SKU ou código de barras"
              />
            </div>
            <Button
              variant={onlyLowStock ? "default" : "outline"}
              onClick={() => {
                setOnlyLowStock((value) => !value);
                setPage(1);
              }}
            >
              <TriangleAlert className="size-4" /> Só abaixo do mínimo
            </Button>
          </div>
        </CardHeader>

        <CardContent className="px-0 pb-0">
          {error instanceof ApiError ? (
            <div className="px-5 pb-5 text-sm text-red-600">{error.message}</div>
          ) : null}

          {isLoading ? (
            <div className="flex items-center gap-2 px-5 py-10 text-sm text-muted-foreground">
              <Loader2 className="size-4 animate-spin" /> Carregando estoque...
            </div>
          ) : products.length === 0 ? (
            <div className="flex flex-col items-center justify-center px-5 py-14 text-center">
              <Boxes className="size-9 text-muted-foreground/40" />
              <p className="mt-3 font-medium">
                {onlyLowStock || debounced
                  ? "Nenhum produto encontrado com esses filtros"
                  : "Nenhum produto cadastrado"}
              </p>
              <p className="mt-1 text-sm text-muted-foreground">
                {onlyLowStock || debounced
                  ? "Ajuste a busca ou desative o filtro de reposição."
                  : "Cadastre o primeiro produto para começar a controlar o estoque."}
              </p>
              {!onlyLowStock && !debounced ? (
                <Button asChild className="mt-4">
                  <Link href="/produtos">
                    <Plus className="size-4" /> Cadastrar primeiro produto
                  </Link>
                </Button>
              ) : null}
            </div>
          ) : (
            <>
              <div className="hidden md:block">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead className="pl-5">Produto</TableHead>
                      <TableHead>Categoria</TableHead>
                      <TableHead className="text-right">Estoque</TableHead>
                      <TableHead className="text-right">Custo</TableHead>
                      <TableHead className="text-right">Preço</TableHead>
                      <TableHead className="text-right">Margem</TableHead>
                      <TableHead className="pr-5 text-right">Ações</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {products.map((product) => {
                      const margin =
                        product.priceCents > 0
                          ? ((product.priceCents - product.costCents) / product.priceCents) * 100
                          : 0;
                      const low = product.stock <= product.minStock;
                      return (
                        <TableRow key={product.id}>
                          <TableCell className="pl-5">
                            <p className="font-semibold">{product.name}</p>
                            <p className="text-[11px] text-muted-foreground">{product.sku}</p>
                          </TableCell>
                          <TableCell className="text-xs text-muted-foreground">
                            {product.category ?? "Sem categoria"}
                          </TableCell>
                          <TableCell className="text-right">
                            <p
                              className={cn(
                                "font-semibold tabular-nums",
                                low ? "text-amber-700" : "text-foreground",
                              )}
                            >
                              {formatQuantity(product.stock)}
                            </p>
                            <p className="text-[11px] text-muted-foreground">
                              mín. {formatQuantity(product.minStock)}
                            </p>
                          </TableCell>
                          <TableCell className="text-right tabular-nums">
                            {formatBRL(product.costCents)}
                          </TableCell>
                          <TableCell className="text-right tabular-nums">
                            {formatBRL(product.priceCents)}
                          </TableCell>
                          <TableCell className="text-right tabular-nums">
                            {margin.toFixed(1)}%
                          </TableCell>
                          <TableCell className="pr-5 text-right">
                            {canWrite ? (
                              <Button
                                variant="ghost"
                                size="sm"
                                onClick={() => setOperation("inventory")}
                              >
                                Ajustar
                              </Button>
                            ) : (
                              <span className="text-[11px] text-muted-foreground">—</span>
                            )}
                          </TableCell>
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
              </div>

              <div className="space-y-3 p-4 md:hidden">
                {products.map((product) => {
                  const low = product.stock <= product.minStock;
                  return (
                    <div key={product.id} className="rounded-xl border border-border bg-card p-4">
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <p className="truncate font-semibold">{product.name}</p>
                          <p className="text-[11px] text-muted-foreground">
                            {product.sku} · {product.category ?? "Sem categoria"}
                          </p>
                        </div>
                        <span
                          className={cn(
                            "shrink-0 rounded-full px-2 py-0.5 text-[11px] font-semibold",
                            low ? "chip-amber" : "chip-emerald",
                          )}
                        >
                          {low ? "Repor" : "OK"}
                        </span>
                      </div>
                      <div className="mt-3 grid grid-cols-3 gap-2 rounded-lg bg-muted/40 p-2 text-center">
                        <div>
                          <p className="text-[9px] uppercase tracking-wide text-muted-foreground">
                            Estoque
                          </p>
                          <p className="mt-0.5 text-xs font-bold tabular-nums">
                            {formatQuantity(product.stock)}
                          </p>
                        </div>
                        <div>
                          <p className="text-[9px] uppercase tracking-wide text-muted-foreground">
                            Custo
                          </p>
                          <p className="mt-0.5 text-xs font-bold tabular-nums">
                            {formatBRL(product.costCents)}
                          </p>
                        </div>
                        <div>
                          <p className="text-[9px] uppercase tracking-wide text-muted-foreground">
                            Preço
                          </p>
                          <p className="mt-0.5 text-xs font-bold tabular-nums">
                            {formatBRL(product.priceCents)}
                          </p>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </>
          )}

          <div className="flex items-center justify-between border-t border-border px-5 py-3">
            <p className="text-xs text-muted-foreground">
              Página {page} de {totalPages} · {data?.meta?.total ?? 0} produto(s)
            </p>
            <div className="flex gap-2">
              <Button
                variant="outline"
                size="sm"
                disabled={page <= 1}
                onClick={() => setPage((value) => Math.max(1, value - 1))}
              >
                Anterior
              </Button>
              <Button
                variant="outline"
                size="sm"
                disabled={page >= totalPages}
                onClick={() => setPage((value) => value + 1)}
              >
                Próxima
              </Button>
            </div>
          </div>
        </CardContent>
      </Card>

      {canWrite ? (
        <StockOperationDialog
          open={operation !== null}
          onOpenChange={(open) => {
            if (!open) setOperation(null);
          }}
          mode={operation ?? "entry"}
        />
      ) : null}

      {canWrite ? (
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" onClick={() => setOperation("entry")}>
            <ArrowUpFromLine className="size-4" /> Entrada avulsa
          </Button>
          <Button variant="outline" onClick={() => setOperation("exit")}>
            <ArrowDownToLine className="size-4" /> Baixa manual
          </Button>
          <Button variant="outline" onClick={() => setOperation("inventory")}>
            <ClipboardCheck className="size-4" /> Ajuste de inventário
          </Button>
        </div>
      ) : null}
    </div>
  );
}
