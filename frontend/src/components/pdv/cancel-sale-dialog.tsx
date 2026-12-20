"use client";

import { useState } from "react";
import { Loader2, ShieldAlert, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import { formatBRL } from "@/lib/format";
import { cn } from "@/lib/utils";

export const MIN_CANCEL_REASON = 10;

interface CancelSaleDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** "discard" = venda em andamento; "cancel" = venda já finalizada. */
  mode: "discard" | "cancel";
  itemCount: number;
  totalCents: number;
  saleNumber?: number | null;
  onConfirm: (reason: string) => Promise<void>;
}

export function CancelSaleDialog({
  open,
  onOpenChange,
  mode,
  itemCount,
  totalCents,
  saleNumber,
  onConfirm,
}: CancelSaleDialogProps) {
  const [reason, setReason] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const trimmed = reason.trim();
  const valid = trimmed.length >= MIN_CANCEL_REASON;
  const remainingChars = Math.max(0, MIN_CANCEL_REASON - trimmed.length);

  async function confirm() {
    if (!valid) {
      setError(
        `O motivo precisa ter pelo menos ${MIN_CANCEL_REASON} caracteres (faltam ${remainingChars}).`,
      );
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      await onConfirm(trimmed);
      onOpenChange(false);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Não foi possível concluir a operação. Tente novamente.",
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <div
            className={cn(
              "mb-1 flex size-10 items-center justify-center rounded-xl",
              mode === "cancel" ? "bg-red-50 text-red-600" : "bg-amber-50 text-amber-600",
            )}
          >
            {mode === "cancel" ? (
              <ShieldAlert className="size-5" />
            ) : (
              <Trash2 className="size-5" />
            )}
          </div>
          <DialogTitle className="text-xl">
            {mode === "cancel" ? "Cancelar venda finalizada" : "Excluir venda em andamento"}
          </DialogTitle>
          <DialogDescription>
            {mode === "cancel" ? (
              <>
                A venda #{saleNumber ? String(saleNumber).padStart(6, "0") : ""} será mantida
                no histórico com status <strong>CANCELADA</strong>, o estoque será devolvido e
                o motivo fica registrado na auditoria.
              </>
            ) : (
              <>
                Os {itemCount} item(ns) da venda em andamento ({formatBRL(totalCents)}) serão
                descartados. Nada é gravado no estoque nem no caixa.
              </>
            )}
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-2">
          <label
            htmlFor="cancel-reason"
            className="text-sm font-semibold text-foreground"
          >
            Motivo (obrigatório)
          </label>
          <Textarea
            id="cancel-reason"
            value={reason}
            onChange={(event) => {
              setReason(event.target.value);
              if (error) setError(null);
            }}
            rows={3}
            maxLength={300}
            autoFocus
            placeholder={
              mode === "cancel"
                ? "Ex.: Cliente desistiu da compra"
                : "Ex.: Cliente mudou o pedido antes de pagar"
            }
            className={cn(
              "min-h-[96px] text-base",
              !valid && trimmed.length > 0 && "border-red-400 focus-visible:border-red-500",
            )}
          />
          <div className="flex items-center justify-between text-[11px]">
            <span className={cn(valid ? "text-emerald-700" : "text-muted-foreground")}>
              {valid
                ? "Motivo pronto para envio."
                : `Mínimo de ${MIN_CANCEL_REASON} caracteres`}
            </span>
            <span className={cn("tabular-nums", valid ? "text-emerald-700" : "text-muted-foreground")}>
              {trimmed.length}/{MIN_CANCEL_REASON} · {trimmed.length}/300
            </span>
          </div>
          {error ? (
            <p className="rounded-lg bg-red-50 px-3 py-2 text-sm font-semibold text-red-700">
              {error}
            </p>
          ) : null}
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Voltar
          </Button>
          <Button
            variant={mode === "cancel" ? "destructive" : "default"}
            disabled={!valid || submitting}
            onClick={() => void confirm()}
          >
            {submitting ? <Loader2 className="size-4 animate-spin" /> : null}
            {mode === "cancel" ? "Cancelar venda" : "Excluir venda"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
