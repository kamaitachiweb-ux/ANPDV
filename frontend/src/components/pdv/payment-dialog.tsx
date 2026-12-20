"use client";

import { useMemo, useState } from "react";
import useSWR from "swr";
import {
  Banknote,
  CalendarClock,
  CreditCard,
  Loader2,
  QrCode,
  ReceiptText,
  UserPlus,
} from "lucide-react";
import { toast } from "sonner";
import { CustomerFormDialog } from "@/components/customers/customer-form-dialog";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { MoneyPad } from "@/components/ui/money-pad";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { api, ApiError } from "@/lib/api";
import { dateInputToISO, formatBRL, todayISO } from "@/lib/format";
import type { Customer, PaymentMethod, Sale } from "@/lib/types";
import { cn } from "@/lib/utils";

export interface PaymentInput {
  method: PaymentMethod;
  amountCents: number;
  receivedCents?: number;
  installments?: number;
  identification?: string;
}

export interface PaymentExtra {
  customerId?: string;
  receivableDueDate?: string;
}

interface PaymentDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  totalCents: number;
  itemCount: number;
  /** Forma de pagamento escolhida no painel do PDV (F5 abre já nessa forma). */
  initialMethod?: PayMethod;
  submit: (payments: PaymentInput[], extra: PaymentExtra) => Promise<Sale>;
  onSuccess: (sale: Sale) => void;
}

export type PayMethod = "DINHEIRO" | "PIX" | "DEBITO" | "CREDITO" | "VENDA_A_PRAZO";

const methods: Array<{
  method: PayMethod;
  label: string;
  icon: typeof Banknote;
  hint: string;
}> = [
  { method: "DINHEIRO", label: "Dinheiro", icon: Banknote, hint: "Troco automático" },
  { method: "PIX", label: "PIX", icon: QrCode, hint: "Valor exato" },
  { method: "DEBITO", label: "Débito", icon: CreditCard, hint: "Valor exato" },
  { method: "CREDITO", label: "Crédito", icon: CreditCard, hint: "1 a 12x" },
  {
    method: "VENDA_A_PRAZO",
    label: "Venda a prazo",
    icon: CalendarClock,
    hint: "Fiado com cliente",
  },
];

const zeroAmounts = (): Record<PayMethod, number> => ({
  DINHEIRO: 0,
  PIX: 0,
  DEBITO: 0,
  CREDITO: 0,
  VENDA_A_PRAZO: 0,
});

/** Estado inicial: a forma escolhida no PDV já cobre o total da venda. */
function initialAmounts(method: PayMethod, totalCents: number): Record<PayMethod, number> {
  const amounts = zeroAmounts();
  if (totalCents > 0) amounts[method] = totalCents;
  return amounts;
}

type ActiveField = PayMethod | "DINHEIRO_RECEBIDO";

function addDaysISO(days: number): string {
  const date = new Date();
  date.setDate(date.getDate() + days);
  const offset = date.getTimezoneOffset() * 60_000;
  return new Date(date.getTime() - offset).toISOString().slice(0, 10);
}

