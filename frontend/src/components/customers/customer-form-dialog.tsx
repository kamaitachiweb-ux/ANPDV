"use client";

import { useState } from "react";
import { Loader2, UserPlus } from "lucide-react";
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
import { api, ApiError } from "@/lib/api";
import type { Customer } from "@/lib/types";
import { cn } from "@/lib/utils";

interface CustomerFormDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  customer?: Customer | null;
  onSaved: (customer: Customer) => void;
}

export function CustomerFormDialog({
  open,
  onOpenChange,
  customer,
  onSaved,
}: CustomerFormDialogProps) {
  const [name, setName] = useState(customer?.name ?? "");
  const [document, setDocument] = useState(customer?.document ?? "");
  const [phone, setPhone] = useState(customer?.phone ?? "");
  const [email, setEmail] = useState(customer?.email ?? "");
  const [hasLimit, setHasLimit] = useState(
    customer ? customer.creditLimitCents !== null : false,
  );
  const [creditLimitCents, setCreditLimitCents] = useState(
    customer?.creditLimitCents ?? 0,
  );
  const [saving, setSaving] = useState(false);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (name.trim().length < 2) {
      toast.error("Informe o nome do cliente.");
      return;
    }
    setSaving(true);
    try {
      const payload = {
        name: name.trim(),
        document: document.trim() || null,
        phone: phone.trim() || null,
        email: email.trim() || null,
        creditLimitCents: hasLimit ? creditLimitCents : null,
      };
      const saved = customer
        ? await api.patch<Customer>(`/customers/${customer.id}`, payload)
        : await api.post<Customer>("/customers", payload);
      toast.success(customer ? "Cliente atualizado." : "Cliente cadastrado.");
      onSaved(saved);
      onOpenChange(false);
    } catch (error) {
      toast.error(
        error instanceof ApiError ? error.message : "Não foi possível salvar o cliente.",
      );
    } finally {
      setSaving(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <div className="mb-1 flex size-10 items-center justify-center rounded-xl bg-sky-50 text-sky-600">
            <UserPlus className="size-5" />
          </div>
          <DialogTitle>{customer ? "Editar cliente" : "Novo cliente"}</DialogTitle>
          <DialogDescription>
            O cliente é obrigatório para venda a prazo. O limite de crédito é opcional.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={submit} className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="customer-name">Nome</Label>
            <Input
              id="customer-name"
              value={name}
              onChange={(event) => setName(event.target.value)}
              autoFocus
              required
            />
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="customer-document">CPF/CNPJ (opcional)</Label>
              <Input
                id="customer-document"
                value={document}
                onChange={(event) => setDocument(event.target.value)}
                inputMode="numeric"
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="customer-phone">Telefone</Label>
              <Input
                id="customer-phone"
                value={phone}
                onChange={(event) => setPhone(event.target.value)}
              />
            </div>
          </div>
          <div className="space-y-2">
            <Label htmlFor="customer-email">E-mail (opcional)</Label>
            <Input
              id="customer-email"
              type="email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
            />
          </div>

          <button
            type="button"
            onClick={() => setHasLimit((value) => !value)}
            className={cn(
              "flex w-full items-center justify-between rounded-xl border px-3 py-2.5 text-sm",
              hasLimit ? "border-sky-200 bg-sky-50" : "border-border",
            )}
          >
            <span className="font-medium">Definir limite de crédito</span>
            <span
              className={cn(
                "flex h-5 w-9 items-center rounded-full p-0.5 transition",
                hasLimit ? "bg-sky-500" : "bg-zinc-300",
              )}
            >
              <span
                className={cn(
                  "size-4 rounded-full bg-white shadow transition",
                  hasLimit ? "translate-x-4" : "translate-x-0",
                )}
              />
            </span>
          </button>
          {hasLimit ? (
            <div className="space-y-2">
              <Label htmlFor="customer-limit">Limite de crédito</Label>
              <CurrencyInput
                id="customer-limit"
                value={creditLimitCents}
                onValueChange={setCreditLimitCents}
              />
              <p className="text-[11px] text-muted-foreground">
                O sistema bloqueia nova venda a prazo quando o saldo em aberto ultrapassar
                este limite.
              </p>
            </div>
          ) : (
            <p className="rounded-lg bg-muted/60 px-3 py-2 text-[11px] text-muted-foreground">
              Sem limite definido: as vendas a prazo serão aceitas, mas o saldo ficará em
              aberto até o recebimento.
            </p>
          )}

          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancelar
            </Button>
            <Button type="submit" disabled={saving}>
              {saving ? <Loader2 className="size-4 animate-spin" /> : null}
              {customer ? "Salvar cliente" : "Cadastrar cliente"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
