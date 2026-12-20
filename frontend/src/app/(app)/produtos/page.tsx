"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import useSWR from "swr";
import {
  AlertTriangle,
  Boxes,
  Check,
  Loader2,
  Package,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  SlidersHorizontal,
  Upload,
} from "lucide-react";
import { toast } from "sonner";
import { PageHeader } from "@/components/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { CurrencyInput } from "@/components/ui/currency-input";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Textarea } from "@/components/ui/textarea";
import { api, ApiError } from "@/lib/api";
import { useAuth } from "@/lib/auth-context";
import { formatBRL, formatNumber } from "@/lib/format";
import { isStockRole } from "@/lib/permissions";
import type { PaginationMeta, Product } from "@/lib/types";
import { refreshDashboard, refreshProducts } from "@/lib/swr-helpers";
import { cn } from "@/lib/utils";

interface ProductForm {
  name: string;
  sku: string;
  barcode: string;
  category: string;
  unit: string;
  description: string;
  priceCents: number;
  costCents: number;
  stock: number;
  minStock: number;
  active: boolean;
}

const emptyForm: ProductForm = {
  name: "",
  sku: "",
  barcode: "",
  category: "",
  unit: "UN",
  description: "",
  priceCents: 0,
  costCents: 0,
  stock: 0,
  minStock: 0,
  active: true,
};

