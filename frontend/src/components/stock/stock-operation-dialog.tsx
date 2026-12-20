"use client";

import { useState } from "react";
import {
  ArrowDownToLine,
  ArrowUpFromLine,
  ClipboardCheck,
  Loader2,
} from "lucide-react";
import { toast } from "sonner";
import { ProductPicker } from "@/components/product-picker";
import { Button } from "@/components/ui/button";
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
import { api, ApiError } from "@/lib/api";
import { formatBRL, formatQuantity } from "@/lib/format";
import type { Product } from "@/lib/types";
import {
  refreshDashboard,
  refreshProducts,
  refreshStockMovements,
} from "@/lib/swr-helpers";
import { cn } from "@/lib/utils";

type Mode = "entry" | "exit" | "inventory";

interface StockOperationDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  mode: Mode;
}

const config = {
  entry: {
    title: "Entrada avulsa de mercadoria",
    description: "Entrada sem nota fiscal. Atualiza estoque, custo médio e último custo.",
    icon: ArrowUpFromLine,
    submit: "Registrar entrada",
  },
  exit: {
    title: "Baixa manual de mercadoria",
    description: "Perda, quebra, vencimento, uso interno ou devolução ao fornecedor.",
    icon: ArrowDownToLine,
    submit: "Registrar baixa",
  },
  inventory: {
    title: "Ajuste de inventário",
    description: "Informe a contagem real. A diferença será registrada como AJUSTE.",
    icon: ClipboardCheck,
    submit: "Confirmar inventário",
  },
} as const;

const exitReasons = [
  { value: "PERDA", label: "Perda" },
  { value: "QUEBRA", label: "Quebra" },
  { value: "VENCIMENTO", label: "Vencimento" },
  { value: "USO_INTERNO", label: "Uso interno" },
  { value: "DEVOLUCAO_FORNECEDOR", label: "Devolução ao fornecedor" },
  { value: "OUTRO", label: "Outro" },
];

