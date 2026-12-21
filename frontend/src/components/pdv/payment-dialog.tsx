"use client";

import { useMemo, useState } from "react";
import useSWR from "swr";
import {
  ArrowLeft,
  Banknote,
  CalendarClock,
  Check,
  CreditCard,
  Loader2,
  Pencil,
  Plus,
  QrCode,
  UserPlus,
} from "lucide-react";
import { toast } from "sonner";
import { CustomerFormDialog } from "@/components/customers/customer-form-dialog";
import { MoneyPad } from "@/components/ui/money-pad";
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { api } from "@/lib/api";
import { formatBRL, todayISO } from "@/lib/format";
import { authorizePayment } from "@/lib/payment-gateway";
import type { Customer, Sale } from "@/lib/types";
import { cn } from "@/lib/utils";

export type PayMethod = "DINHEIRO" | "PIX" | "DEBITO" | "CREDITO" | "VENDA_A_PRAZO";

export interface PaymentInput {
  method: PayMethod;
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

const methods: Array<{
  method: PayMethod;
  label: string;
  icon: typeof Banknote;
  hint: string;
}> = [
  { method: "DINHEIRO", label: "Dinheiro", icon: Banknote, hint: "Informe o valor recebido" },
  { method: "PIX", label: "PIX", icon: QrCode, hint: "Valor exato, sem troco" },
  { method: "DEBITO", label: "Débito", icon: CreditCard, hint: "Valor exato, sem troco" },
  { method: "CREDITO", label: "Crédito", icon: CreditCard, hint: "1 a 12 parcelas" },
  {
    method: "VENDA_A_PRAZO",
    label: "A Prazo",
    icon: CalendarClock,
    hint: "Exige cliente e vencimento",
  },
];

const zeroAmounts = (): Record<PayMethod, number> => ({
  DINHEIRO: 0,
  PIX: 0,
  DEBITO: 0,
  CREDITO: 0,
  VENDA_A_PRAZO: 0,
});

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
  const [step, setStep] = useState<"method" | "amount">("method");
  const [activeMethod, setActiveMethod] = useState<PayMethod>(initialMethod);
  const [amounts, setAmounts] = useState<Record<PayMethod, number>>(() => {
    const amounts = zeroAmounts();
    if (totalCents > 0) amounts[initialMethod] = totalCents;
    return amounts;
  });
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
  const [submitting, setSubmitting] = useState(false);
  const [customerId, setCustomerId] = useState("");
  const [dueDate, setDueDate] = useState(addDaysISO(30));
  const [customerDialogOpen, setCustomerDialogOpen] = useState(false);

  const { data: customers, mutate: mutateCustomers } = useSWR<Customer[]>(
    open ? "/customers?active=true&pageSize=100" : null,
    (path: string) => api.get<Customer[]>(path),
  );

  function resetPayment() {
    const next = zeroAmounts();
    if (totalCents > 0) next[initialMethod] = totalCents;
    setStep("method");
    setActiveMethod(initialMethod);
    setAmounts(next);
    setMeta({
      DINHEIRO: { installments: 1, identification: "" },
      PIX: { installments: 1, identification: "" },
      DEBITO: { installments: 1, identification: "" },
      CREDITO: { installments: 1, identification: "" },
      VENDA_A_PRAZO: { installments: 1, identification: "" },
    });
    setCashReceived(0);
    setReceivedExplicit(false);
    setCustomerId("");
    setDueDate(addDaysISO(30));
    setSubmitting(false);
  }

  const appliedCents = useMemo(
    () => Object.values(amounts).reduce((acc, value) => acc + value, 0),
    [amounts],
  );
  const remainingCents = totalCents - appliedCents;
  const excessCents = Math.max(0, appliedCents - totalCents);
  const cashNetApplied = Math.max(0, amounts.DINHEIRO - excessCents);
  const effectiveReceived = receivedExplicit ? cashReceived : amounts.DINHEIRO;
  const changeCents =
    amounts.DINHEIRO > 0 ? Math.max(0, effectiveReceived - cashNetApplied) : 0;
  const cashInvalid = amounts.DINHEIRO > 0 && effectiveReceived < cashNetApplied;
  const excessInvalid =
    excessCents > 0 && (amounts.DINHEIRO === 0 || excessCents > amounts.DINHEIRO);

