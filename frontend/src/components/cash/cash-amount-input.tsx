"use client";

import { useState } from "react";
import { Banknote, Calculator, Check, Minus, Plus } from "lucide-react";
import { MoneyPad } from "@/components/ui/money-pad";
import { formatBRL } from "@/lib/format";
import { cn } from "@/lib/utils";

interface CashAmountInputProps {
  valueCents: number;
  onChange: (cents: number) => void;
  className?: string;
  disabled?: boolean;
}

const denominations = [
  20_000, 10_000, 5_000, 2_000, 1_000, 500, 200, 100, 50, 25, 10, 5,
];

function labelFor(value: number): string {
  return value >= 100 ? `R$ ${value / 100}` : `R$ ${(value / 100).toFixed(2).replace(".", ",")}`;
}

/**
 * Campo de dinheiro com teclado grande e contagem de cédulas/moedas.
 * Reutilizado na abertura, fechamento, sangria e reforço.
 */
export function CashAmountInput({
  valueCents,
  onChange,
  className,
  disabled = false,
}: CashAmountInputProps) {
  const [mode, setMode] = useState<"keypad" | "count">("keypad");
  const [counts, setCounts] = useState<Record<number, number>>({});

  function changeCount(denomination: number, quantity: number) {
    const next = { ...counts, [denomination]: Math.max(0, quantity) };
    setCounts(next);
    const total = denominations.reduce(
      (acc, value) => acc + value * (next[value] ?? 0),
      0,
    );
    onChange(total);
  }

  function handleKeypad(cents: number) {
    onChange(cents);
    if (Object.keys(counts).length > 0) setCounts({});
  }

  return (
    <div className={cn("space-y-3", className)}>
      <div className="rounded-2xl border border-emerald-200 bg-emerald-50/60 p-4">
        <p className="text-[10px] font-bold uppercase tracking-wider text-emerald-700">
          Valor informado
        </p>
        <p className="mt-1 text-4xl font-bold tabular-nums text-emerald-900">
          {formatBRL(valueCents)}
        </p>
        <p className="mt-1 text-[11px] text-emerald-700/80">
          Use o teclado ou conte as cédulas e moedas abaixo.
        </p>
      </div>

      <div className="grid grid-cols-2 gap-2">
        <button
          type="button"
          onClick={() => setMode("keypad")}
          disabled={disabled}
          className={cn(
            "flex h-11 items-center justify-center gap-2 rounded-xl border text-sm font-semibold transition",
            mode === "keypad"
              ? "border-emerald-400 bg-emerald-50 text-emerald-700"
              : "border-border bg-card text-muted-foreground hover:bg-muted",
          )}
        >
          <Calculator className="size-4" /> Teclado
        </button>
        <button
          type="button"
          onClick={() => setMode("count")}
          disabled={disabled}
          className={cn(
            "flex h-11 items-center justify-center gap-2 rounded-xl border text-sm font-semibold transition",
            mode === "count"
              ? "border-emerald-400 bg-emerald-50 text-emerald-700"
              : "border-border bg-card text-muted-foreground hover:bg-muted",
          )}
        >
          <Banknote className="size-4" /> Cédulas e moedas
        </button>
      </div>

      {mode === "keypad" ? (
        <MoneyPad
          valueCents={valueCents}
          onChange={handleKeypad}
          active={!disabled}
          showDisplay={false}
        />
      ) : (
        <div className="space-y-3">
          <div className="grid gap-2 sm:grid-cols-2">
            {denominations.map((denomination) => (
              <div
                key={denomination}
                className="flex items-center justify-between gap-2 rounded-xl border border-border bg-card px-3 py-2"
              >
                <div className="flex items-center gap-2">
                  <span
                    className={cn(
                      "flex size-8 items-center justify-center rounded-lg text-[10px] font-bold",
                      denomination >= 200
                        ? "bg-emerald-50 text-emerald-700"
                        : "bg-amber-50 text-amber-700",
                    )}
                  >
                    {denomination >= 200 ? "N" : "M"}
                  </span>
                  <span className="text-sm font-semibold tabular-nums">
                    {labelFor(denomination)}
                  </span>
                </div>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => changeCount(denomination, (counts[denomination] ?? 0) - 1)}
                    className="flex size-8 items-center justify-center rounded-lg border border-border text-muted-foreground hover:bg-muted"
                    aria-label={`Diminuir ${labelFor(denomination)}`}
                  >
                    <Minus className="size-3.5" />
                  </button>
                  <input
                    type="number"
                    min={0}
                    value={counts[denomination] ?? 0}
                    onChange={(event) =>
                      changeCount(denomination, Number(event.target.value) || 0)
                    }
                    className="h-8 w-14 rounded-lg border border-border bg-card text-center text-sm font-bold tabular-nums outline-none focus:border-ring focus:ring-2 focus:ring-ring/20"
                    aria-label={`Quantidade de ${labelFor(denomination)}`}
                  />
                  <button
                    type="button"
                    onClick={() => changeCount(denomination, (counts[denomination] ?? 0) + 1)}
                    className="flex size-8 items-center justify-center rounded-lg border border-border text-muted-foreground hover:bg-muted"
                    aria-label={`Aumentar ${labelFor(denomination)}`}
                  >
                    <Plus className="size-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
          <p className="flex items-center gap-1.5 rounded-lg bg-muted/60 px-3 py-2 text-[11px] text-muted-foreground">
            <Check className="size-3.5 text-emerald-600" />
            A soma das cédulas e moedas preenche automaticamente o valor.
          </p>
        </div>
      )}
    </div>
  );
}
