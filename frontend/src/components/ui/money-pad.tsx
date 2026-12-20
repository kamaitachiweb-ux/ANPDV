"use client";

import { useEffect, useState } from "react";
import { Delete, X } from "lucide-react";
import { formatCentsInput, parseMoneyToCents } from "@/lib/format";
import { cn } from "@/lib/utils";

interface MoneyPadProps {
  valueCents: number;
  onChange: (cents: number) => void;
  active?: boolean;
  compact?: boolean;
  showDisplay?: boolean;
  className?: string;
}

/**
 * Teclado monetário grande. Digita em reais com vírgula e devolve centavos.
 * Funciona por toque/clique e pelo teclado físico.
 */
export function MoneyPad({
  valueCents,
  onChange,
  active = true,
  compact = false,
  showDisplay = true,
  className,
}: MoneyPadProps) {
  const [raw, setRaw] = useState(valueCents > 0 ? formatCentsInput(valueCents) : "");

  // Sincroniza quando o valor vem de fora (contagem de cédulas, atalhos etc.).
  useEffect(() => {
    if (parseMoneyToCents(raw) !== valueCents) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setRaw(valueCents > 0 ? formatCentsInput(valueCents) : "");
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [valueCents]);

  function apply(nextRaw: string) {
    setRaw(nextRaw);
    onChange(parseMoneyToCents(nextRaw));
  }

  function pressDigit(digit: string) {
    const parts = raw.split(",");
    if (parts[1] && parts[1].length >= 2) return;
    const next = raw === "" ? digit : `${raw}${digit}`;
    const numeric = Number(next.replace(",", "."));
    if (Number.isFinite(numeric) && numeric <= 1_000_000_000) apply(next);
  }

  function pressComma() {
    if (raw.includes(",")) return;
    apply(raw === "" ? "0," : `${raw},`);
  }

  function backspace() {
    apply(raw.slice(0, -1));
  }

  useEffect(() => {
    if (!active) return;
    const handler = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (
        target &&
        (/^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName) || target.isContentEditable)
      ) {
        return;
      }
      if (/^[0-9]$/.test(event.key)) {
        event.preventDefault();
        pressDigit(event.key);
      } else if (event.key === "," || event.key === ".") {
        event.preventDefault();
        pressComma();
      } else if (event.key === "Backspace") {
        event.preventDefault();
        backspace();
      }
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
    // O handler precisa do `raw` mais recente para montar o próximo valor.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active, raw]);

  const keypad = (
    <div className={cn("grid grid-cols-3 gap-2", className)}>
      {["1", "2", "3", "4", "5", "6", "7", "8", "9"].map((digit) => (
        <button
          key={digit}
          type="button"
          onClick={() => pressDigit(digit)}
          className={cn(
            "rounded-xl border border-border bg-card font-bold tabular-nums text-foreground shadow-sm transition hover:bg-muted active:scale-95",
            compact ? "h-11 text-lg" : "h-14 text-2xl",
          )}
        >
          {digit}
        </button>
      ))}
      <button
        type="button"
        onClick={pressComma}
        className={cn(
          "rounded-xl border border-border bg-card font-bold text-foreground shadow-sm transition hover:bg-muted active:scale-95",
          compact ? "h-11 text-lg" : "h-14 text-2xl",
        )}
        aria-label="Vírgula decimal"
      >
        ,
      </button>
      <button
        type="button"
        onClick={() => pressDigit("0")}
        className={cn(
          "rounded-xl border border-border bg-card font-bold tabular-nums text-foreground shadow-sm transition hover:bg-muted active:scale-95",
          compact ? "h-11 text-lg" : "h-14 text-2xl",
        )}
      >
        0
      </button>
      <button
        type="button"
        onClick={backspace}
        className={cn(
          "flex items-center justify-center rounded-xl border border-border bg-muted/60 text-muted-foreground shadow-sm transition hover:bg-muted active:scale-95",
          compact ? "h-11" : "h-14",
        )}
        aria-label="Apagar último dígito"
      >
        <Delete className="size-5" />
      </button>
      <button
        type="button"
        onClick={() => apply("")}
        className="col-span-3 flex h-10 items-center justify-center gap-2 rounded-xl border border-border bg-muted/40 text-xs font-semibold text-muted-foreground transition hover:bg-muted"
      >
        <X className="size-3.5" /> Limpar valor
      </button>
    </div>
  );

  if (!showDisplay) return keypad;

  return (
    <div className="space-y-2">
      <div className="rounded-2xl bg-sidebar px-4 py-3 text-white">
        <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
          Valor digitado
        </p>
        <p className="mt-0.5 text-right text-3xl font-bold tabular-nums">
          <span className="mr-1 text-base text-slate-400">R$</span>
          {raw || "0,00"}
        </p>
      </div>
      {keypad}
    </div>
  );
}