  const selectedCustomer = (customers ?? []).find((customer) => customer.id === customerId);
  const creditLimit = selectedCustomer?.creditLimitCents ?? null;
  const availableCredit = selectedCustomer
    ? (selectedCustomer.availableCreditCents ?? null)
    : null;
  const creditInvalid =
    amounts.VENDA_A_PRAZO > 0 &&
    creditLimit !== null &&
    availableCredit !== null &&
    amounts.VENDA_A_PRAZO > availableCredit;

  const activeAmount = amounts[activeMethod] ?? 0;
  const usedMethods = Object.values(amounts).filter((value) => value > 0).length;

  const canFinish =
    appliedCents >= totalCents &&
    !cashInvalid &&
    !excessInvalid &&
    !creditInvalid &&
    (amounts.VENDA_A_PRAZO === 0 || (Boolean(customerId) && Boolean(dueDate)));

  function chooseMethod(method: PayMethod) {
    setActiveMethod(method);
    // Se a forma escolhida ainda não tem valor e o total já está coberto por
    // outra forma, o valor migra para ela ("paguei tudo no PIX/a prazo").
    // Com restante > 0 o operador está dividindo: o valor é digitado no passo 2.
    if (amounts[method] === 0 && remainingCents === 0 && totalCents > 0) {
      const next = zeroAmounts();
      next[method] = totalCents;
      setAmounts(next);
    }
    setStep("amount");
  }

  function quickAddRemaining(method: PayMethod) {
    if (totalCents <= 0) return;
    if (remainingCents > 0) {
      // ainda falta valor: esta forma recebe só a parte que falta (pagamento dividido)
      setAmounts((current) => ({ ...current, [method]: current[method] + remainingCents }));
    } else {
      // o total já está coberto: o valor migra para esta forma
      const next = zeroAmounts();
      next[method] = totalCents;
      setAmounts(next);
    }
    setActiveMethod(method);
    setStep("amount");
  }

  function setActiveAmount(value: number) {
    setAmounts((current) => ({ ...current, [activeMethod]: Math.max(0, value) }));
  }

  function updateMeta(
    method: PayMethod,
    patch: Partial<{ installments: number; identification: string }>,
  ) {
    setMeta((current) => ({ ...current, [method]: { ...current[method], ...patch } }));
  }

  function setReceived(value: number) {
    setCashReceived(value);
    setReceivedExplicit(true);
  }

  async function finalize() {
    if (remainingCents > 0) {
      toast.error(`Faltam ${formatBRL(remainingCents)} para completar o pagamento.`);
      return;
    }
    if (excessInvalid) {
      toast.error("O valor excedente só pode vir do dinheiro (troco).");
      return;
    }
    if (cashInvalid) {
      toast.error("O valor recebido em dinheiro é menor que a parte aplicada.");
      return;
    }
    if (amounts.VENDA_A_PRAZO > 0 && !customerId) {
      toast.error("Selecione o cliente da venda a prazo.");
      return;
    }
    if (amounts.VENDA_A_PRAZO > 0 && !dueDate) {
      toast.error("Informe o vencimento do fiado.");
      return;
    }
    if (creditInvalid) {
      toast.error("Limite de crédito do cliente insuficiente.");
      return;
    }

    setSubmitting(true);
    try {
      const payments: PaymentInput[] = [];
      for (const method of methods) {
        const amount = amounts[method.method];
        if (amount <= 0) continue;
        const authorization = await authorizePayment({
          method: method.method,
          amountCents: amount,
          installments:
            method.method === "CREDITO" || method.method === "VENDA_A_PRAZO"
              ? meta[method.method].installments
              : undefined,
          identification: meta[method.method].identification.trim() || undefined,
        });
        payments.push({
          method: method.method,
          amountCents: amount,
          ...(method.method === "DINHEIRO"
            ? { receivedCents: Math.max(effectiveReceived, amount) }
            : {}),
          ...(method.method === "CREDITO" || method.method === "VENDA_A_PRAZO"
            ? { installments: meta[method.method].installments }
            : {}),
          ...(meta[method.method].identification.trim()
            ? { identification: meta[method.method].identification.trim() }
            : authorization.gatewayReference
              ? { identification: authorization.gatewayReference }
              : {}),
        });
      }

      const sale = await submit(payments, {
        ...(amounts.VENDA_A_PRAZO > 0 ? { customerId } : {}),
        ...(amounts.VENDA_A_PRAZO > 0 ? { receivableDueDate: dueDate } : {}),
      });
      resetPayment();
      onSuccess(sale);
      onOpenChange(false);
    } catch (error) {
      toast.error(
        error instanceof Error
          ? error.message
          : "Não foi possível concluir a venda. Tente novamente.",
      );
    } finally {
      setSubmitting(false);
    }
  }

