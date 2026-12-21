"use client";

import useSWR from "swr";
import {
  CalendarDays,
  CreditCard,
  History,
  Loader2,
  Mail,
  Pencil,
  Phone,
  ReceiptText,
  ShieldCheck,
  UserRound,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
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
  getInitials,
  paymentLabel,
  receivableStatusLabel,
  saleStatusLabel,
} from "@/lib/format";
import type { CustomerDetail } from "@/lib/types";
import { cn } from "@/lib/utils";

interface CustomerDetailDialogProps {
  customerId: string | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onEdit: (customer: CustomerDetail) => void;
}

export function CustomerDetailDialog({
  customerId,
  open,
  onOpenChange,
  onEdit,
}: CustomerDetailDialogProps) {
  const { data, isLoading, error } = useSWR<CustomerDetail>(
    open && customerId ? `/customers/${customerId}` : null,
    (path: string) => api.get<CustomerDetail>(path),
  );

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[92vh] max-w-4xl overflow-y-auto p-0">
        <div className="border-b border-border bg-muted/30 px-6 pb-5 pt-6">
          <DialogHeader>
            <DialogTitle className="text-xl">HistÃ³rico do cliente</DialogTitle>
            <DialogDescription>
              Cadastro, crÃ©dito, compras recentes e fiados em um sÃ³ lugar.
            </DialogDescription>
          </DialogHeader>

          {isLoading ? (
            <div className="mt-5 flex items-center gap-2 text-sm text-muted-foreground">
              <Loader2 className="size-4 animate-spin" /> Carregando cliente...
            </div>
          ) : error ? (
            <p className="mt-5 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">
              NÃ£o foi possÃ­vel carregar o cliente.
            </p>
          ) : data ? (
            <div className="mt-5 flex flex-col gap-4 sm:flex-row sm:items-center">
              <div className="flex size-14 shrink-0 items-center justify-center rounded-2xl bg-emerald-100 text-lg font-bold text-emerald-800">
                {getInitials(data.name)}
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="text-lg font-bold">{data.name}</h3>
                  <Badge variant={data.active ? "success" : "secondary"}>
                    {data.active ? "Ativo" : "Inativo"}
                  </Badge>
                </div>
                <div className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
                  <span className="inline-flex items-center gap-1">
                    <UserRound className="size-3.5" />
                    {formatDocument(data.document)}
                  </span>
                  {data.phone ? (
                    <span className="inline-flex items-center gap-1">
                      <Phone className="size-3.5" />
                      {data.phone}
                    </span>
                  ) : null}
                  {data.email ? (
                    <span className="inline-flex items-center gap-1">
                      <Mail className="size-3.5" />
                      {data.email}
                    </span>
                  ) : null}
                </div>
              </div>
              <Button variant="outline" onClick={() => onEdit(data)}>
                <Pencil className="size-4" /> Editar
              </Button>
            </div>
          ) : null}
        </div>

        {data ? (
          <div className="space-y-5 p-6">
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <div className="rounded-xl border border-border bg-card p-3">
                <p className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
                  Total comprado
                </p>
                <p className="mt-1 text-xl font-bold tabular-nums">
                  {formatBRL(data.stats.totalPurchasedCents)}
                </p>
                <p className="text-[11px] text-muted-foreground">
                  {data.stats.salesCount} venda(s)
                </p>
              </div>
              <div className="rounded-xl border border-border bg-card p-3">
                <p className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
                  Saldo em aberto
                </p>
                <p
                  className={cn(
                    "mt-1 text-xl font-bold tabular-nums",
                    data.openBalanceCents > 0 ? "text-amber-700" : "text-emerald-700",
                  )}
                >
                  {formatBRL(data.openBalanceCents ?? 0)}
                </p>
                <p className="text-[11px] text-muted-foreground">Fiados pendentes</p>
              </div>
              <div className="rounded-xl border border-border bg-card p-3">
                <p className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
                  Limite de crÃ©dito
                </p>
                <p className="mt-1 text-xl font-bold tabular-nums">
                  {data.creditLimitCents === null ? "Sem limite" : formatBRL(data.creditLimitCents)}
                </p>
                <p className="text-[11px] text-muted-foreground">Definido no cadastro</p>
              </div>
              <div className="rounded-xl border border-border bg-card p-3">
                <p className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
                  CrÃ©dito disponÃ­vel
                </p>
                <p className="mt-1 text-xl font-bold tabular-nums text-emerald-700">
                  {data.availableCreditCents === null
                    ? "â€”"
                    : formatBRL(data.availableCreditCents)}
                </p>
                <p className="text-[11px] text-muted-foreground">
                  Ãšltima compra:{" "}
                  {data.stats.lastPurchaseAt ? formatDate(data.stats.lastPurchaseAt) : "â€”"}
                </p>
              </div>
            </div>

            <section>
              <div className="mb-2 flex items-center gap-2">
                <History className="size-4 text-emerald-600" />
                <h4 className="text-sm font-bold">Compras recentes</h4>
              </div>
              {data.sales.length === 0 ? (
                <p className="rounded-xl border border-dashed border-border px-4 py-6 text-center text-sm text-muted-foreground">
                  Nenhuma compra registrada para este cliente.
                </p>
              ) : (
                <div className="overflow-hidden rounded-xl border border-border">
                  {data.sales.map((sale) => (
                    <div
                      key={sale.id}
                      className="flex flex-wrap items-center gap-3 border-b border-border/70 px-4 py-3 last:border-0"
                    >
                      <div className="flex size-9 items-center justify-center rounded-lg bg-muted text-muted-foreground">
                        <ReceiptText className="size-4" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-semibold">
                          Venda #{String(sale.number).padStart(6, "0")}
                        </p>
                        <p className="text-[11px] text-muted-foreground">
                          {formatDateTime(sale.createdAt)} Â·{" "}
                          {sale.payments.map((payment) => paymentLabel(payment.method)).join(" + ")}
                        </p>
                      </div>
                      <Badge variant={sale.status === "CANCELADA" ? "danger" : "success"}>
                        {saleStatusLabel(sale.status)}
                      </Badge>
                      <p className="w-24 text-right text-sm font-bold tabular-nums">
                        {formatBRL(sale.totalCents)}
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </section>

            <section>
              <div className="mb-2 flex items-center gap-2">
                <CreditCard className="size-4 text-emerald-600" />
                <h4 className="text-sm font-bold">Fiados e contas a receber</h4>
              </div>
              {data.receivables.length === 0 ? (
                <p className="rounded-xl border border-dashed border-border px-4 py-6 text-center text-sm text-muted-foreground">
                  Nenhum fiado registrado.
                </p>
              ) : (
                <div className="overflow-hidden rounded-xl border border-border">
                  {data.receivables.map((receivable) => (
                    <div
                      key={receivable.id}
                      className="flex flex-wrap items-center gap-3 border-b border-border/70 px-4 py-3 last:border-0"
                    >
                      <div className="flex size-9 items-center justify-center rounded-lg bg-muted text-muted-foreground">
                        <CalendarDays className="size-4" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-semibold">
                          Vencimento {formatDate(receivable.dueDate)}
                        </p>
                        <p className="text-[11px] text-muted-foreground">
                          {receivable.installments}x Â·{" "}
                          {receivable.paidAt
                            ? `Recebido em ${formatDate(receivable.paidAt)}${
                                receivable.paymentMethod
                                  ? ` via ${paymentLabel(receivable.paymentMethod)}`
                                  : ""
                              }`
                            : "Aguardando recebimento"}
                        </p>
                      </div>
                      <Badge
                        variant={
                          receivable.status === "PAGA"
                            ? "success"
                            : receivable.status === "ATRASADA"
                              ? "danger"
                              : "warning"
                        }
                      >
                        {receivableStatusLabel(receivable.status)}
                      </Badge>
                      <p className="w-24 text-right text-sm font-bold tabular-nums">
                        {formatBRL(receivable.amountCents)}
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </section>

            <div className="flex items-start gap-2 rounded-xl bg-emerald-50/60 px-3 py-2.5 text-[11px] text-emerald-800">
              <ShieldCheck className="mt-0.5 size-3.5 shrink-0" />
              O limite de crÃ©dito Ã© validado no servidor no momento de cada venda a prazo.
            </div>
          </div>
        ) : null}

        <DialogFooter className="border-t border-border px-6 py-4">
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Fechar
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
