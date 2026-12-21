"use client";

import { useState } from "react";
import { HandCoins, Loader2, Wallet } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { CurrencyInput } from "@/components/ui/currency-input";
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
import { api, ApiError } from "@/lib/api";
import { formatBRL } from "@/lib/format";
import type { AccountReceivable, PaymentMethod } from "@/lib/types";

const methods: Array<{ value: PaymentMethod; label: string }> = [
  { value: "DINHEIRO", label: "Dinheiro" },
  { value: "PIX", label: "PIX" },
  { value: "DEBITO", label: "Débito" },
  { value: "CREDITO", label: "Crédito" },
  { value: "OUTRO", label: "Outro" },
];

interface ReceivePaymentDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  receivable: AccountReceivable | null;
  onReceived: (result: { receiptNumber: number; remainingCents: number }) => void;
}

export function ReceivePaymentDialog({
  open,
  onOpenChange,
  receivable,
  onReceived,
}: ReceivePaymentDialogProps) {
  const [amount, setAmount] = useState(0);
  const [method, setMethod] = useState<PaymentMethod>("DINHEIRO");
  const [note, setNote] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const remaining = receivable
    ? Math.max(0, receivable.amountCents - (receivable.paidCents ?? 0))
    : 0;

  async function submit() {
    if (!receivable) return;
    if (amount <= 0) {
      toast.error("Informe o valor a receber.");
      return;
    }
    if (amount > remaining) {
      toast.error(`O valor é maior que o saldo em aberto (${formatBRL(remaining)}).`);
      return;
    }
    setSubmitting(true);
    try {
      const result = await api.post<{
        receiptNumber: number;
        remainingCents: number;
      }>(`/receivables/${receivable.id}/receive`, {
        amountCents: amount,
        paymentMethod: method,
        note: note.trim() || null,
      });
      toast.success(
        result.remainingCents === 0
          ? "Conta a prazo quitada. Recibo gerado."
          : `Recebimento parcial registrado. Restam ${formatBRL(result.remainingCents)}.`,
      );
      setAmount(0);
      setNote("");
      onReceived(result);
      onOpenChange(false);
    } catch (error) {
      toast.error(
        error instanceof ApiError ? error.message : "Não foi possível registrar o recebimento.",
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <div className="mb-1 flex size-10 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700">
            <HandCoins className="size-5" />
          </div>
          <DialogTitle>Receber pagamento</DialogTitle>
          <DialogDescription>
            {receivable?.customer?.name ??
              "Conta a prazo"}{" "}
            {receivable ? `· venda #${String(receivable.sale.number).padStart(6, "0")}` : ""}
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          <div className="grid grid-cols-3 gap-2">
            <div className="rounded-xl bg-muted/60 p-3">
              <p className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
                Total
              </p>
              <p className="mt-1 text-base font-bold tabular-nums">
                {formatBRL(receivable?.amountCents ?? 0)}
              </p>
            </div>
            <div className="rounded-xl bg-muted/60 p-3">
              <p className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
                Recebido
              </p>
              <p className="mt-1 text-base font-bold tabular-nums text-emerald-700">
                {formatBRL(receivable?.paidCents ?? 0)}
              </p>
            </div>
            <div className="rounded-xl bg-amber-50 p-3">
              <p className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
                Saldo
              </p>
              <p className="mt-1 text-base font-bold tabular-nums text-amber-700">
                {formatBRL(remaining)}
              </p>
            </div>
          </div>

          <div className="space-y-2">
            <Label htmlFor="receive-amount">Valor a receber</Label>
            <div className="flex gap-2">
              <CurrencyInput
                id="receive-amount"
                value={amount}
                onValueChange={setAmount}
                className="h-12 text-lg font-bold"
              />
              <Button
                type="button"
                variant="outline"
                className="h-12"
                onClick={() => setAmount(remaining)}
              >
                <Wallet className="size-4" /> Total
              </Button>
            </div>
            <p className="text-[11px] text-muted-foreground">
              Você pode receber menos que o saldo total (pagamento parcial).
            </p>
          </div>

          <div className="space-y-2">
            <Label htmlFor="receive-method">Forma de pagamento</Label>
            <Select value={method} onValueChange={(value) => setMethod(value as PaymentMethod)}>
              <SelectTrigger id="receive-method" className="h-12">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {methods.map((option) => (
                  <SelectItem key={option.value} value={option.value}>
                    {option.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <p className="text-[11px] text-muted-foreground">
              Recebimentos em dinheiro entram no caixa aberto; as demais formas ficam no
              histórico.
            </p>
          </div>

          <div className="space-y-2">
            <Label htmlFor="receive-note">Observação (opcional)</Label>
            <Input
              id="receive-note"
              value={note}
              onChange={(event) => setNote(event.target.value)}
              maxLength={200}
              placeholder="Ex.: pagamento no caixa 2"
            />
          </div>
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Voltar
          </Button>
          <Button disabled={submitting || amount <= 0} onClick={() => void submit()}>
            {submitting ? <Loader2 className="size-4 animate-spin" /> : null}
            Confirmar recebimento
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