export function StockOperationDialog({ open, onOpenChange, mode }: StockOperationDialogProps) {
  const [product, setProduct] = useState<Product | null>(null);
  const [quantity, setQuantity] = useState(1);
  const [unitCostCents, setUnitCostCents] = useState(0);
  const [countedStock, setCountedStock] = useState(0);
  const [reasonType, setReasonType] = useState("PERDA");
  const [reasonDetails, setReasonDetails] = useState("");
  const [saving, setSaving] = useState(false);

  const meta = config[mode];
  const Icon = meta.icon;
  const delta = product ? countedStock - product.stock : 0;

  function handleSelect(next: Product | null) {
    setProduct(next);
    if (next) {
      setUnitCostCents(next.lastCostCents || next.costCents);
      setCountedStock(next.stock);
    }
  }

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (!product) {
      toast.error("Selecione o produto.");
      return;
    }
    if (mode !== "inventory" && quantity <= 0) {
      toast.error("Informe uma quantidade maior que zero.");
      return;
    }
    if (mode === "exit" && reasonDetails.trim().length < 3) {
      toast.error("Descreva o motivo da baixa.");
      return;
    }
    if (mode !== "exit" && reasonDetails.trim().length < 3) {
      toast.error("Informe o motivo da movimentação.");
      return;
    }
    if (mode === "inventory" && countedStock < 0) {
      toast.error("Contagem inválida.");
      return;
    }

    setSaving(true);
    try {
      if (mode === "entry") {
        await api.post("/stock/entries", {
          productId: product.id,
          quantity,
          unitCostCents,
          reason: reasonDetails.trim(),
        });
        toast.success("Entrada registrada e custo médio atualizado.");
      } else if (mode === "exit") {
        const label = exitReasons.find((item) => item.value === reasonType)?.label ?? "Baixa";
        await api.post("/stock/exits", {
          productId: product.id,
          quantity,
          reason: `${label}: ${reasonDetails.trim()}`,
        });
        toast.success("Baixa registrada no estoque.");
      } else {
        const result = await api.post<{ changed: boolean }>("/stock/inventory", {
          productId: product.id,
          countedStock,
          reason: reasonDetails.trim(),
        });
        toast.success(
          result.changed
            ? `Inventário ajustado em ${delta > 0 ? "+" : ""}${delta} unidade(s).`
            : "Contagem igual ao estoque atual. Nenhum ajuste necessário.",
        );
      }
      await Promise.all([
        refreshStockMovements(),
        refreshProducts(),
        refreshDashboard(),
      ]);
      onOpenChange(false);
    } catch (error) {
      toast.error(error instanceof ApiError ? error.message : "Não foi possível registrar.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <div
            className={cn(
              "mb-1 flex size-10 items-center justify-center rounded-xl",
              mode === "exit"
                ? "bg-red-50 text-red-600"
                : mode === "inventory"
                  ? "bg-sky-50 text-sky-600"
                  : "bg-emerald-50 text-emerald-600",
            )}
          >
            <Icon className="size-5" />
          </div>
          <DialogTitle>{meta.title}</DialogTitle>
          <DialogDescription>{meta.description}</DialogDescription>
        </DialogHeader>

        <form onSubmit={submit} className="space-y-4">
          <div className="space-y-2">
            <Label>Produto</Label>
            <ProductPicker selected={product} onSelect={handleSelect} autoFocus />
          </div>

          {product ? (
            <div className="grid grid-cols-3 gap-2 rounded-xl bg-muted/50 p-3 text-center text-xs">
              <div>
                <p className="text-muted-foreground">Estoque atual</p>
                <p className="mt-0.5 text-base font-bold tabular-nums">{formatQuantity(product.stock)}</p>
              </div>
              <div>
                <p className="text-muted-foreground">Custo atual</p>
                <p className="mt-0.5 text-base font-bold tabular-nums">
                  {formatBRL(product.costCents)}
                </p>
              </div>
              <div>
                <p className="text-muted-foreground">Último custo</p>
                <p className="mt-0.5 text-base font-bold tabular-nums">
                  {formatBRL(product.lastCostCents)}
                </p>
              </div>
            </div>
          ) : null}

          {mode === "inventory" ? (
            <div className="space-y-2">
              <Label htmlFor="counted-stock">Contagem real</Label>
              <Input
                id="counted-stock"
                type="number"
                min={0}
                step={0.001}
                value={countedStock}
                onChange={(event) =>
                  setCountedStock(Math.max(0, Number(event.target.value) || 0))
                }
              />
              {product ? (
                <p
                  className={cn(
                    "text-xs font-medium",
                    delta === 0
                      ? "text-muted-foreground"
                      : delta > 0
                        ? "text-emerald-600"
                        : "text-red-600",
                  )}
                >
                  {delta === 0
                    ? "Sem diferença em relação ao sistema."
                    : `Diferença: ${delta > 0 ? "+" : ""}${formatQuantity(delta)} unidade(s).`}
                </p>
              ) : null}
            </div>
          ) : (
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="stock-quantity">Quantidade</Label>
                <Input
                  id="stock-quantity"
                  type="number"
                  min={0.001}
                  step={0.001}
                  value={quantity}
                  onChange={(event) =>
                    setQuantity(Math.max(0.001, Number(event.target.value) || 0.001))
                  }
                />
              </div>
              {mode === "entry" ? (
                <div className="space-y-2">
                  <Label htmlFor="stock-cost">Custo unitário</Label>
                  <CurrencyInput
                    id="stock-cost"
                    value={unitCostCents}
                    onValueChange={setUnitCostCents}
                  />
                </div>
              ) : (
                <div className="space-y-2">
                  <Label>Tipo de baixa</Label>
                  <Select value={reasonType} onValueChange={setReasonType}>
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {exitReasons.map((reason) => (
                        <SelectItem key={reason.value} value={reason.value}>
                          {reason.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              )}
            </div>
          )}

          <div className="space-y-2">
            <Label htmlFor="stock-reason">
              {mode === "exit" ? "Detalhes do motivo" : "Motivo / observação"}
            </Label>
            <Input
              id="stock-reason"
              value={reasonDetails}
              onChange={(event) => setReasonDetails(event.target.value)}
              placeholder={
                mode === "entry"
                  ? "Ex.: sobra de inventário do fornecedor"
                  : mode === "exit"
                    ? "Ex.: produto quebrado no transporte"
                    : "Ex.: contagem mensal"
              }
              maxLength={300}
            />
          </div>

          {product && mode !== "inventory" ? (
            <p className="rounded-lg bg-muted/60 px-3 py-2 text-xs text-muted-foreground">
              Novo saldo após a operação:{" "}
              <strong className="text-foreground">
                {formatQuantity(
                  mode === "entry" ? product.stock + quantity : product.stock - quantity,
                )}{" "}
                un.
              </strong>
            </p>
          ) : null}

          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancelar
            </Button>
            <Button type="submit" disabled={saving || !product}>
              {saving ? <Loader2 className="size-4 animate-spin" /> : null}
              {meta.submit}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
