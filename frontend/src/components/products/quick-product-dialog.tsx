"use client";

import { useState } from "react";
import { Loader2, PackagePlus } from "lucide-react";
import { toast } from "sonner";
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
import { api, ApiError } from "@/lib/api";
import { refreshProducts } from "@/lib/swr-helpers";
import type { Product } from "@/lib/types";

interface QuickProductDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  initialCostCents?: number;
  onCreated: (product: Product) => void;
}

export function QuickProductDialog({
  open,
  onOpenChange,
  initialCostCents = 0,
  onCreated,
}: QuickProductDialogProps) {
  const [name, setName] = useState("");
  const [sku, setSku] = useState("");
  const [barcode, setBarcode] = useState("");
  const [category, setCategory] = useState("");
  const [unit, setUnit] = useState("UN");
  const [priceCents, setPriceCents] = useState(0);
  const [costCents, setCostCents] = useState(initialCostCents);
  const [minStock, setMinStock] = useState(0);
  const [saving, setSaving] = useState(false);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (name.trim().length < 2) {
      toast.error("Informe o nome do produto.");
      return;
    }
    if (!sku.trim()) {
      toast.error("Informe o código interno (SKU).");
      return;
    }
    setSaving(true);
    try {
      const product = await api.post<Product>("/products", {
        name: name.trim(),
        sku: sku.trim(),
        barcode: barcode.trim() || null,
        category: category.trim() || null,
        unit: unit.trim() || "UN",
        priceCents,
        costCents,
        stock: 0,
        minStock,
        active: true,
      });
      toast.success("Produto cadastrado. Adicione a quantidade na nota.");
      await refreshProducts();
      onCreated(product);
      onOpenChange(false);
    } catch (error) {
      toast.error(
        error instanceof ApiError ? error.message : "Não foi possível cadastrar o produto.",
      );
    } finally {
      setSaving(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <div className="mb-1 flex size-10 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600">
            <PackagePlus className="size-5" />
          </div>
          <DialogTitle>Cadastrar produto na hora</DialogTitle>
          <DialogDescription>
            O estoque inicial fica zero; a entrada será feita ao confirmar a nota.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={submit} className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="quick-product-name">Nome</Label>
            <Input
              id="quick-product-name"
              value={name}
              onChange={(event) => setName(event.target.value)}
              autoFocus
              required
              placeholder="Ex.: Café Torrado 500g"
            />
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="quick-product-sku">Código interno</Label>
              <Input
                id="quick-product-sku"
                value={sku}
                onChange={(event) => setSku(event.target.value)}
                required
                placeholder="CAF001"
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="quick-product-barcode">Código de barras</Label>
              <Input
                id="quick-product-barcode"
                value={barcode}
                onChange={(event) => setBarcode(event.target.value)}
                placeholder="Opcional"
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="quick-product-category">Categoria</Label>
              <Input
                id="quick-product-category"
                value={category}
                onChange={(event) => setCategory(event.target.value)}
                placeholder="Ex.: Bebidas"
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="quick-product-price">Preço de venda</Label>
              <CurrencyInput id="quick-product-price" value={priceCents} onValueChange={setPriceCents} />
            </div>
            <div className="space-y-2">
              <Label htmlFor="quick-product-cost">Custo unitário</Label>
              <CurrencyInput id="quick-product-cost" value={costCents} onValueChange={setCostCents} />
            </div>
            <div className="space-y-2">
              <Label htmlFor="quick-product-unit">Unidade</Label>
              <Input
                id="quick-product-unit"
                value={unit}
                onChange={(event) => setUnit(event.target.value)}
                maxLength={10}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="quick-product-min">Estoque mínimo</Label>
              <Input
                id="quick-product-min"
                type="number"
                min={0}
                value={minStock}
                onChange={(event) => setMinStock(Math.max(0, Number(event.target.value) || 0))}
              />
            </div>
          </div>

          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancelar
            </Button>
            <Button type="submit" disabled={saving}>
              {saving ? <Loader2 className="size-4 animate-spin" /> : null}
              Cadastrar produto
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