export default function ProductsPage() {
  const { user } = useAuth();
  const canManage = isStockRole(user?.role);

  const [query, setQuery] = useState("");
  const [debounced, setDebounced] = useState("");
  const [activeFilter, setActiveFilter] = useState("all");
  const [lowStock, setLowStock] = useState(false);
  const [page, setPage] = useState(1);

  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<Product | null>(null);
  const [form, setForm] = useState<ProductForm>(emptyForm);
  const [saving, setSaving] = useState(false);

  const [stockProduct, setStockProduct] = useState<Product | null>(null);
  const [stockType, setStockType] = useState<"ENTRADA" | "SAIDA" | "AJUSTE">("ENTRADA");
  const [stockQuantity, setStockQuantity] = useState(0);
  const [stockReason, setStockReason] = useState("");
  const [adjusting, setAdjusting] = useState(false);

  useEffect(() => {
    const timer = setTimeout(() => setDebounced(query.trim()), 280);
    return () => clearTimeout(timer);
  }, [query]);

  const key = useMemo(() => {
    const params = new URLSearchParams({
      active: activeFilter,
      page: String(page),
      pageSize: "10",
    });
    if (debounced) params.set("q", debounced);
    if (lowStock) params.set("lowStock", "true");
    return `/products?${params.toString()}`;
  }, [debounced, activeFilter, lowStock, page]);

  const { data, error, isLoading, mutate } = useSWR<{ data: Product[]; meta?: PaginationMeta }>(
    key,
    (path: string) => api.getWithMeta<Product[]>(path),
  );

  const products = data?.data ?? [];
  const totalPages = Math.max(1, Math.ceil((data?.meta?.total ?? 0) / 10));

  function openCreate() {
    setEditing(null);
    setForm(emptyForm);
    setFormOpen(true);
  }

  function openEdit(product: Product) {
    setEditing(product);
    setForm({
      name: product.name,
      sku: product.sku,
      barcode: product.barcode ?? "",
      category: product.category ?? "",
      unit: product.unit,
      description: product.description ?? "",
      priceCents: product.priceCents,
      costCents: product.costCents,
      stock: product.stock,
      minStock: product.minStock,
      active: product.active,
    });
    setFormOpen(true);
  }

  async function saveProduct(event: React.FormEvent) {
    event.preventDefault();
    if (form.name.trim().length < 2) {
      toast.error("Informe o nome do produto.");
      return;
    }
    if (!form.sku.trim()) {
      toast.error("Informe o código interno (SKU).");
      return;
    }
    setSaving(true);
    try {
      const payload = {
        name: form.name.trim(),
        sku: form.sku.trim(),
        barcode: form.barcode.trim() || null,
        category: form.category.trim() || null,
        unit: form.unit.trim() || "UN",
        description: form.description.trim() || null,
        priceCents: form.priceCents,
        costCents: form.costCents,
        minStock: form.minStock,
        active: form.active,
      };
      if (editing) {
        await api.patch(`/products/${editing.id}`, payload);
        toast.success("Produto atualizado.");
      } else {
        await api.post("/products", { ...payload, stock: form.stock });
        toast.success("Produto cadastrado.");
      }
      await Promise.all([mutate(), refreshProducts(), refreshDashboard()]);
      setFormOpen(false);
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : "Não foi possível salvar o produto.");
    } finally {
      setSaving(false);
    }
  }

  async function adjustStock(event: React.FormEvent) {
    event.preventDefault();
    if (!stockProduct) return;
    if (stockReason.trim().length < 3) {
      toast.error("Informe o motivo do ajuste.");
      return;
    }
    if (stockType !== "AJUSTE" && stockQuantity <= 0) {
      toast.error("Informe uma quantidade maior que zero.");
      return;
    }
    setAdjusting(true);
    try {
      await api.post(`/products/${stockProduct.id}/stock`, {
        type: stockType,
        quantity: stockQuantity,
        reason: stockReason.trim(),
      });
      toast.success("Estoque ajustado.");
      await Promise.all([mutate(), refreshProducts(), refreshDashboard()]);
      setStockProduct(null);
      setStockReason("");
      setStockQuantity(0);
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : "Não foi possível ajustar o estoque.");
    } finally {
      setAdjusting(false);
    }
  }

  return (
    <div className="space-y-5">
      <PageHeader
        title="Produtos"
        description="Catálogo, preços, custos e controle de estoque."
        actions={
          <>
            <Button variant="outline" onClick={() => void mutate()}>
              <RefreshCw className="size-4" /> Atualizar
            </Button>
            {canManage ? (
              <>
                <Button asChild variant="outline">
                  <Link href="/produtos/importar">
                    <Upload className="size-4" /> Importar CSV
                  </Link>
                </Button>
                <Button onClick={openCreate}>
                  <Plus className="size-4" /> Novo produto
                </Button>
              </>
            ) : null}
          </>
        }
      />

      <Card>
        <CardHeader className="gap-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <CardTitle>Catálogo</CardTitle>
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
                <Input
                  value={query}
                  onChange={(event) => {
                    setQuery(event.target.value);
                    setPage(1);
                  }}
                  placeholder="Nome, SKU ou código de barras"
                  className="w-64 pl-9"
                />
              </div>
              <Select
                value={activeFilter}
                onValueChange={(value) => {
                  setActiveFilter(value);
                  setPage(1);
                }}
              >
                <SelectTrigger className="w-36">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Todos</SelectItem>
                  <SelectItem value="true">Ativos</SelectItem>
                  <SelectItem value="false">Inativos</SelectItem>
                </SelectContent>
              </Select>
              <button
                type="button"
                onClick={() => {
                  setLowStock((value) => !value);
                  setPage(1);
                }}
                className={cn(
                  "inline-flex h-10 items-center gap-2 rounded-xl border px-3 text-xs font-semibold transition",
                  lowStock
                    ? "border-amber-300 bg-amber-50 text-amber-700"
                    : "border-border bg-card text-muted-foreground hover:bg-muted",
                )}
              >
                <SlidersHorizontal className="size-3.5" /> Estoque baixo
              </button>
            </div>
          </div>
        </CardHeader>

        <CardContent className="px-0 pb-0">
          {error instanceof ApiError ? (
            <div className="px-5 pb-5 text-sm text-red-600">{error.message}</div>
          ) : null}

          {isLoading ? (
            <div className="flex items-center gap-2 px-5 py-10 text-sm text-muted-foreground">
              <Loader2 className="size-4 animate-spin" /> Carregando produtos...
            </div>
          ) : products.length === 0 ? (
            <div className="flex flex-col items-center justify-center px-5 py-14 text-center">
              <Boxes className="size-9 text-muted-foreground/40" />
              <p className="mt-3 font-medium">Nenhum produto encontrado</p>
              <p className="text-sm text-muted-foreground">
                Cadastre o primeiro produto para começar a vender.
              </p>
              {canManage ? (
                <Button className="mt-4" onClick={openCreate}>
                  <Plus className="size-4" /> Cadastrar produto
                </Button>
              ) : null}
            </div>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="pl-5">Produto</TableHead>
                  <TableHead>Códigos</TableHead>
                  <TableHead className="text-right">Preço</TableHead>
                  <TableHead className="text-right">Custo</TableHead>
                  <TableHead className="text-right">Margem</TableHead>
                  <TableHead className="text-right">Estoque</TableHead>
                  <TableHead>Status</TableHead>
                  {canManage ? <TableHead className="pr-5 text-right">Ações</TableHead> : null}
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
                        <div className="flex items-center gap-3">
                          <div className="flex size-9 items-center justify-center rounded-lg bg-muted text-muted-foreground">
                            <Package className="size-4" />
                          </div>
                          <div className="min-w-0">
                            <p className="max-w-[240px] truncate font-medium">{product.name}</p>
                            <p className="text-[11px] text-muted-foreground">
                              {product.category ?? "Sem categoria"} · {product.unit} · mínimo{" "}
                              {formatNumber(product.minStock)}
                            </p>
                          </div>
                        </div>
                      </TableCell>
                      <TableCell className="text-xs text-muted-foreground">
                        <p className="font-mono">{product.sku}</p>
                        <p className="font-mono">{product.barcode ?? "sem código"}</p>
                      </TableCell>
                      <TableCell className="text-right font-semibold tabular-nums">
                        {formatBRL(product.priceCents)}
                      </TableCell>
                      <TableCell className="text-right tabular-nums text-muted-foreground">
                        {formatBRL(product.costCents)}
                        <p className="text-[10px] text-muted-foreground/70">
                          último {formatBRL(product.lastCostCents)}
                        </p>
                      </TableCell>
                      <TableCell className="text-right tabular-nums">
                        <span
                          className={cn(
                            "font-semibold",
                            margin >= 30 ? "text-emerald-600" : margin >= 15 ? "text-amber-600" : "text-red-600",
                          )}
                        >
                          {margin.toFixed(1)}%
                        </span>
                      </TableCell>
                      <TableCell className="text-right">
                        <div className="flex flex-col items-end gap-1">
                          <span
                            className={cn(
                              "font-bold tabular-nums",
                              product.stock === 0
                                ? "text-red-600"
                                : low
                                  ? "text-amber-600"
                                  : "text-foreground",
                            )}
                          >
                            {formatNumber(product.stock)}
                          </span>
                          {low ? (
                            <Badge variant={product.stock === 0 ? "danger" : "warning"}>
                              <AlertTriangle className="size-3" />
                              {product.stock === 0 ? "Sem estoque" : "Reposição"}
                            </Badge>
                          ) : null}
                        </div>
                      </TableCell>
                      <TableCell>
                        <Badge variant={product.active ? "success" : "secondary"}>
                          {product.active ? "Ativo" : "Inativo"}
                        </Badge>
                      </TableCell>
                      {canManage ? (
                        <TableCell className="pr-5">
                          <div className="flex justify-end gap-1">
                            <Button
                              variant="ghost"
                              size="icon-sm"
                              title="Ajustar estoque"
                              onClick={() => {
                                setStockProduct(product);
                                setStockType("ENTRADA");
                                setStockQuantity(0);
                                setStockReason("");
                              }}
                            >
                              <Boxes className="size-4" />
                            </Button>
                            <Button
                              variant="ghost"
                              size="icon-sm"
                              title="Editar produto"
                              onClick={() => openEdit(product)}
                            >
                              <Pencil className="size-4" />
                            </Button>
                          </div>
                        </TableCell>
                      ) : null}
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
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

      <Dialog open={formOpen} onOpenChange={setFormOpen}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>{editing ? "Editar produto" : "Novo produto"}</DialogTitle>
            <DialogDescription>
              {editing
                ? "Alterações de preço e custo valem para as próximas vendas."
                : "Cadastre o produto com preço de venda e custo para calcular o lucro."}
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={saveProduct} className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-2 sm:col-span-2">
                <Label htmlFor="product-name">Nome</Label>
                <Input
                  id="product-name"
                  value={form.name}
                  onChange={(event) => setForm((current) => ({ ...current, name: event.target.value }))}
                  placeholder="Ex.: Arroz Branco 5kg"
                  autoFocus
                  required
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="product-sku">Código interno (SKU)</Label>
                <Input
                  id="product-sku"
                  value={form.sku}
                  onChange={(event) => setForm((current) => ({ ...current, sku: event.target.value }))}
                  placeholder="ARR001"
                  required
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="product-barcode">Código de barras</Label>
                <Input
                  id="product-barcode"
                  value={form.barcode}
                  onChange={(event) =>
                    setForm((current) => ({ ...current, barcode: event.target.value }))
                  }
                  placeholder="Opcional"
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="product-category">Categoria</Label>
                <Input
                  id="product-category"
                  value={form.category}
                  onChange={(event) =>
                    setForm((current) => ({ ...current, category: event.target.value }))
                  }
                  placeholder="Ex.: Bebidas"
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="product-price">Preço de venda</Label>
                <CurrencyInput
                  id="product-price"
                  value={form.priceCents}
                  onValueChange={(value) => setForm((current) => ({ ...current, priceCents: value }))}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="product-cost">Custo</Label>
                <CurrencyInput
                  id="product-cost"
                  value={form.costCents}
                  onValueChange={(value) => setForm((current) => ({ ...current, costCents: value }))}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="product-unit">Unidade</Label>
                <Input
                  id="product-unit"
                  value={form.unit}
                  onChange={(event) => setForm((current) => ({ ...current, unit: event.target.value }))}
                  placeholder="UN"
                  maxLength={10}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="product-min">Estoque mínimo</Label>
                <Input
                  id="product-min"
                  type="number"
                  min={0}
                  step={0.001}
                  value={form.minStock}
                  onChange={(event) =>
                    setForm((current) => ({
                      ...current,
                      minStock: Math.max(0, Number(event.target.value) || 0),
                    }))
                  }
                />
              </div>
              {!editing ? (
                <div className="space-y-2">
                  <Label htmlFor="product-stock">Estoque inicial</Label>
                  <Input
                    id="product-stock"
                    type="number"
                    min={0}
                    step={0.001}
                    value={form.stock}
                    onChange={(event) =>
                      setForm((current) => ({
                        ...current,
                        stock: Math.max(0, Number(event.target.value) || 0),
                      }))
                    }
                  />
                </div>
              ) : null}
              <div className="space-y-2 sm:col-span-2">
                <Label htmlFor="product-description">Descrição (opcional)</Label>
                <Textarea
                  id="product-description"
                  value={form.description}
                  onChange={(event) =>
                    setForm((current) => ({ ...current, description: event.target.value }))
                  }
                  rows={2}
                  maxLength={500}
                />
              </div>
            </div>

            <button
              type="button"
              onClick={() => setForm((current) => ({ ...current, active: !current.active }))}
              className="flex w-full items-center justify-between rounded-xl border border-border px-3 py-2.5 text-sm"
            >
              <span>
                <span className="font-medium">Produto ativo</span>
                <span className="ml-2 text-muted-foreground">
                  Produtos inativos não aparecem no PDV.
                </span>
              </span>
              <span
                className={cn(
                  "flex size-6 items-center justify-center rounded-md border",
                  form.active
                    ? "border-emerald-500 bg-emerald-500 text-white"
                    : "border-border bg-card text-transparent",
                )}
              >
                <Check className="size-4" />
              </span>
            </button>

            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setFormOpen(false)}>
                Cancelar
              </Button>
              <Button type="submit" disabled={saving}>
                {saving ? <Loader2 className="size-4 animate-spin" /> : null}
                {editing ? "Salvar alterações" : "Cadastrar produto"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog
        open={Boolean(stockProduct)}
        onOpenChange={(open) => (!open ? setStockProduct(null) : undefined)}
      >
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Ajustar estoque</DialogTitle>
            <DialogDescription>
              {stockProduct?.name} · saldo atual: {stockProduct?.stock}
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={adjustStock} className="space-y-4">
            <div className="grid grid-cols-3 gap-2">
              {(
                [
                  { type: "ENTRADA", label: "Entrada" },
                  { type: "SAIDA", label: "Saída" },
                  { type: "AJUSTE", label: "Ajuste" },
                ] as const
              ).map((option) => (
                <button
                  key={option.type}
                  type="button"
                  onClick={() => setStockType(option.type)}
                  className={cn(
                    "rounded-xl border px-2 py-2 text-xs font-semibold transition",
                    stockType === option.type
                      ? "border-emerald-300 bg-emerald-50 text-emerald-700"
                      : "border-border hover:bg-muted",
                  )}
                >
                  {option.label}
                </button>
              ))}
            </div>
            <div className="space-y-2">
              <Label htmlFor="stock-quantity">
                {stockType === "AJUSTE" ? "Novo saldo" : "Quantidade"}
              </Label>
              <Input
                id="stock-quantity"
                type="number"
                min={0}
                step={0.001}
                value={stockQuantity}
                onChange={(event) => setStockQuantity(Math.max(0, Number(event.target.value) || 0))}
                autoFocus
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="stock-reason">Motivo</Label>
              <Input
                id="stock-reason"
                value={stockReason}
                onChange={(event) => setStockReason(event.target.value)}
                placeholder="Ex.: compra de fornecedor, perda, inventário"
                maxLength={200}
              />
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setStockProduct(null)}>
                Cancelar
              </Button>
              <Button type="submit" disabled={adjusting}>
                {adjusting ? <Loader2 className="size-4 animate-spin" /> : null}
                Confirmar ajuste
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
