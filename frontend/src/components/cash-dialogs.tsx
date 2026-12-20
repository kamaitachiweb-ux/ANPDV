"use client";

import { useState } from "react";
import {
  ArrowDownToLine,
  ArrowUpFromLine,
  Loader2,
  LockKeyhole,
  Unlock,
} from "lucide-react";
import { toast } from "sonner";
import { CashAmountInput } from "@/components/cash/cash-amount-input";
import { Button } from "@/components/ui/button";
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
import { Textarea } from "@/components/ui/textarea";
import { api, ApiError } from "@/lib/api";
import { formatBRL } from "@/lib/format";
import type { CashSummary } from "@/lib/types";
import { refreshCash, refreshDashboard } from "@/lib/swr-helpers";
import { cn } from "@/lib/utils";

interface OpenCashDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onOpened?: (summary: CashSummary) => void;
}

export function OpenCashDialog({ open, onOpenChange, onOpened }: OpenCashDialogProps) {
  const [amount, setAmount] = useState(0);
  const [submitting, setSubmitting] = useState(false);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setSubmitting(true);
    try {
      const summary = await api.post<CashSummary>("/cash-sessions/open", {
        openingAmountCents: amount,
      });
      toast.success("Caixa aberto com sucesso.");
      onOpened?.(summary);
      onOpenChange(false);
      void Promise.all([refreshCash(), refreshDashboard()]);
    } catch (error) {
      toast.error(error instanceof ApiError ? error.message : "Não foi possível abrir o caixa.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-3xl">
        <DialogHeader>
          <div className="mb-1 flex size-10 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600">
            <Unlock className="size-5" />
          </div>
          <DialogTitle>Abrir caixa</DialogTitle>
          <DialogDescription>
            Informe o fundo de troco pelo teclado ou contando as cédulas e moedas. Só é
            permitido um caixa aberto por operador.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={submit} className="space-y-4">
          <CashAmountInput valueCents={amount} onChange={setAmount} />
          <p className="text-xs text-muted-foreground">
            Este valor entra no cálculo do dinheiro esperado no fechamento.
          </p>

          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancelar
            </Button>
            <Button type="submit" disabled={submitting}>
              {submitting ? <Loader2 className="size-4 animate-spin" /> : <LockKeyhole className="size-4" />}
              Abrir caixa
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

interface CashMovementDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  summary: CashSummary | null;
  initialType?: "SANGRIA" | "REFORCO";
}

export function CashMovementDialog({
  open,
  onOpenChange,
  summary,
  initialType = "SANGRIA",
}: CashMovementDialogProps) {
  const [type, setType] = useState<"SANGRIA" | "REFORCO">(initialType);
  const [amount, setAmount] = useState(0);
  const [reason, setReason] = useState("");
  const [submitting, setSubmitting] = useState(false);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (!summary) return;
    if (amount <= 0) {
      toast.error("Informe um valor maior que zero.");
      return;
    }
    if (reason.trim().length < 3) {
      toast.error("Informe o motivo da movimentação.");
      return;
    }
    if (type === "SANGRIA" && amount > summary.totals.expectedCashCents) {
      toast.error(
        `Sangria maior que o dinheiro disponível (${formatBRL(summary.totals.expectedCashCents)}).`,
      );
      return;
    }

    setSubmitting(true);
    try {
      await api.post(`/cash-sessions/${summary.session.id}/movements`, {
        type,
        amountCents: amount,
        reason: reason.trim(),
      });
      toast.success(type === "SANGRIA" ? "Sangria registrada." : "Reforço registrado.");
      onOpenChange(false);
      void Promise.all([refreshCash(), refreshDashboard()]);
    } catch (error) {
      toast.error(
        error instanceof ApiError ? error.message : "Não foi possível registrar a movimentação.",
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-3xl">
        <DialogHeader>
          <div className="mb-1 flex size-10 items-center justify-center rounded-xl bg-amber-50 text-amber-600">
            {type === "SANGRIA" ? (
              <ArrowDownToLine className="size-5" />
            ) : (
              <ArrowUpFromLine className="size-5" />
            )}
          </div>
          <DialogTitle>Movimentar caixa</DialogTitle>
          <DialogDescription>
            Dinheiro disponível: <strong>{formatBRL(summary?.totals.expectedCashCents ?? 0)}</strong>
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={submit} className="space-y-4">
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => setType("SANGRIA")}
              className={cn(
                "rounded-xl border px-3 py-3 text-left transition",
                type === "SANGRIA"
                  ? "border-red-300 bg-red-50 text-red-700"
                  : "border-border bg-card hover:bg-muted",
              )}
            >
              <ArrowDownToLine className="size-4" />
              <p className="mt-1 text-sm font-semibold">Sangria</p>
              <p className="text-[11px] opacity-70">Retirada de dinheiro</p>
            </button>
            <button
              type="button"
              onClick={() => setType("REFORCO")}
              className={cn(
                "rounded-xl border px-3 py-3 text-left transition",
                type === "REFORCO"
                  ? "border-emerald-300 bg-emerald-50 text-emerald-700"
                  : "border-border bg-card hover:bg-muted",
              )}
            >
              <ArrowUpFromLine className="size-4" />
              <p className="mt-1 text-sm font-semibold">Reforço</p>
              <p className="text-[11px] opacity-70">Entrada de dinheiro</p>
            </button>
          </div>

          <CashAmountInput valueCents={amount} onChange={setAmount} />

          <div className="space-y-2">
            <Label htmlFor="movement-reason">Motivo</Label>
            <Input
              id="movement-reason"
              value={reason}
              onChange={(event) => setReason(event.target.value)}
              placeholder={type === "SANGRIA" ? "Ex.: depósito bancário" : "Ex.: troco adicional"}
              maxLength={200}
            />
          </div>

          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancelar
            </Button>
            <Button type="submit" disabled={submitting}>
              {submitting ? <Loader2 className="size-4 animate-spin" /> : null}
              Registrar {type === "SANGRIA" ? "sangria" : "reforço"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

interface CloseCashDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  summary: CashSummary | null;
}

export function CloseCashDialog({ open, onOpenChange, summary }: CloseCashDialogProps) {
  const expected = summary?.totals.expectedCashCents ?? 0;
  const [counted, setCounted] = useState(expected);
  const [notes, setNotes] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const difference = counted - expected;

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (!summary) return;
    setSubmitting(true);
    try {
      const result = await api.post<CashSummary>(
        `/cash-sessions/${summary.session.id}/close`,
        { countedCashCents: counted, notes: notes.trim() || undefined },
      );
      const diff = result.totals.differenceCents ?? 0;
      toast.success(
        diff === 0
          ? "Caixa fechado sem diferença."
          : `Caixa fechado com ${diff > 0 ? "sobra" : "falta"} de ${formatBRL(Math.abs(diff))}.`,
      );
      onOpenChange(false);
      void Promise.all([refreshCash(), refreshDashboard()]);
    } catch (error) {
      toast.error(error instanceof ApiError ? error.message : "Não foi possível fechar o caixa.");
    } finally {
      setSubmitting(false);
    }
  }

  const rows = [
    { label: "Fundo de troco", value: summary?.totals.openingAmountCents ?? 0 },
    { label: "Vendas em dinheiro", value: summary?.payments.DINHEIRO ?? 0 },
    { label: "PIX", value: summary?.payments.PIX ?? 0 },
    { label: "Débito", value: summary?.payments.DEBITO ?? 0 },
    { label: "Crédito", value: summary?.payments.CREDITO ?? 0 },
    { label: "Venda a prazo", value: summary?.payments.VENDA_A_PRAZO ?? 0 },
    { label: "Outros", value: summary?.payments.OUTRO ?? 0 },
    {
      label: "Fiados recebidos em dinheiro",
      value:
        summary?.movements
          .filter(
            (movement) =>
              movement.type === "RECEBIMENTO_FIADO" &&
              movement.paymentMethod === "DINHEIRO",
          )
          .reduce((acc, movement) => acc + movement.amountCents, 0) ?? 0,
    },
    { label: "Reforços", value: summary?.totals.reforcosCents ?? 0 },
    { label: "Sangrias", value: -(summary?.totals.sangriasCents ?? 0) },
    { label: "Estornos", value: -(summary?.totals.estornosCents ?? 0) },
  ];

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-3xl">
        <DialogHeader>
          <div className="mb-1 flex size-10 items-center justify-center rounded-xl bg-slate-100 text-slate-600">
            <LockKeyhole className="size-5" />
          </div>
          <DialogTitle>Fechar caixa</DialogTitle>
          <DialogDescription>
            Confira o resumo, conte o dinheiro da gaveta e informe o valor. Após o fechamento, o
            caixa fica somente leitura.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={submit} className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="rounded-xl border border-border bg-muted/40 p-3">
              <p className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                Vendas
              </p>
              <p className="mt-1 text-lg font-bold tabular-nums">
                {formatBRL(summary?.totals.salesTotalCents ?? 0)}
              </p>
              <p className="text-xs text-muted-foreground">
                {summary?.totals.salesCount ?? 0} venda(s) · ticket{" "}
                {formatBRL(summary?.totals.averageTicketCents ?? 0)}
              </p>
            </div>
            <div className="rounded-xl border border-border bg-muted/40 p-3">
              <p className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                Lucro estimado
              </p>
              <p className="mt-1 text-lg font-bold tabular-nums text-emerald-700">
                {formatBRL(summary?.totals.profitCents ?? 0)}
              </p>
              <p className="text-xs text-muted-foreground">
                Descontos: {formatBRL(summary?.totals.discountCents ?? 0)}
              </p>
            </div>
          </div>

          <div className="overflow-hidden rounded-xl border border-border">
            <table className="w-full text-sm">
              <tbody>
                {rows.map((row) => (
                  <tr key={row.label} className="border-b border-border/60 last:border-0">
                    <td className="px-3 py-2 text-muted-foreground">{row.label}</td>
                    <td className="px-3 py-2 text-right font-medium tabular-nums">
                      {formatBRL(row.value)}
                    </td>
                  </tr>
                ))}
                <tr className="bg-muted/50">
                  <td className="px-3 py-2.5 font-semibold">Dinheiro esperado</td>
                  <td className="px-3 py-2.5 text-right text-base font-bold tabular-nums">
                    {formatBRL(expected)}
                  </td>
                </tr>
              </tbody>
            </table>
          </div>

          <div className="space-y-3">
            <CashAmountInput valueCents={counted} onChange={setCounted} />
            <div
              className={cn(
                "rounded-xl border p-3",
                difference === 0
                  ? "border-emerald-200 bg-emerald-50"
                  : difference > 0
                    ? "border-sky-200 bg-sky-50"
                    : "border-red-200 bg-red-50",
              )}
            >
              <p className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                Diferença
              </p>
              <p
                className={cn(
                  "mt-1 text-lg font-bold tabular-nums",
                  difference === 0
                    ? "text-emerald-700"
                    : difference > 0
                      ? "text-sky-700"
                      : "text-red-700",
                )}
              >
                {difference === 0
                  ? "Sem diferença"
                  : `${difference > 0 ? "Sobra" : "Falta"} de ${formatBRL(Math.abs(difference))}`}
              </p>
            </div>
          </div>

          <div className="space-y-2">
            <Label htmlFor="closing-notes">Observações (opcional)</Label>
            <Textarea
              id="closing-notes"
              value={notes}
              onChange={(event) => setNotes(event.target.value)}
              placeholder="Ex.: diferença por falta de troco"
              maxLength={500}
              rows={2}
            />
          </div>

          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Voltar
            </Button>
            <Button type="submit" disabled={submitting}>
              {submitting ? <Loader2 className="size-4 animate-spin" /> : <LockKeyhole className="size-4" />}
              Confirmar fechamento
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
