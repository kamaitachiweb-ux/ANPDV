"use client";

import * as React from "react";
import { cn } from "@/lib/utils";
import { formatCentsInput, parseMoneyToCents } from "@/lib/format";

interface CurrencyInputProps
  extends Omit<React.ComponentProps<"input">, "value" | "onChange"> {
  value: number;
  onValueChange: (cents: number) => void;
}

/** Campo de moeda em centavos, com digitação livre em reais e formatação ao sair. */
export function CurrencyInput({
  value,
  onValueChange,
  className,
  onFocus,
  onBlur,
  ...props
}: CurrencyInputProps) {
  const [focused, setFocused] = React.useState(false);
  const [raw, setRaw] = React.useState(value > 0 ? formatCentsInput(value) : "");
  const displayValue = focused ? raw : value > 0 ? formatCentsInput(value) : "";

  return (
    <div className="relative">
      <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-sm font-medium text-muted-foreground">
        R$
      </span>
      <input
        {...props}
        inputMode="decimal"
        className={cn(
          "flex h-10 w-full rounded-xl border border-input bg-card py-2 pl-10 pr-3 text-right text-sm font-semibold tabular-nums shadow-sm outline-none transition placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/25 disabled:cursor-not-allowed disabled:opacity-50",
          className,
        )}
        value={displayValue}
        onFocus={(event) => {
          setRaw(value > 0 ? formatCentsInput(value) : "");
          setFocused(true);
          onFocus?.(event);
        }}
        onChange={(event) => {
          const next = event.target.value;
          setRaw(next);
          onValueChange(parseMoneyToCents(next));
        }}
        onBlur={(event) => {
          setFocused(false);
          onBlur?.(event);
        }}
        placeholder={props.placeholder ?? "0,00"}
      />
    </div>
  );
}
