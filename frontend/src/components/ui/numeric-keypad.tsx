"use client";

import { Delete, X } from "lucide-react";
import { cn } from "@/lib/utils";

interface NumericKeypadProps {
  value: number;
  onChange: (cents: number) => void;
  onConfirm?: () => void;
  className?: string;
  compact?: boolean;
}

/** Teclado numérico grande: cada dígito é um centavo (estilo PDV). */
export function NumericKeypad({
  value,
  onChange,
  onConfirm,
  className,
  compact = false,
}: NumericKeypadProps) {
  const press = (digit: number) => {
    const next = Math.min(999_999_999, value * 10 + digit);
    onChange(next);
  };

  const keys = ["1", "2", "3", "4", "5", "6", "7", "8", "9"];

  return (
    <div className={cn("grid grid-cols-3 gap-2", className)}>
      {keys.map((key) => (
        <button
          key={key}
          type="button"
          onClick={() => press(Number(key))}
          className={cn(
            "rounded-xl border border-border bg-card font-semibold tabular-nums text-foreground shadow-sm transition hover:bg-muted active:scale-95",
            compact ? "h-11 text-lg" : "h-14 text-xl",
          )}
        >
          {key}
        </button>
      ))}
      <button
        type="button"
        onClick={() => onChange(0)}
        className={cn(
          "flex items-center justify-center rounded-xl border border-border bg-muted/60 font-semibold text-muted-foreground shadow-sm transition hover:bg-muted active:scale-95",
          compact ? "h-11" : "h-14",
        )}
        aria-label="Limpar"
      >
        <X className="size-5" />
      </button>
      <button
        type="button"
        onClick={() => press(0)}
        className={cn(
          "rounded-xl border border-border bg-card font-semibold tabular-nums text-foreground shadow-sm transition hover:bg-muted active:scale-95",
          compact ? "h-11 text-lg" : "h-14 text-xl",
        )}
      >
        0
      </button>
      <button
        type="button"
        onClick={() => onChange(Math.floor(value / 10))}
        className={cn(
          "flex items-center justify-center rounded-xl border border-border bg-muted/60 font-semibold text-muted-foreground shadow-sm transition hover:bg-muted active:scale-95",
          compact ? "h-11" : "h-14",
        )}
        aria-label="Apagar último dígito"
      >
        <Delete className="size-5" />
      </button>
      {onConfirm ? (
        <button
          type="button"
          onClick={onConfirm}
          className="col-span-3 mt-1 h-12 rounded-xl bg-primary text-sm font-bold text-primary-foreground shadow-sm transition hover:bg-primary/90 active:scale-[0.98]"
        >
          Confirmar
        </button>
      ) : null}
    </div>
  );
}
