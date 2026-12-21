"use client";

import { useState } from "react";
import useSWR from "swr";
import {
  CalendarDays,
  HandCoins,
  Loader2,
  ReceiptText,
  ShieldCheck,
  UserRound,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { api } from "@/lib/api";
import {
  formatBRL,
  formatDate,
  formatDateTime,
  formatDocument,
  paymentLabel,
  receivableStatusLabel,
} from "@/lib/format";
import type { AccountReceivable, CustomerDetail } from "@/lib/types";
import { cn } from "@/lib/utils";
import { ReceivePaymentDialog } from "./receive-payment-dialog";

interface CustomerStatementDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  customerId: string | null;
  onChanged: () => void;
}

export function CustomerStatementDialog({
  open,
  onOpenChange,
  customerId,
  onChanged,
}: CustomerStatementDialogProps) {
  const [receiveTarget, setReceiveTarget] = useState<AccountReceivable | null>(null);

  const { data, isLoading, mutate } = useSWR<CustomerDetail>(
    open && customerId ? `/customers/${customerId}` : null,
    (path: string) => api.get<CustomerDetail>(path),
  );

  const receivables = data?.receivables ?? [];
  const openReceivables = receivables.filter(
    (receivable) =>
      receivable.status === "EM_ABERTO" ||
      receivable.status === "PARCIAL" ||
      receivable.status === "ATRASADA",
  );

  return (
    <>
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent className="max-h-[92vh] max-w-3xl overflow-y-auto">
          <DialogHeader>
            <div className="mb-1 flex size-10 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700">
              <UserRound className="size-5" />
            </div>
            <DialogTitle>{data?.name ?? "Extrato do cliente"}</DialogTitle>
            <DialogDescription>
              {data
                ? `${formatDocument(data.document)}${data.phone ? ` · ${data.phone}` : ""}`
                : "Carregando..."}
            </DialogDescription>
          </DialogHeader>

          {isLoading || !data ? (
            <div className="flex items-center gap-2 py-8 text-sm text-muted-foreground">
              <Loader2 className="size-4 animate-spin" /> Carregando extrato...
            </div>
          ) : (
            <div className="space-y-4">
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                <div className="rounded-xl bg-muted/60 p-3">
                  <p className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
                    Saldo devedor
                  </p>
                  <p className="mt-1 text-lg font-bold tabular-nums text-amber-700">
                    {formatBRL(data.openBalanceCents ?? 0)}
                  </p>
                </div>
                <div className="rounded-xl bg-muted/60 p-3">
                  <p className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
                    Total comprado
                  </p>
                  <p className="mt-1 text-lg font-bold tabular-nums">
                    {formatBRL(data.stats.totalPurchasedCents)}
                  </p>
                </div>
                <div className="rounded-xl bg-muted/60 p-3">
                  <p className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
                    Compras
                  </p>
                  <p className="mt-1 text-lg font-bold tabular-nums">
                    {data.stats.salesCount}
                  </p>
                </div>
                <div className="rounded-xl bg-muted/60 p-3">
                  <p className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
                    Limite de crédito
                  </p>
                  <p className="mt-1 text-lg font-bold tabular-nums">
                    {data.creditLimitCents === null
                      ? "Sem limite"
                      : formatBRL(data.creditLimitCents)}
                  </p>
                </div>
              </div>

              <div className="space-y-2">
                <p className="text-xs font-bold uppercase tracking-wide text-muted-foreground">
                  Compras a prazo
                </p>
                {receivables.length === 0 ? (
                  <p className="rounded-xl border border-dashed border-border px-4 py-6 text-center text-sm text-muted-foreground">
                    Este cliente ainda não tem compras a prazo.
                  </p>
                ) : (
                  receivables.map((receivable) => {
                    const paid = receivable.paidCents ?? 0;
                    const remaining = Math.max(0, receivable.amountCents - paid);
                    const overdue = receivable.status === "ATRASADA";
                    return (
                      <div
                        key={receivable.id}
                        className={cn(
                          "rounded-xl border p-3",
                          overdue ? "border-red-200 bg-red-50/50" : "border-border",
                        )}
                      >
                        <div className="flex flex-wrap items-center gap-2">
                          <ReceiptText className="size-4 text-muted-foreground" />
                          <p className="text-sm font-semibold">
                            Venda #
                            {receivable.sale
                              ? String(receivable.sale.number).padStart(6, "0")
                              : "—"}
                          </p>
                          <span
                            className={cn(
                              "rounded-full px-2 py-0.5 text-[11px] font-semibold",
                              receivable.status === "PAGA"
                                ? "chip-emerald"
                                : receivable.status === "CANCELADA"
                                  ? "chip-zinc"
                                  : overdue
                                    ? "chip-red"
                                    : "chip-amber",
                            )}
                          >
                            {receivableStatusLabel(receivable.status)}
                          </span>
                          <span className="ml-auto text-sm font-bold tabular-nums">
                            {formatBRL(remaining)}
                          </span>
                        </div>

                        <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-muted-foreground">
                          <span className="inline-flex items-center gap-1">
                            <CalendarDays className="size-3" />
                            Vence {formatDate(receivable.dueDate)}
                          </span>
                          <span>Total {formatBRL(receivable.amountCents)}</span>
                          {paid > 0 ? <span>Pago {formatBRL(paid)}</span> : null}
                          <span>{receivable.installments}x</span>
                        </div>

                        {receivable.payments && receivable.payments.length > 0 ? (
                          <div className="mt-2 space-y-1 border-t border-border/70 pt-2">
                            {receivable.payments.map((payment) => (
                              <div
                                key={payment.id}
                                className="flex flex-wrap items-center gap-2 text-[11px] text-muted-foreground"
                              >
                                <HandCoins className="size-3" />
                                <span>
                                  Recibo #{String(payment.receiptNumber).padStart(6, "0")} ·{" "}
                                  {paymentLabel(payment.method)} ·{" "}
                                  {formatBRL(payment.amountCents)}
                                </span>
                                <span>· {formatDateTime(payment.createdAt)}</span>
                                {payment.user ? <span>· {payment.user.name}</span> : null}
                                {payment.note ? <span>· {payment.note}</span> : null}
                              </div>
                            ))}
                          </div>
                        ) : null}

                        {openReceivables.some((item) => item.id === receivable.id) ? (
                          <Button
                            size="sm"
                            className="mt-2"
                            onClick={() => setReceiveTarget(receivable as AccountReceivable)}
                          >
                            <HandCoins className="size-4" /> Receber pagamento
                          </Button>
                        ) : null}
                      </div>
                    );
                  })
                )}
              </div>

              <p className="flex items-start gap-2 rounded-xl bg-emerald-50/60 px-3 py-2 text-[11px] text-emerald-800">
                <ShieldCheck className="mt-0.5 size-3.5 shrink-0" />
                O limite de crédito é validado no servidor a cada venda a prazo: quando o
                saldo devedor passa do limite, a venda é bloqueada com aviso ao operador.
              </p>
            </div>
          )}

          <DialogFooter className="border-t border-border pt-4">
            <Button variant="outline" onClick={() => onOpenChange(false)}>
              Fechar
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {receiveTarget ? (
        <ReceivePaymentDialog
          open
          onOpenChange={(open) => {
            if (!open) setReceiveTarget(null);
          }}
          receivable={receiveTarget}
          onReceived={() => {
            void mutate();
            onChanged();
          }}
        />
      ) : null}
    </>
  );
}
