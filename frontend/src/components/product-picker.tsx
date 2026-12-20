"use client";

import { useEffect, useRef, useState } from "react";
import useSWR from "swr";
import { Loader2, Package, Search, X } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { api } from "@/lib/api";
import { formatBRL } from "@/lib/format";
import type { Product } from "@/lib/types";

interface ProductPickerProps {
  selected: Product | null;
  onSelect: (product: Product | null) => void;
  placeholder?: string;
  autoFocus?: boolean;
  disabled?: boolean;
}

export function ProductPicker({
  selected,
  onSelect,
  placeholder = "Buscar por nome, SKU ou código de barras...",
  autoFocus = false,
  disabled = false,
}: ProductPickerProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [query, setQuery] = useState("");
  const [debounced, setDebounced] = useState("");
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const timer = setTimeout(() => setDebounced(query.trim()), 220);
    return () => clearTimeout(timer);
  }, [query]);

  const key =
    debounced.length > 0
      ? `/products?q=${encodeURIComponent(debounced)}&active=true&pageSize=8`
      : null;
  const { data: products, isLoading } = useSWR<Product[]>(key, (path: string) =>
    api.get<Product[]>(path),
  );

  if (selected) {
    return (
      <div className="flex items-center gap-3 rounded-xl border border-emerald-200 bg-emerald-50/50 p-3">
        <div className="flex size-9 items-center justify-center rounded-lg bg-emerald-100 text-emerald-700">
          <Package className="size-4" />
        </div>
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-semibold">{selected.name}</p>
          <p className="text-[11px] text-muted-foreground">
            {selected.sku} · estoque {selected.stock} · custo{" "}
            {formatBRL(selected.costCents)}
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            onSelect(null);
            requestAnimationFrame(() => inputRef.current?.focus());
          }}
          className="rounded-lg p-1.5 text-muted-foreground transition hover:bg-white hover:text-foreground"
          aria-label="Trocar produto"
        >
          <X className="size-4" />
        </button>
      </div>
    );
  }

  return (
    <div className="relative">
      <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
      <Input
        ref={inputRef}
        value={query}
        onChange={(event) => {
          setQuery(event.target.value);
          setOpen(true);
        }}
        onFocus={() => setOpen(true)}
        onBlur={() => window.setTimeout(() => setOpen(false), 150)}
        placeholder={placeholder}
        className="pl-9 pr-9"
        autoFocus={autoFocus}
        disabled={disabled}
        autoComplete="off"
      />
      {isLoading ? (
        <Loader2 className="absolute right-3 top-1/2 size-4 -translate-y-1/2 animate-spin text-muted-foreground" />
      ) : null}

      {open && debounced.length > 0 ? (
        <div className="absolute inset-x-0 top-[calc(100%+6px)] z-40 overflow-hidden rounded-xl border border-border bg-card shadow-xl">
          {products && products.length > 0 ? (
            <div className="max-h-64 overflow-y-auto p-1">
              {products.map((product) => (
                <button
                  key={product.id}
                  type="button"
                  onMouseDown={(event) => event.preventDefault()}
                  onClick={() => {
                    onSelect(product);
                    setQuery("");
                    setDebounced("");
                    setOpen(false);
                  }}
                  className="flex w-full items-center gap-3 rounded-lg px-2.5 py-2 text-left transition hover:bg-muted"
                >
                  <div className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-muted text-muted-foreground">
                    <Package className="size-3.5" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium">{product.name}</p>
                    <p className="truncate text-[11px] text-muted-foreground">
                      {product.sku}
                      {product.barcode ? ` · ${product.barcode}` : ""}
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="text-xs font-semibold tabular-nums">
                      {formatBRL(product.lastCostCents || product.costCents)}
                    </p>
                    <Badge
                      variant={product.stock <= product.minStock ? "warning" : "secondary"}
                      className="text-[9px]"
                    >
                      {product.stock} un.
                    </Badge>
                  </div>
                </button>
              ))}
            </div>
          ) : !isLoading && products ? (
            <p className="px-3 py-4 text-xs text-muted-foreground">
              Nenhum produto encontrado.
            </p>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
