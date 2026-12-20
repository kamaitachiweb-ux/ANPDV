"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import useSWR from "swr";
import {
  ArrowLeft,
  CheckCircle2,
  Loader2,
  Package,
  Plus,
  Save,
  Search,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";
import { SupplierFormDialog } from "@/components/suppliers/supplier-form-dialog";
import { QuickProductDialog } from "@/components/products/quick-product-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { CurrencyInput } from "@/components/ui/currency-input";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { api, ApiError } from "@/lib/api";
import {
  dateInputToISO,
  formatBRL,
  formatDocument,
  formatQuantity,
  todayISO,
  toDateInput,
} from "@/lib/format";
import { lineTotalCents } from "@/lib/pos";
import type { Product, Purchase, Supplier } from "@/lib/types";
import {
  refreshDashboard,
  refreshProducts,
  refreshPurchases,
  refreshStockMovements,
  refreshSuppliers,
} from "@/lib/swr-helpers";

interface EditorItem {
  productId: string;
  productName: string;
  sku: string;
  quantity: number;
  unitCostCents: number;
}

interface PurchaseEditorProps {
  initial?: Purchase | null;
}

export function PurchaseEditor({ initial }: PurchaseEditorProps) {
  const router = useRouter();

  const [supplierId, setSupplierId] = useState(initial?.supplierId ?? "");
  const [number, setNumber] = useState(initial?.number ?? "");
  const [serie, setSerie] = useState(initial?.serie ?? "");
  const [issueDate, setIssueDate] = useState(
    initial ? toDateInput(initial.issueDate) : todayISO(),
  );
  const [entryDate, setEntryDate] = useState(
    initial ? toDateInput(initial.entryDate) : todayISO(),
  );
  const [dueDate, setDueDate] = useState(initial?.dueDate ? toDateInput(initial.dueDate) : "");
  const [freightCents, setFreightCents] = useState(initial?.freightCents ?? 0);
  const [discountCents, setDiscountCents] = useState(initial?.discountCents ?? 0);
  const [notes, setNotes] = useState(initial?.notes ?? "");
  const [items, setItems] = useState<EditorItem[]>(
    initial?.items.map((item) => ({
      productId: item.productId,
      productName: item.productName,
      sku: item.product?.sku ?? "",
      quantity: item.quantity,
      unitCostCents: item.unitCostCents,
    })) ?? [],
  );

  const [query, setQuery] = useState("");
  const [debounced, setDebounced] = useState("");
  const [searchOpen, setSearchOpen] = useState(false);
  const [supplierDialog, setSupplierDialog] = useState(false);
  const [productDialog, setProductDialog] = useState(false);
  const [saving, setSaving] = useState(false);
  const [savingAction, setSavingAction] = useState<"draft" | "confirm" | null>(null);

  useEffect(() => {
    const timer = setTimeout(() => setDebounced(query.trim()), 220);
    return () => clearTimeout(timer);
  }, [query]);

  const { data: suppliers, mutate: mutateSuppliers } = useSWR<Supplier[]>(
    "/suppliers?active=true&pageSize=100",
    (path: string) => api.get<Supplier[]>(path),
  );

  const searchKey =
    debounced.length > 0
      ? `/products?q=${encodeURIComponent(debounced)}&active=true&pageSize=10`
      : null;
  const { data: results, isLoading: searching } = useSWR<Product[]>(
    searchKey,
    (path: string) => api.get<Product[]>(path),
  );

  const supplierOptions = useMemo(() => {
    const list = [...(suppliers ?? [])];
    if (initial && !list.some((supplier) => supplier.id === initial.supplierId)) {
      list.unshift(initial.supplier);
    }
    return list;
  }, [suppliers, initial]);

  const subtotalCents = items.reduce(
    (acc, item) => acc + lineTotalCents(item.unitCostCents, item.quantity),
    0,
  );
  const totalCents = subtotalCents + freightCents - discountCents;
  const discountInvalid = discountCents > subtotalCents + freightCents;

  function addProduct(product: Product) {
    setItems((current) => {
      const existing = current.find((item) => item.productId === product.id);
      if (existing) {
        return current.map((item) =>
          item.productId === product.id
            ? { ...item, quantity: item.quantity + 1 }
            : item,
        );
      }
      return [
        ...current,
        {
          productId: product.id,
          productName: product.name,
          sku: product.sku,
          quantity: 1,
          unitCostCents: product.lastCostCents || product.costCents,
        },
      ];
    });
    setQuery("");
    setDebounced("");
    setSearchOpen(false);
  }

  function updateItem(productId: string, patch: Partial<EditorItem>) {
    setItems((current) =>
      current.map((item) => (item.productId === productId ? { ...item, ...patch } : item)),
    );
  }

  function removeItem(productId: string) {
    setItems((current) => current.filter((item) => item.productId !== productId));
  }

  async function save(confirmAfter: boolean) {
    if (!supplierId) {
      toast.error("Selecione o fornecedor.");
      return;
    }
    if (!number.trim()) {
      toast.error("Informe o número da nota.");
      return;
    }
    if (!issueDate) {
      toast.error("Informe a data de emissão.");
      return;
    }
    if (items.length === 0) {
      toast.error("Adicione ao menos um produto à nota.");
      return;
    }
    if (items.some((item) => item.quantity <= 0)) {
      toast.error("Todas as quantidades devem ser maiores que zero.");
      return;
    }
    if (discountInvalid) {
      toast.error("O desconto não pode ser maior que os produtos mais o frete.");
      return;
    }

    setSaving(true);
    setSavingAction(confirmAfter ? "confirm" : "draft");
    try {
      const payload = {
        supplierId,
        number: number.trim(),
        serie: serie.trim(),
        issueDate: dateInputToISO(issueDate) ?? new Date().toISOString(),
        entryDate: dateInputToISO(entryDate),
        dueDate: dateInputToISO(dueDate) ?? null,
        freightCents,
        discountCents,
        notes: notes.trim() || null,
        items: items.map((item) => ({
          productId: item.productId,
          quantity: item.quantity,
          unitCostCents: item.unitCostCents,
        })),
      };

      const saved = initial
        ? await api.put<Purchase>(`/purchases/${initial.id}`, payload)
        : await api.post<Purchase>("/purchases", payload);

      if (confirmAfter) {
        await api.post(`/purchases/${saved.id}/confirm`);
        toast.success("Nota confirmada e estoque atualizado.");
      } else {
        toast.success("Rascunho salvo. O estoque ainda não foi alterado.");
      }

      await Promise.all([
        refreshPurchases(),
        refreshStockMovements(),
        refreshProducts(),
        refreshDashboard(),
        refreshSuppliers(),
      ]);
      router.push(`/compras/${saved.id}`);
    } catch (error) {
      toast.error(
        error instanceof ApiError ? error.message : "Não foi possível salvar a nota.",
      );
    } finally {
      setSaving(false);
      setSavingAction(null);
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <Button asChild variant="ghost" size="sm" className="-ml-2 mb-1 text-muted-foreground">
            <Link href="/compras">
              <ArrowLeft className="size-4" /> Notas de compra
            </Link>
          </Button>
          <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">
            {initial ? `Editar nota ${initial.number}` : "Nova entrada de nota"}
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Salve como rascunho e confirme depois. Somente a confirmação movimenta o estoque.
          </p>
        </div>
        <Badge variant={initial ? "warning" : "secondary"} className="h-8 px-3">
          {initial ? "Rascunho em edição" : "Nova nota"}
        </Badge>
      </div>

      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_360px]">
        <div className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle>Dados da nota</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="space-y-2">
                <Label>Fornecedor</Label>
                <div className="flex gap-2">
                  <Select
                    value={supplierId || undefined}
                    onValueChange={setSupplierId}
                  >
                    <SelectTrigger className="flex-1">
                      <SelectValue placeholder="Selecione o fornecedor" />
                    </SelectTrigger>
                    <SelectContent>
                      {supplierOptions.map((supplier) => (
                        <SelectItem key={supplier.id} value={supplier.id}>
                          {supplier.name}
                          {supplier.document ? ` · ${formatDocument(supplier.document)}` : ""}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => setSupplierDialog(true)}
                  >
                    <Plus className="size-4" /> Novo
                  </Button>
                </div>
                {supplierOptions.length === 0 ? (
                  <p className="text-xs text-amber-600">
                    Nenhum fornecedor ativo. Cadastre um para continuar.
                  </p>
                ) : null}
              </div>

              <div className="grid gap-3 sm:grid-cols-3">
                <div className="space-y-2">
                  <Label htmlFor="purchase-number">Número da nota</Label>
                  <Input
                    id="purchase-number"
                    value={number}
                    onChange={(event) => setNumber(event.target.value)}
                    placeholder="000123"
                    required
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="purchase-serie">Série</Label>
                  <Input
                    id="purchase-serie"
                    value={serie}
                    onChange={(event) => setSerie(event.target.value)}
                    placeholder="1"
                    maxLength={20}
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="purchase-due">Vencimento</Label>
                  <Input
                    id="purchase-due"
                    type="date"
                    value={dueDate}
                    onChange={(event) => setDueDate(event.target.value)}
                  />
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-2">
                  <Label htmlFor="purchase-issue">Data de emissão</Label>
                  <Input
                    id="purchase-issue"
                    type="date"
                    value={issueDate}
                    onChange={(event) => setIssueDate(event.target.value)}
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="purchase-entry">Data de entrada</Label>
                  <Input
                    id="purchase-entry"
                    type="date"
                    value={entryDate}
                    onChange={(event) => setEntryDate(event.target.value)}
                  />
                </div>
              </div>

              <div className="space-y-2">
                <Label htmlFor="purchase-notes">Observações</Label>
                <Textarea
                  id="purchase-notes"
                  value={notes}
                  onChange={(event) => setNotes(event.target.value)}
                  rows={2}
                  maxLength={1000}
                  placeholder="Condições, frete, conferência etc."
                />
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex-row flex-wrap items-center justify-between gap-2">
              <div>
                <CardTitle>Itens da nota</CardTitle>
                <p className="text-sm text-muted-foreground">
                  {items.length} produto(s) ·{" "}
                  {formatQuantity(items.reduce((acc, item) => acc + item.quantity, 0))}{" "}
                  unidade(s)
                </p>
              </div>
              <Button type="button" variant="outline" size="sm" onClick={() => setProductDialog(true)}>
                <Plus className="size-4" /> Produto novo
              </Button>
            </CardHeader>
            <CardContent className="space-y-3">
              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
                <Input
                  value={query}
                  onChange={(event) => {
                    setQuery(event.target.value);
                    setSearchOpen(true);
                  }}
                  onFocus={() => setSearchOpen(true)}
                  onBlur={() => window.setTimeout(() => setSearchOpen(false), 150)}
                  placeholder="Buscar produto por nome, SKU ou código de barras..."
                  className="h-11 pl-9 pr-10"
                  autoComplete="off"
                />
                {searching ? (
                  <Loader2 className="absolute right-3 top-1/2 size-4 -translate-y-1/2 animate-spin text-muted-foreground" />
                ) : null}
                {searchOpen && debounced.length > 0 ? (
                  <div className="absolute inset-x-0 top-[calc(100%+6px)] z-30 overflow-hidden rounded-xl border border-border bg-card shadow-xl">
                    {results && results.length > 0 ? (
                      <div className="max-h-64 overflow-y-auto p-1">
                        {results.map((product) => (
                          <button
                            key={product.id}
                            type="button"
                            onMouseDown={(event) => event.preventDefault()}
                            onClick={() => addProduct(product)}
                            className="flex w-full items-center gap-3 rounded-lg px-3 py-2 text-left transition hover:bg-muted"
                          >
                            <div className="flex size-8 items-center justify-center rounded-lg bg-muted text-muted-foreground">
                              <Package className="size-3.5" />
                            </div>
                            <div className="min-w-0 flex-1">
                              <p className="truncate text-sm font-medium">{product.name}</p>
                              <p className="text-[11px] text-muted-foreground">
                                {product.sku} · estoque {product.stock}
                              </p>
                            </div>
                            <span className="text-xs font-semibold tabular-nums">
                              {formatBRL(product.lastCostCents || product.costCents)}
                            </span>
                            <Plus className="size-4 text-emerald-600" />
                          </button>
                        ))}
                      </div>
                    ) : !searching && results ? (
                      <p className="px-3 py-4 text-xs text-muted-foreground">
                        Nenhum produto encontrado. Use &quot;Produto novo&quot; para cadastrar.
                      </p>
                    ) : null}
                  </div>
                ) : null}
              </div>

              {items.length === 0 ? (
                <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-border py-10 text-center">
                  <Package className="size-8 text-muted-foreground/40" />
                  <p className="mt-2 text-sm font-medium">Nenhum item na nota</p>
                  <p className="text-xs text-muted-foreground">
                    Busque um produto acima para adicionar quantidade e custo.
                  </p>
                </div>
              ) : (
                <div className="space-y-2">
                  {items.map((item) => (
                    <div
                      key={item.productId}
                      className="rounded-xl border border-border p-3"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="truncate text-sm font-semibold">{item.productName}</p>
                          <p className="text-[11px] text-muted-foreground">{item.sku}</p>
                        </div>
                        <button
                          type="button"
                          onClick={() => removeItem(item.productId)}
                          className="rounded-lg p-1.5 text-muted-foreground transition hover:bg-red-50 hover:text-red-600"
                          aria-label={`Remover ${item.productName}`}
                        >
                          <Trash2 className="size-4" />
                        </button>
                      </div>
                      <div className="mt-3 grid gap-2 sm:grid-cols-[110px_1fr_130px] sm:items-end">
                        <div className="space-y-1">
                          <Label className="text-[10px] text-muted-foreground">Quantidade</Label>
                          <Input
                            type="number"
                            min={0.001}
                            step={0.001}
                            value={item.quantity}
                            onChange={(event) =>
                              updateItem(item.productId, {
                                quantity: Math.max(0.001, Number(event.target.value) || 0.001),
                              })
                            }
                            className="h-9"
                          />
                        </div>
                        <div className="space-y-1">
                          <Label className="text-[10px] text-muted-foreground">
                            Custo unitário
                          </Label>
                          <CurrencyInput
                            value={item.unitCostCents}
                            onValueChange={(value) =>
                              updateItem(item.productId, { unitCostCents: value })
                            }
                            className="h-9"
                          />
                        </div>
                        <div className="text-right">
                          <p className="text-[10px] text-muted-foreground">Total do item</p>
                          <p className="text-base font-bold tabular-nums">
                            {formatBRL(lineTotalCents(item.unitCostCents, item.quantity))}
                          </p>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </div>

        <aside>
          <div className="sticky top-6 space-y-4">
            <Card>
              <CardHeader>
                <CardTitle>Totais</CardTitle>
              </CardHeader>
              <CardContent className="space-y-3">
                <div className="space-y-2">
                  <Label>Frete</Label>
                  <CurrencyInput value={freightCents} onValueChange={setFreightCents} />
                </div>
                <div className="space-y-2">
                  <Label>Desconto</Label>
                  <CurrencyInput value={discountCents} onValueChange={setDiscountCents} />
                </div>
                <div className="space-y-2 border-t border-border pt-3 text-sm">
                  <div className="flex justify-between text-muted-foreground">
                    <span>Produtos</span>
                    <span className="tabular-nums">{formatBRL(subtotalCents)}</span>
                  </div>
                  <div className="flex justify-between text-muted-foreground">
                    <span>Frete</span>
                    <span className="tabular-nums">+{formatBRL(freightCents)}</span>
                  </div>
                  <div className="flex justify-between text-muted-foreground">
                    <span>Desconto</span>
                    <span className="tabular-nums">-{formatBRL(discountCents)}</span>
                  </div>
                  <div className="flex items-baseline justify-between border-t border-border pt-2">
                    <span className="font-semibold">Total da nota</span>
                    <span className="text-2xl font-bold tabular-nums">
                      {formatBRL(Math.max(0, totalCents))}
                    </span>
                  </div>
                  {discountInvalid ? (
                    <p className="rounded-md bg-red-50 px-2 py-1.5 text-[11px] text-red-700">
                      Desconto maior que produtos + frete.
                    </p>
                  ) : null}
                </div>

                <div className="space-y-2 border-t border-border pt-3">
                  <Button
                    type="button"
                    className="w-full"
                    disabled={saving || items.length === 0}
                    onClick={() => void save(false)}
                  >
                    {saving && savingAction === "draft" ? (
                      <Loader2 className="size-4 animate-spin" />
                    ) : (
                      <Save className="size-4" />
                    )}
                    Salvar rascunho
                  </Button>
                  <Button
                    type="button"
                    variant="success"
                    className="w-full"
                    disabled={saving || items.length === 0}
                    onClick={() => void save(true)}
                  >
                    {saving && savingAction === "confirm" ? (
                      <Loader2 className="size-4 animate-spin" />
                    ) : (
                      <CheckCircle2 className="size-4" />
                    )}
                    Salvar e confirmar
                  </Button>
                  <Button asChild variant="ghost" className="w-full">
                    <Link href="/compras">Cancelar</Link>
                  </Button>
                </div>
              </CardContent>
            </Card>

            <div className="rounded-xl border border-sky-200 bg-sky-50 p-3 text-xs leading-relaxed text-sky-800">
              <strong>Como funciona:</strong> ao confirmar, o estoque aumenta, o custo médio
              ponderado é recalculado, o último custo é gravado e uma movimentação do tipo
              ENTRADA é criada com seu usuário.
            </div>
          </div>
        </aside>
      </div>

      <SupplierFormDialog
        key={supplierDialog ? "supplier-open" : "supplier-closed"}
        open={supplierDialog}
        onOpenChange={setSupplierDialog}
        onSaved={(supplier) => {
          setSupplierId(supplier.id);
          void mutateSuppliers();
        }}
      />
      <QuickProductDialog
        key={productDialog ? "product-open" : "product-closed"}
        open={productDialog}
        onOpenChange={setProductDialog}
        onCreated={addProduct}
      />
    </div>
  );
}
