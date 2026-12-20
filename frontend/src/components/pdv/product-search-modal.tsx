"use client";

import { useEffect, useState } from "react";
import useSWR from "swr";
import { Loader2, Package, Search } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { api } from "@/lib/api";
import { formatBRL, formatQuantity } from "@/lib/format";
import type { Product } from "@/lib/types";
import { cn } from "@/lib/utils";

interface ProductSearchModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  quantity: number;
  initialQuery?: string;
  onSelect: (product: Product) => void;
}

export function ProductSearchModal({
  open,
  onOpenChange,
  quantity,
  initialQuery = "",
  onSelect,
}: ProductSearchModalProps) {
  const [query, setQuery] = useState(initialQuery);
  const [debounced, setDebounced] = useState(initialQuery.trim());
  const [activeIndex, setActiveIndex] = useState(0);

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebounced(query.trim());
      setActiveIndex(0);
    }, 220);
    return () => clearTimeout(timer);
  }, [query]);

  const key = debounced
    ? `/products?q=${encodeURIComponent(debounced)}&active=true&pageSize=20`
    : "/products?active=true&pageSize=20";
  const { data: products, isLoading } = useSWR<Product[]>(
    open ? key : null,
    (path: string) => api.get<Product[]>(path),
  );
  const results = products ?? [];

  function select(product: Product) {
    onSelect(product);
    onOpenChange(false);
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        className="max-w-3xl p-0"
        onKeyDown={(event) => {
          if (event.key === "ArrowDown") {
            event.preventDefault();
            setActiveIndex((index) => Math.min(results.length - 1, index + 1));
          } else if (event.key === "ArrowUp") {
            event.preventDefault();
            setActiveIndex((index) => Math.max(0, index - 1));
          } else if (event.key === "Enter") {
            event.preventDefault();
            const product = results[activeIndex];
            if (product) select(product);
          }
        }}
      >
        <div className="border-b border-border p-5">
          <DialogHeader>
            <DialogTitle className="text-xl">Buscar produto (F10)</DialogTitle>
            <DialogDescription>
              Navegue com ↑ ↓, confirme com Enter e feche com Esc. Quantidade:{" "}
              <strong className="text-foreground">{formatQuantity(quantity)} un.</strong>
            </DialogDescription>
          </DialogHeader>
          <div className="relative mt-4">
            <Search className="pointer-events-none absolute left-4 top-1/2 size-5 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Nome, código, código de barras ou categoria..."
              className="h-14 rounded-2xl pl-12 pr-12 text-lg"
              autoFocus
            />
            {isLoading ? (
              <Loader2 className="absolute right-4 top-1/2 size-5 -translate-y-1/2 animate-spin text-muted-foreground" />
            ) : null}
          </div>
        </div>

        <div className="max-h-[55vh] overflow-y-auto p-2">
          {results.length === 0 && !isLoading ? (
            <p className="px-5 py-10 text-center text-sm text-muted-foreground">
              Nenhum produto encontrado.
            </p>
          ) : (
            results.map((product, index) => (
              <button
                key={product.id}
                type="button"
                onMouseEnter={() => setActiveIndex(index)}
                onClick={() => select(product)}
                className={cn(
                  "flex w-full items-center gap-4 rounded-xl px-4 py-3 text-left transition",
                  index === activeIndex ? "bg-emerald-50 ring-1 ring-emerald-200" : "hover:bg-muted",
                )}
              >
                <div className="flex size-12 shrink-0 items-center justify-center rounded-xl bg-muted text-muted-foreground">
                  <Package className="size-5" />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-base font-bold">{product.name}</p>
                  <p className="truncate text-xs text-muted-foreground">
                    {product.sku}
                    {product.barcode ? ` · ${product.barcode}` : ""}
                    {product.category ? ` · ${product.category}` : ""}
                  </p>
                </div>
                <div className="text-right">
                  <p className="text-lg font-bold tabular-nums">{formatBRL(product.priceCents)}</p>
                  <Badge
                    variant={product.stock <= product.minStock ? "warning" : "secondary"}
                  >
                    {formatQuantity(product.stock)} em estoque
                  </Badge>
                </div>
              </button>
            ))
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