  function handleKeyDown(event: React.KeyboardEvent<HTMLDivElement>) {
    const target = event.target as HTMLElement | null;
    const typing =
      target && (/^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName) || target.isContentEditable);
    if (typing) return;

    if (step === "method") {
      const index = Number(event.key);
      if (Number.isInteger(index) && index >= 1 && index <= methods.length) {
        event.preventDefault();
        chooseMethod(methods[index - 1].method);
        return;
      }
      if (event.key === "ArrowDown" || event.key === "ArrowRight") {
        event.preventDefault();
        const currentIndex = methods.findIndex((item) => item.method === activeMethod);
        setActiveMethod(methods[(currentIndex + 1) % methods.length].method);
        return;
      }
      if (event.key === "ArrowUp" || event.key === "ArrowLeft") {
        event.preventDefault();
        const currentIndex = methods.findIndex((item) => item.method === activeMethod);
        setActiveMethod(methods[(currentIndex - 1 + methods.length) % methods.length].method);
        return;
      }
      if (event.key === "Enter") {
        event.preventDefault();
        chooseMethod(activeMethod);
        return;
      }
      return;
    }

    if (event.key === "Enter") {
      event.preventDefault();
      if (canFinish) void finalize();
    }
  }

  const activeMeta = methods.find((item) => item.method === activeMethod);
  const ActiveIcon = activeMeta?.icon ?? Banknote;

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
          className="max-w-3xl p-0"
          onKeyDown={handleKeyDown}
          onOpenAutoFocus={(event) => event.preventDefault()}
        >
          {step === "method" ? (
            <>
              <div className="border-b border-border px-6 pb-4 pt-6">
                <DialogHeader>
                  <DialogTitle className="text-2xl">Forma de pagamento</DialogTitle>
                  <DialogDescription>
                    {itemCount} item(ns) · total de {formatBRL(totalCents)}
                  </DialogDescription>
                </DialogHeader>

                <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3">
                  {methods.map((item, index) => {
                    const amount = amounts[item.method];
                    const selected = activeMethod === item.method;
                    return (
                      <button
                        key={item.method}
                        type="button"
                        onClick={() => chooseMethod(item.method)}
                        className={cn(
                          "relative flex h-32 flex-col items-center justify-center gap-2 rounded-2xl border-2 text-center transition",
                          selected
                            ? "border-emerald-500 bg-emerald-50"
                            : "border-border bg-card hover:border-emerald-300 hover:bg-muted/40",
                          item.method === "VENDA_A_PRAZO" && "col-span-2 sm:col-span-1",
                        )}
                      >
                        <span
                          className={cn(
                            "absolute left-3 top-3 flex size-7 items-center justify-center rounded-lg text-xs font-bold",
                            selected
                              ? "bg-emerald-600 text-white"
                              : "bg-muted text-muted-foreground",
                          )}
                        >
                          {index + 1}
                        </span>
                        <item.icon
                          className={cn(
                            "size-8",
                            selected ? "text-emerald-700" : "text-muted-foreground",
                          )}
                        />
                        <span className="text-base font-bold">{item.label}</span>
                        {amount > 0 ? (
                          <span className="text-sm font-bold tabular-nums text-emerald-700">
                            {formatBRL(amount)}
                          </span>
                        ) : (
                          <span className="px-2 text-[11px] leading-tight text-muted-foreground">
                            {item.hint}
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>

                <div className="mt-4 flex flex-wrap items-center gap-2">
                  <span className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                    Dividir pagamento:
                  </span>
                  {methods.map((item) =>
                    amounts[item.method] === 0 ? (
                      <button
                        key={item.method}
                        type="button"
                        disabled={totalCents <= 0}
                        onClick={() => quickAddRemaining(item.method)}
                        className="rounded-lg border border-border bg-card px-2.5 py-1 text-[11px] font-semibold transition hover:border-emerald-300 hover:bg-emerald-50 hover:text-emerald-700 disabled:opacity-40"
                      >
                        + {item.label} {formatBRL(remainingCents > 0 ? remainingCents : totalCents)}
                      </button>
                    ) : null,
                  )}
                  {remainingCents <= 0 && totalCents > 0 ? (
                    <span className="text-[11px] text-muted-foreground">
                      Ajuste o valor de uma forma para dividir o pagamento.
                    </span>
                  ) : null}
                </div>
              </div>

              <div className="grid gap-3 px-6 py-4 sm:grid-cols-3">
                <div className="rounded-xl bg-muted/60 p-3">
                  <p className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
                    Total da venda
                  </p>
                  <p className="mt-1 text-2xl font-bold tabular-nums">
                    {formatBRL(totalCents)}
                  </p>
                </div>
                <div className="rounded-xl bg-muted/60 p-3">
                  <p className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
                    Pago
                  </p>
                  <p className="mt-1 text-2xl font-bold tabular-nums text-emerald-700">
                    {formatBRL(appliedCents)}
                  </p>
                </div>
                <div
                  className={cn(
                    "rounded-xl p-3",
                    remainingCents > 0 ? "bg-amber-50" : "bg-emerald-50",
                  )}
                >
                  <p className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
                    {remainingCents > 0 ? "Falta" : "Completo"}
                  </p>
                  <p
                    className={cn(
                      "mt-1 text-2xl font-bold tabular-nums",
                      remainingCents > 0 ? "text-amber-700" : "text-emerald-700",
                    )}
                  >
                    {formatBRL(Math.max(0, remainingCents))}
                  </p>
                </div>
              </div>

              <DialogFooter className="border-t border-border px-6 py-4">
                <Button variant="outline" onClick={() => onOpenChange(false)}>
                  Cancelar
                </Button>
                <Button variant="outline" onClick={() => chooseMethod(activeMethod)}>
                  <Pencil className="size-4" /> Informar valor
                </Button>
                <Button
                  disabled={!canFinish || submitting}
                  onClick={() => void finalize()}
                  className="h-11"
                >
                  {submitting ? (
                    <Loader2 className="size-4 animate-spin" />
                  ) : (
                    <Check className="size-4" />
                  )}
                  Finalizar venda
                </Button>
              </DialogFooter>
            </>
          ) : (
            <>
              <div className="border-b border-border px-6 pb-4 pt-6">
                <DialogHeader>
                  <div className="flex items-center gap-3">
                    <span className="flex size-12 items-center justify-center rounded-2xl bg-emerald-600 text-white">
                      <ActiveIcon className="size-6" />
                    </span>
                    <div>
                      <DialogTitle className="text-2xl">{activeMeta?.label}</DialogTitle>
                      <DialogDescription>{activeMeta?.hint}</DialogDescription>
                    </div>
                  </div>
                </DialogHeader>

                <div className="mt-4 grid grid-cols-3 gap-2">
                  <div className="rounded-xl bg-muted/60 p-3">
                    <p className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
                      Total
                    </p>
                    <p className="mt-1 text-xl font-bold tabular-nums">
                      {formatBRL(totalCents)}
                    </p>
                  </div>
                  <div className="rounded-xl bg-muted/60 p-3">
                    <p className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
                      Pago
                    </p>
                    <p className="mt-1 text-xl font-bold tabular-nums text-emerald-700">
                      {formatBRL(appliedCents)}
                    </p>
                  </div>
                  <div
                    className={cn(
                      "rounded-xl p-3",
                      remainingCents > 0 ? "bg-amber-50" : "bg-emerald-50",
                    )}
                  >
                    <p className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
                      {remainingCents > 0 ? "Falta" : "Completo"}
                    </p>
                    <p
                      className={cn(
                        "mt-1 text-xl font-bold tabular-nums",
                        remainingCents > 0 ? "text-amber-700" : "text-emerald-700",
                      )}
                    >
                      {formatBRL(Math.max(0, remainingCents))}
                    </p>
                  </div>
                </div>
              </div>

              <div className="grid gap-5 px-6 py-5 lg:grid-cols-[1fr_320px]">
                <div className="space-y-4">
                  <div className="rounded-2xl bg-sidebar p-5 text-white">
                    <p className="text-[11px] font-bold uppercase tracking-widest text-slate-400">
                      Valor desta forma
                    </p>
                    <p className="mt-1 text-4xl font-extrabold tabular-nums">
                      {formatBRL(activeAmount)}
                    </p>
                    {activeMethod === "DINHEIRO" ? (
                      <div className="mt-3 rounded-xl bg-white/10 p-3">
                        <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-300">
                          Troco
                        </p>
                        <p className="text-3xl font-extrabold tabular-nums text-emerald-300">
                          {formatBRL(changeCents)}
                        </p>
                      </div>
                    ) : null}
                  </div>

                  {activeMethod === "DINHEIRO" ? (
                    <div className="space-y-2">
                      <Label className="text-xs text-muted-foreground">
                        Valor recebido pelo cliente
                      </Label>
                      <div className="flex gap-2">
                        <Input
                          value={(effectiveReceived / 100).toFixed(2).replace(".", ",")}
                          onChange={(event) => {
                            const cleaned = event.target.value.replace(/[^\d,.]/g, "");
                            const value = Number(cleaned.replace(",", ".")) || 0;
                            setReceived(Math.round(value * 100));
                          }}
                          inputMode="decimal"
                          className="h-12 text-lg font-bold tabular-nums"
                          aria-label="Valor recebido em dinheiro"
                        />
                        <Button
                          type="button"
                          variant="outline"
                          className="h-12"
                          onClick={() => setReceived(Math.max(activeAmount, effectiveReceived))}
                        >
                          Exato
                        </Button>
                      </div>
                      <div className="grid grid-cols-3 gap-2 sm:grid-cols-6">
                        {[1_000, 2_000, 5_000, 10_000, 20_000, 50_000].map((value) => (
                          <button
                            key={value}
                            type="button"
                            onClick={() => setReceived(value)}
                            className="rounded-lg border border-border bg-card px-2 py-2 text-xs font-bold tabular-nums transition hover:border-emerald-300 hover:bg-emerald-50 hover:text-emerald-700"
                          >
                            {formatBRL(value)}
                          </button>
                        ))}
                      </div>
                      {cashInvalid ? (
                        <p className="rounded-lg bg-red-50 px-3 py-2 text-xs font-semibold text-red-700">
                          O valor recebido não pode ser menor que o valor aplicado.
                        </p>
                      ) : null}
                    </div>
                  ) : null}

                  {activeMethod === "PIX" || activeMethod === "DEBITO" ? (
                    <div className="space-y-1">
                      <Label className="text-xs text-muted-foreground">
                        {activeMethod === "PIX"
                          ? "ID do comprovante PIX (opcional)"
                          : "Final do cartão / comprovante (opcional)"}
                      </Label>
                      <Input
                        value={meta[activeMethod].identification}
                        onChange={(event) =>
                          updateMeta(activeMethod, { identification: event.target.value })
                        }
                        maxLength={60}
                        className="h-12"
                        placeholder={activeMethod === "PIX" ? "E2E / ID do PIX" : "1234"}
                      />
                      <p className="text-[11px] text-muted-foreground">
                        Registramos a forma e o identificador informado. A integração com o
                        adquirente entra depois, no ponto de encaixe do gateway.
                      </p>
                    </div>
                  ) : null}

                  {activeMethod === "CREDITO" ? (
                    <div className="space-y-1">
                      <Label className="text-xs text-muted-foreground">Parcelas</Label>
                      <Select
                        value={String(meta.CREDITO.installments)}
                        onValueChange={(value) =>
                          updateMeta("CREDITO", { installments: Number(value) })
                        }
                      >
                        <SelectTrigger className="h-12">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          {Array.from({ length: 12 }, (_, index) => index + 1).map((value) => (
                            <SelectItem key={value} value={String(value)}>
                              {value}x
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                  ) : null}

                  {activeMethod === "VENDA_A_PRAZO" ? (
                    <div className="space-y-3">
                      <div className="space-y-1">
                        <div className="flex items-center justify-between">
                          <Label className="text-xs text-muted-foreground">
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
                          value={customerId || "none"}
                          onValueChange={(value) =>
                            setCustomerId(value === "none" ? "" : value)
                          }
                        >
                          <SelectTrigger className="h-12">
                            <SelectValue placeholder="Selecione o cliente" />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="none" disabled>
                              Selecione o cliente
                            </SelectItem>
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
                              creditInvalid
                                ? "font-semibold text-red-600"
                                : "text-muted-foreground",
                            )}
                          >
                            {selectedCustomer.creditLimitCents === null
                              ? "Cliente sem limite definido."
                              : `Em aberto ${formatBRL(selectedCustomer.openBalanceCents ?? 0)} · disponível ${formatBRL(availableCredit ?? 0)}`}
                          </p>
                        ) : null}
                        {creditInvalid ? (
                          <p className="rounded-md bg-red-50 px-2 py-1.5 text-[11px] font-semibold text-red-700">
                            O valor do fiado ultrapassa o limite disponível do cliente.
                          </p>
                        ) : null}
                      </div>
                      <div className="grid gap-3 sm:grid-cols-2">
                        <div className="space-y-1">
                          <Label className="text-xs text-muted-foreground">Vencimento</Label>
                          <Input
                            type="date"
                            value={dueDate}
                            min={todayISO()}
                            onChange={(event) => setDueDate(event.target.value)}
                            className="h-12"
                          />
                        </div>
                        <div className="space-y-1">
                          <Label className="text-xs text-muted-foreground">Parcelas</Label>
                          <Select
                            value={String(meta.VENDA_A_PRAZO.installments)}
                            onValueChange={(value) =>
                              updateMeta("VENDA_A_PRAZO", { installments: Number(value) })
                            }
                          >
                            <SelectTrigger className="h-12">
                              <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                              {Array.from({ length: 12 }, (_, index) => index + 1).map((value) => (
                                <SelectItem key={value} value={String(value)}>
                                  {value}x
                                </SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                        </div>
                      </div>
                    </div>
                  ) : null}
                </div>

                <div className="space-y-3">
                  <MoneyPad
                    valueCents={activeAmount}
                    onChange={setActiveAmount}
                    compact
                    showDisplay={false}
                  />

                  {usedMethods > 1 ? (
                    <p className="rounded-lg bg-sky-50 px-3 py-2 text-xs font-semibold text-sky-700">
                      Pagamento dividido em {usedMethods} formas.
                    </p>
                  ) : null}
                  {excessInvalid ? (
                    <p className="rounded-lg bg-red-50 px-3 py-2 text-xs font-semibold text-red-700">
                      O valor excedente só pode vir do dinheiro (troco).
                    </p>
                  ) : null}

                  <Button
                    type="button"
                    variant="outline"
                    className="h-12 w-full"
                    onClick={() => setStep("method")}
                  >
                    <Plus className="size-4" /> Adicionar outra forma
                  </Button>
                </div>
              </div>

              <DialogFooter className="border-t border-border px-6 py-4">
                <Button variant="outline" onClick={() => setStep("method")}>
                  <ArrowLeft className="size-4" /> Formas
                </Button>
                <Button
                  disabled={!canFinish || submitting}
                  onClick={() => void finalize()}
                  className="h-12 text-base"
                >
                  {submitting ? (
                    <Loader2 className="size-4 animate-spin" />
                  ) : (
                    <Check className="size-4" />
                  )}
                  Finalizar venda
                </Button>
              </DialogFooter>
            </>
          )}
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