export function PaymentDialog({
  open,
  onOpenChange,
  totalCents,
  itemCount,
  initialMethod = "DINHEIRO",
  submit,
  onSuccess,
}: PaymentDialogProps) {
  const [amounts, setAmounts] = useState<Record<PayMethod, number>>(() =>
    initialAmounts(initialMethod, totalCents),
  );
  const [meta, setMeta] = useState<
    Record<PayMethod, { installments: number; identification: string }>
  >({
    DINHEIRO: { installments: 1, identification: "" },
    PIX: { installments: 1, identification: "" },
    DEBITO: { installments: 1, identification: "" },
    CREDITO: { installments: 1, identification: "" },
    VENDA_A_PRAZO: { installments: 1, identification: "" },
  });
  const [cashReceived, setCashReceived] = useState(0);
  const [receivedExplicit, setReceivedExplicit] = useState(false);
  const [active, setActive] = useState<ActiveField>(initialMethod);
  const [submitting, setSubmitting] = useState(false);

  const [customerId, setCustomerId] = useState("");
  const [dueDate, setDueDate] = useState(addDaysISO(30));
  const [customerDialogOpen, setCustomerDialogOpen] = useState(false);

  const { data: customers, mutate: mutateCustomers } = useSWR<Customer[]>(
    open ? "/customers?active=true&pageSize=100" : null,
    (path: string) => api.get<Customer[]>(path),
  );

  function resetPayment() {
    setAmounts(initialAmounts(initialMethod, totalCents));
    setMeta({
      DINHEIRO: { installments: 1, identification: "" },
      PIX: { installments: 1, identification: "" },
      DEBITO: { installments: 1, identification: "" },
      CREDITO: { installments: 1, identification: "" },
      VENDA_A_PRAZO: { installments: 1, identification: "" },
    });
    setCashReceived(0);
    setReceivedExplicit(false);
    setActive(initialMethod);
    setCustomerId("");
    setDueDate(addDaysISO(30));
    setSubmitting(false);
  }

  const appliedCents = useMemo(
    () => Object.values(amounts).reduce((acc, value) => acc + value, 0),
    [amounts],
  );
  const remaining = totalCents - appliedCents;
  const excessCents = Math.max(0, appliedCents - totalCents);
  const cashNetApplied = Math.max(0, amounts.DINHEIRO - excessCents);
  const effectiveReceived = receivedExplicit ? cashReceived : amounts.DINHEIRO;
  const changeCents =
    amounts.DINHEIRO > 0 ? Math.max(0, effectiveReceived - cashNetApplied) : 0;
  const cashInvalid =
    amounts.DINHEIRO > 0 && effectiveReceived < cashNetApplied;
  const excessInvalid =
    excessCents > 0 && (amounts.DINHEIRO === 0 || excessCents > amounts.DINHEIRO);
  const prazoCents = amounts.VENDA_A_PRAZO;
  const selectedCustomer = (customers ?? []).find((customer) => customer.id === customerId);
  const creditLimit = selectedCustomer?.creditLimitCents ?? null;
  const availableCredit = selectedCustomer
    ? selectedCustomer.availableCreditCents ?? null
    : null;
  const creditInvalid =
    prazoCents > 0 &&
    creditLimit !== null &&
    availableCredit !== null &&
    prazoCents > availableCredit;
  const activeValue =
    active === "DINHEIRO_RECEBIDO"
      ? cashReceived
      : amounts[active as PayMethod] ?? 0;
  const usedMethods = Object.values(amounts).filter((value) => value > 0).length;

  const canFinish =
    appliedCents >= totalCents &&
    totalCents > 0 &&
    !cashInvalid &&
    !excessInvalid &&
    !creditInvalid &&
    !submitting &&
    (prazoCents === 0 || (Boolean(customerId) && Boolean(dueDate)));

  function setFieldValue(field: ActiveField, cents: number) {
    if (field === "DINHEIRO_RECEBIDO") {
      setCashReceived(cents);
      setReceivedExplicit(cents > 0);
      return;
    }
    setAmounts((current) => ({ ...current, [field]: cents }));
  }

  function selectMethod(method: PayMethod) {
    setActive(method);
    setAmounts((current) => {
      if (current[method] > 0) return current;
      const applied = methods.reduce((acc, item) => acc + current[item.method], 0);
      const left = totalCents - applied;
      if (left < 0) return current;
      if (left > 0) {
        return { ...current, [method]: current[method] + left };
      }
      // O total já está coberto por outra forma: o valor migra para a nova.
      const next = zeroAmounts();
      next[method] = applied;
      return next;
    });
  }

  function applyRemaining(method: PayMethod) {
    if (remaining <= 0) return;
    setActive(method);
    setAmounts((current) => ({
      ...current,
      [method]: current[method] + remaining,
    }));
  }

  function selectCashReceived() {
    setActive("DINHEIRO_RECEBIDO");
    setCashReceived(0);
    setReceivedExplicit(false);
  }

  function setReceivedShortcut(cents: number) {
    setActive("DINHEIRO_RECEBIDO");
    setCashReceived(cents);
    setReceivedExplicit(true);
  }

  function updateMeta(
    method: PayMethod,
    patch: Partial<{ installments: number; identification: string }>,
  ) {
    setMeta((current) => ({ ...current, [method]: { ...current[method], ...patch } }));
  }

  async function finalize() {
    if (appliedCents < totalCents) {
      toast.error(`Faltam ${formatBRL(totalCents - appliedCents)} para completar.`);
      return;
    }
    if (excessInvalid) {
      toast.error("O excesso só pode ser em dinheiro, para gerar troco.");
      return;
    }
    if (cashInvalid) {
      toast.error("O valor recebido em dinheiro é menor que a parte aplicada.");
      return;
    }
    if (prazoCents > 0 && !customerId) {
      toast.error("Selecione o cliente da venda a prazo.");
      return;
    }
    if (prazoCents > 0 && !dueDate) {
      toast.error("Informe o vencimento do fiado.");
      return;
    }
    if (creditInvalid) {
      toast.error("Limite de crédito do cliente insuficiente.");
      return;
    }

    const payments: PaymentInput[] = methods
      .filter(({ method }) => amounts[method] > 0)
      .map(({ method }) => ({
        method,
        amountCents: amounts[method],
        ...(method === "DINHEIRO"
          ? { receivedCents: Math.max(effectiveReceived, amounts.DINHEIRO) }
          : {}),
        ...(method === "CREDITO" || method === "VENDA_A_PRAZO"
          ? { installments: meta[method].installments }
          : {}),
        ...(method !== "DINHEIRO" && meta[method].identification.trim()
          ? { identification: meta[method].identification.trim() }
          : {}),
      }));

    setSubmitting(true);
    try {
      const sale = await submit(payments, {
        ...(prazoCents > 0 ? { customerId } : {}),
        ...(prazoCents > 0 ? { receivableDueDate: dateInputToISO(dueDate) } : {}),
      });
      resetPayment();
      onSuccess(sale);
      onOpenChange(false);
    } catch (error) {
      toast.error(
        error instanceof ApiError ? error.message : "Não foi possível finalizar a venda.",
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <>
      <Dialog
        open={open}
        onOpenChange={(next) => {
          if (!next) resetPayment();
          onOpenChange(next);
        }}
      >
        <DialogContent
          className="max-w-5xl p-0"
          onKeyDown={(event) => {
            const target = event.target as HTMLElement | null;
            const typing =
              target &&
              (/^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName) || target.isContentEditable);
            if (typing) return;

            const index = Number(event.key);
            if (Number.isInteger(index) && index >= 1 && index <= methods.length) {
              event.preventDefault();
              selectMethod(methods[index - 1].method);
              return;
            }
            if (event.key === "ArrowDown" || event.key === "ArrowUp") {
              event.preventDefault();
              const currentIndex = methods.findIndex((item) => item.method === active);
              const nextIndex =
                event.key === "ArrowDown"
                  ? Math.min(methods.length - 1, currentIndex + 1)
                  : Math.max(0, currentIndex - 1);
              selectMethod(methods[nextIndex].method);
            }
          }}
        >
          <div className="border-b border-border px-6 pb-4 pt-6">
            <DialogHeader>
              <DialogTitle className="text-xl">Pagamento da venda</DialogTitle>
              <DialogDescription>
                {itemCount} item(ns) · dinheiro, PIX, cartão ou venda a prazo
              </DialogDescription>
              <p className="mt-1 flex flex-wrap items-center gap-2 text-[11px] text-muted-foreground">
                {methods.map((item, index) => (
                  <span
                    key={item.method}
                    className="inline-flex items-center gap-1 rounded-lg border border-border bg-muted/40 px-1.5 py-0.5"
                  >
                    <kbd className="font-bold text-foreground">{index + 1}</kbd>
                    {item.label}
                  </span>
                ))}
                <span>↑ ↓ para alternar</span>
              </p>
            </DialogHeader>

            <div className="mt-4 grid grid-cols-2 gap-2 lg:grid-cols-4">
              <div className="rounded-xl bg-muted/60 p-3">
                <p className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                  Total da venda
                </p>
                <p className="mt-1 text-2xl font-bold tabular-nums">{formatBRL(totalCents)}</p>
              </div>
              <div className="rounded-xl bg-muted/60 p-3">
                <p className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                  Total pago
                </p>
                <p className="mt-1 text-2xl font-bold tabular-nums text-emerald-700">
                  {formatBRL(appliedCents)}
                </p>
              </div>
              <div
                className={cn(
                  "rounded-xl p-3",
                  remaining > 0 ? "bg-amber-50" : "bg-emerald-50",
                )}
              >
                <p className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                  {remaining >= 0 ? "Restante" : "Excesso"}
                </p>
                <p
                  className={cn(
                    "mt-1 text-2xl font-bold tabular-nums",
                    remaining > 0 ? "text-amber-700" : "text-emerald-700",
                  )}
                >
                  {formatBRL(Math.abs(remaining))}
                </p>
              </div>
              <div
                className={cn(
                  "rounded-xl p-3",
                  changeCents > 0 ? "bg-sky-50" : "bg-muted/60",
                )}
              >
                <p className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                  Troco
                </p>
                <p
                  className={cn(
                    "mt-1 text-3xl font-extrabold tabular-nums",
                    changeCents > 0 ? "text-sky-700" : "text-muted-foreground",
                  )}
                >
                  {formatBRL(changeCents)}
                </p>
              </div>
            </div>
          </div>

          <div className="grid gap-5 p-6 lg:grid-cols-[1.25fr_1fr]">
            <div className="space-y-2.5">
              {methods.map(({ method, label, icon: Icon, hint }) => {
                const selected =
                  active === method ||
                  (method === "DINHEIRO" && active === "DINHEIRO_RECEBIDO");
                const amount = amounts[method];
                return (
                  <div
                    key={method}
                    className={cn(
                      "rounded-xl border bg-card p-3 transition",
                      selected
                        ? "border-emerald-400 ring-2 ring-emerald-100"
                        : "border-border",
                    )}
                  >
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => selectMethod(method)}
                        className="flex flex-1 items-center gap-3 text-left"
                      >
                        <span
                          className={cn(
                            "flex size-10 items-center justify-center rounded-xl",
                            method === "VENDA_A_PRAZO"
                              ? "bg-amber-50 text-amber-700"
                              : amount > 0
                                ? "bg-emerald-50 text-emerald-600"
                                : "bg-muted text-muted-foreground",
                          )}
                        >
                          <Icon className="size-5" />
                        </span>
                        <div className="min-w-0">
                          <p className="text-base font-bold">{label}</p>
                          <p className="text-[11px] text-muted-foreground">{hint}</p>
                        </div>
                        <span
                          className={cn(
                            "ml-auto text-xl font-bold tabular-nums",
                            amount > 0 ? "text-foreground" : "text-muted-foreground/50",
                          )}
                        >
                          {formatBRL(amount)}
                        </span>
                      </button>
                      {remaining > 0 && amount === 0 ? (
                        <button
                          type="button"
                          onClick={() => applyRemaining(method)}
                          className="rounded-lg border border-emerald-200 bg-emerald-50 px-2 py-1 text-[10px] font-semibold text-emerald-700 transition hover:bg-emerald-100"
                        >
                          + restante
                        </button>
                      ) : null}
                    </div>

                    {method === "DINHEIRO" && amount > 0 ? (
                      <div className="mt-2 flex flex-wrap items-center gap-2 border-t border-border/60 pt-2">
                        <button
                          type="button"
                          onClick={selectCashReceived}
                          className={cn(
                            "flex-1 rounded-lg border px-2.5 py-2 text-left text-xs",
                            active === "DINHEIRO_RECEBIDO"
                              ? "border-emerald-400 bg-emerald-50/60"
                              : "border-border bg-muted/40",
                          )}
                        >
                          <span className="text-muted-foreground">Valor recebido</span>
                          <span className="ml-2 font-bold tabular-nums">
                            {formatBRL(effectiveReceived)}
                          </span>
                        </button>
                        <div className="rounded-lg bg-muted px-2.5 py-2 text-right">
                          <span className="text-[10px] text-muted-foreground">Troco</span>
                          <p className="text-sm font-bold tabular-nums text-sky-700">
                            {formatBRL(changeCents)}
                          </p>
                        </div>
                      </div>
                    ) : null}

                    {(method === "CREDITO" || method === "DEBITO" || method === "PIX") &&
                    amount > 0 ? (
                      <div className="mt-2 grid gap-2 border-t border-border/60 pt-2 sm:grid-cols-2">
                        {method === "CREDITO" ? (
                          <div className="space-y-1">
                            <Label className="text-[10px] text-muted-foreground">Parcelas</Label>
                            <Select
                              value={String(meta[method].installments)}
                              onValueChange={(value) =>
                                updateMeta(method, { installments: Number(value) })
                              }
                            >
                              <SelectTrigger className="h-9">
                                <SelectValue />
                              </SelectTrigger>
                              <SelectContent>
                                {Array.from({ length: 12 }, (_, index) => index + 1).map(
                                  (installment) => (
                                    <SelectItem key={installment} value={String(installment)}>
                                      {installment}x
                                    </SelectItem>
                                  ),
                                )}
                              </SelectContent>
                            </Select>
                          </div>
                        ) : null}
                        <div className="space-y-1">
                          <Label className="text-[10px] text-muted-foreground">
                            {method === "PIX" ? "ID do PIX (opcional)" : "Final do cartão"}
                          </Label>
                          <Input
                            value={meta[method].identification}
                            onChange={(event) =>
                              updateMeta(method, { identification: event.target.value })
                            }
                            className="h-9"
                            maxLength={60}
                            placeholder={method === "PIX" ? "E2E/ID" : "1234"}
                          />
                        </div>
                      </div>
                    ) : null}

                    {method === "VENDA_A_PRAZO" && amount > 0 ? (
                      <div className="mt-2 space-y-3 border-t border-border/60 pt-3">
                        <div className="space-y-1">
                          <div className="flex items-center justify-between">
                            <Label className="text-[10px] text-muted-foreground">
                              Cliente (obrigatório)
                            </Label>
                            <Button
                              type="button"
                              variant="ghost"
                              size="sm"
                              className="h-7 px-2 text-[11px]"
                              onClick={() => setCustomerDialogOpen(true)}
                            >
                              <UserPlus className="size-3.5" /> Novo cliente
                            </Button>
                          </div>
                          <Select
                            value={customerId || undefined}
                            onValueChange={setCustomerId}
                          >
                            <SelectTrigger className="h-9">
                              <SelectValue placeholder="Selecione o cliente" />
                            </SelectTrigger>
                            <SelectContent>
                              {(customers ?? []).map((customer) => (
                                <SelectItem key={customer.id} value={customer.id}>
                                  {customer.name}
                                  {customer.creditLimitCents !== null
                                    ? ` · limite ${formatBRL(customer.creditLimitCents)}`
                                    : " · sem limite"}
                                </SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                          {selectedCustomer ? (
                            <p
                              className={cn(
                                "text-[11px]",
                                creditInvalid ? "font-semibold text-red-600" : "text-muted-foreground",
                              )}
                            >
                              {selectedCustomer.creditLimitCents === null
                                ? "Cliente sem limite definido."
                                : `Em aberto ${formatBRL(selectedCustomer.openBalanceCents ?? 0)} · disponível ${
                                    availableCredit === null
                                      ? formatBRL(0)
                                      : formatBRL(availableCredit)
                                  }`}
                            </p>
                          ) : null}
                          {creditInvalid ? (
                            <p className="rounded-md bg-red-50 px-2 py-1.5 text-[11px] font-semibold text-red-700">
                              O valor do fiado ultrapassa o limite disponível do cliente.
                            </p>
                          ) : null}
                        </div>
                        <div className="grid gap-2 sm:grid-cols-2">
                          <div className="space-y-1">
                            <Label className="text-[10px] text-muted-foreground">
                              Vencimento
                            </Label>
                            <Input
                              type="date"
                              value={dueDate}
                              min={todayISO()}
                              onChange={(event) => setDueDate(event.target.value)}
                              className="h-9"
                            />
                          </div>
                          <div className="space-y-1">
                            <Label className="text-[10px] text-muted-foreground">
                              Parcelas (opcional)
                            </Label>
                            <Select
                              value={String(meta.VENDA_A_PRAZO.installments)}
                              onValueChange={(value) =>
                                updateMeta("VENDA_A_PRAZO", { installments: Number(value) })
                              }
                            >
                              <SelectTrigger className="h-9">
                                <SelectValue />
                              </SelectTrigger>
                              <SelectContent>
                                {Array.from({ length: 12 }, (_, index) => index + 1).map(
                                  (installment) => (
                                    <SelectItem key={installment} value={String(installment)}>
                                      {installment}x
                                    </SelectItem>
                                  ),
                                )}
                              </SelectContent>
                            </Select>
                          </div>
                        </div>
                      </div>
                    ) : null}
                  </div>
                );
              })}

              {usedMethods > 1 ? (
                <p className="rounded-lg bg-sky-50 px-3 py-2 text-xs text-sky-700">
                  Pagamento dividido com {usedMethods} formas. Confira os valores.
                </p>
              ) : null}
              {cashInvalid ? (
                <p className="rounded-lg bg-red-50 px-3 py-2 text-sm font-semibold text-red-700">
                  O valor recebido em dinheiro não pode ser menor que a parte em dinheiro.
                </p>
              ) : null}
              {excessInvalid ? (
                <p className="rounded-lg bg-red-50 px-3 py-2 text-sm font-semibold text-red-700">
                  O excesso pago precisa ser em dinheiro para gerar troco.
                </p>
              ) : null}
            </div>

            <div className="space-y-3 lg:border-l lg:border-border lg:pl-5">
              <div className="rounded-xl bg-muted/50 p-3">
                <p className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                  {active === "DINHEIRO_RECEBIDO" ? "Valor recebido" : "Valor em edição"}
                </p>
                <p className="mt-1 text-2xl font-bold tabular-nums">
                  {formatBRL(activeValue)}
                </p>
                {active !== "DINHEIRO_RECEBIDO" && remaining > 0 ? (
                  <button
                    type="button"
                    onClick={() => setFieldValue(active, activeValue + remaining)}
                    className="mt-1 text-xs font-semibold text-emerald-700 hover:underline"
                  >
                    + Adicionar restante ({formatBRL(remaining)})
                  </button>
                ) : null}
              </div>

              {active === "DINHEIRO_RECEBIDO" ? (
                <div className="space-y-2">
                  <div className="grid grid-cols-3 gap-1.5">
                    <button
                      type="button"
                      onClick={() => setReceivedShortcut(amounts.DINHEIRO)}
                      className="rounded-lg border border-emerald-200 bg-emerald-50 px-1 py-2 text-[10px] font-bold text-emerald-700"
                    >
                      Exato
                    </button>
                    {[1_000, 2_000, 5_000, 10_000, 20_000].map((value) => (
                      <button
                        key={value}
                        type="button"
                        onClick={() => setReceivedShortcut(value)}
                        className="rounded-lg border border-border bg-card px-1 py-2 text-[10px] font-semibold tabular-nums hover:bg-muted"
                      >
                        {formatBRL(value)}
                      </button>
                    ))}
                  </div>
                  <p className="text-[10px] text-muted-foreground">
                    O troco é calculado só sobre a parte paga em dinheiro.
                  </p>
                </div>
              ) : null}

              <MoneyPad
                valueCents={activeValue}
                onChange={(value) => setFieldValue(active, value)}
                compact
              />

              <Button
                type="button"
                className="w-full"
                size="lg"
                disabled={!canFinish}
                onClick={() => void finalize()}
              >
                {submitting ? (
                  <Loader2 className="size-4 animate-spin" />
                ) : (
                  <ReceiptText className="size-4" />
                )}
                Finalizar venda
              </Button>
              <p className="text-center text-[10px] text-muted-foreground">
                Dinheiro: troco automático. Crédito: parcelas de 1 a 12x. Prazo: conta a
                receber no cliente.
              </p>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      <CustomerFormDialog
        key={customerDialogOpen ? "customer-open" : "customer-closed"}
        open={customerDialogOpen}
        onOpenChange={setCustomerDialogOpen}
        onSaved={(customer) => {
          setCustomerId(customer.id);
          void mutateCustomers();
        }}
      />
    </>
  );
}
