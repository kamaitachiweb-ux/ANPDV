"use client";

import { useMemo, useState } from "react";
import useSWR from "swr";
import Link from "next/link";
import {
  CheckCircle2,
  Filter,
  HandCoins,
  Loader2,
  RefreshCw,
  Search,
  UserPlus,
  Wallet,
} from "lucide-react";
import { toast } from "sonner";
import { CustomerFormDialog } from "@/components/customers/customer-form-dialog";
import { PageHeader } from "@/components/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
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
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { api, ApiError } from "@/lib/api";
import { useAuth } from "@/lib/auth-context";
import {
  formatBRL,
  formatDate,
  formatDocument,
  paymentLabel,
  receivableStatusLabel,
} from "@/lib/format";
import { isSalesRole } from "@/lib/permissions";
import { refreshCash, refreshDashboard, refreshReceivables } from "@/lib/swr-helpers";
import type { AccountReceivable, PaginationMeta, PaymentMethod } from "@/lib/types";
import { cn } from "@/lib/utils";

const receiveMethods: Array<{ value: PaymentMethod; label: string }> = [
  { value: "DINHEIRO", label: "Dinheiro" },
  { value: "PIX", label: "PIX" },
  { value: "DEBITO", label: "DÃ©bito" },
  { value: "CREDITO", label: "CrÃ©dito" },
  { value: "OUTRO", label: "Outro" },
];

export default function ReceivablesPage() {
  const { user } = useAuth();
  const allowed = isSalesRole(user?.role);

  const [status, setStatus] = useState("open");
  const [query, setQuery] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [page, setPage] = useState(1);
  const [receiveTarget, setReceiveTarget] = useState<AccountReceivable | null>(null);
  const [method, setMethod] = useState<PaymentMethod>("DINHEIRO");
  const [submitting, setSubmitting] = useState(false);
  const [customerDialogOpen, setCustomerDialogOpen] = useState(false);

  const key = useMemo(() => {
    const params = new URLSearchParams({
      status,
      page: String(page),
      pageSize: "15",
    });
    if (query.trim()) params.set("q", query.trim());
    if (from) params.set("from", from);
    if (to) params.set("to", to);
    return `/receivables?${params.toString()}`;
  }, [status, from, to, query, page]);

  const { data, error, isLoading, isValidating, mutate } = useSWR<{
    data: AccountReceivable[];
    meta?: PaginationMeta;
  }>(allowed ? key : null, (path: string) => api.getWithMeta<AccountReceivable[]>(path));

  if (!allowed) {
    return (
      <Card className="mx-auto mt-10 max-w-md p-8 text-center">
        <HandCoins className="mx-auto size-10 text-muted-foreground/50" />
        <h1 className="mt-3 text-lg font-bold">Acesso restrito</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          O estoquista nÃ£o opera contas a receber.
        </p>
      </Card>
    );
  }

  const receivables = data?.data ?? [];
  const openAmount = receivables
    .filter((row) => row.status !== "PAGO")
    .reduce((acc, row) => acc + row.amountCents, 0);
  const totalPages = Math.max(1, Math.ceil((data?.meta?.total ?? 0) / 15));

  async function receive() {
    if (!receiveTarget) return;
    setSubmitting(true);
    try {
      await api.post(`/receivables/${receiveTarget.id}/receive`, {
        paymentMethod: method,
      });
      toast.success(
        method === "DINHEIRO"
          ? "Fiado recebido em dinheiro e lanÃ§ado no caixa."
          : `Fiado recebido via ${paymentLabel(method)}.`,
      );
      setReceiveTarget(null);
      await Promise.all([mutate(), refreshReceivables(), refreshCash(), refreshDashboard()]);
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : "NÃ£o foi possÃ­vel receber o fiado.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="space-y-5">
      <PageHeader
        title="Contas a Receber"
        description="Vendas a prazo em aberto, vencimentos e baixa no caixa."
        actions={
          <>
            <Button variant="outline" onClick={() => void mutate()}>
              <RefreshCw className={cn("size-4", isValidating && "animate-spin")} /> Atualizar
            </Button>
            <Button variant="outline" onClick={() => setCustomerDialogOpen(true)}>
              <UserPlus className="size-4" /> Novo cliente
            </Button>
            <Button asChild>
              <Link href="/pdv">
                <HandCoins className="size-4" /> Ir ao PDV
              </Link>
            </Button>
          </>
        }
      />

      <div className="grid gap-3 sm:grid-cols-3">
        <Card className="p-4">
          <p className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
            Em aberto nesta visÃ£o
          </p>
          <p className="mt-1 text-2xl font-bold tabular-nums">{formatBRL(openAmount)}</p>
          <p className="text-xs text-muted-foreground">{receivables.length} registro(s)</p>
        </Card>
        <Card className="p-4">
          <p className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
            Recebimentos
          </p>
          <p className="mt-1 text-2xl font-bold text-emerald-700">
            {receivables.filter((row) => row.status === "PAGO").length}
          </p>
          <p className="text-xs text-muted-foreground">Baixas nesta pÃ¡gina</p>
        </Card>
        <Card className="p-4">
          <p className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
            Atrasadas
          </p>
          <p className="mt-1 text-2xl font-bold text-red-600">
            {receivables.filter((row) => row.status === "ATRASADA").length}
          </p>
          <p className="text-xs text-muted-foreground">CobranÃ§a prioritÃ¡ria</p>
        </Card>
      </div>

      <Card>
        <CardHeader className="gap-3">
          <div className="flex items-center gap-2">
            <Filter className="size-4 text-muted-foreground" />
            <CardTitle>Filtros</CardTitle>
          </div>
          <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-5">
            <div className="space-y-1">
              <Label className="text-[11px] text-muted-foreground">Vencimento de</Label>
              <Input
                type="date"
                value={from}
                onChange={(event) => {
                  setFrom(event.target.value);
                  setPage(1);
                }}
              />
            </div>
            <div className="space-y-1">
              <Label className="text-[11px] text-muted-foreground">AtÃ©</Label>
              <Input
                type="date"
                value={to}
                onChange={(event) => {
                  setTo(event.target.value);
                  setPage(1);
                }}
              />
            </div>
            <div className="space-y-1">
              <Label className="text-[11px] text-muted-foreground">Status</Label>
              <Select
                value={status}
                onValueChange={(value) => {
                  setStatus(value);
                  setPage(1);
                }}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="open">Em aberto</SelectItem>
                  <SelectItem value="all">Todos</SelectItem>
                  <SelectItem value="PENDENTE">Pendente</SelectItem>
                  <SelectItem value="ATRASADA">Atrasada</SelectItem>
                  <SelectItem value="PAGO">Paga</SelectItem>
                  <SelectItem value="CANCELADA">Cancelada</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1 sm:col-span-2">
              <Label className="text-[11px] text-muted-foreground">Cliente</Label>
              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
                <Input
                  value={query}
                  onChange={(event) => {
                    setQuery(event.target.value);
                    setPage(1);
                  }}
                  className="pl-9"
                  placeholder="Nome ou CPF/CNPJ"
                />
              </div>
            </div>
          </div>
        </CardHeader>

        <CardContent className="px-0 pb-0">
          {error instanceof ApiError ? (
            <div className="px-5 pb-5 text-sm text-red-600">{error.message}</div>
          ) : null}
          {isLoading ? (
            <div className="flex items-center gap-2 px-5 py-10 text-sm text-muted-foreground">
              <Loader2 className="size-4 animate-spin" /> Carregando fiados...
            </div>
          ) : receivables.length === 0 ? (
            <div className="flex flex-col items-center justify-center px-5 py-14 text-center">
              <HandCoins className="size-9 text-muted-foreground/40" />
              <p className="mt-3 font-medium">Nenhuma conta a receber em aberto</p>
              <p className="text-sm text-muted-foreground">
                As vendas a prazo aparecem aqui e podem ser recebidas no caixa.
              </p>
              <Button asChild className="mt-4">
                <Link href="/pdv">
                  <HandCoins className="size-4" /> Registrar venda a prazo
                </Link>
              </Button>
            </div>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="pl-5">Cliente</TableHead>
                  <TableHead>Venda</TableHead>
                  <TableHead>Vencimento</TableHead>
                  <TableHead className="text-right">Valor</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Recebimento</TableHead>
                  <TableHead className="pr-5 text-right">AÃ§Ãµes</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {receivables.map((row) => (
                  <TableRow key={row.id}>
                    <TableCell className="pl-5">
                      <p className="font-semibold">{row.customer.name}</p>
                      <p className="text-[11px] text-muted-foreground">
                        {formatDocument(row.customer.document)}
                        {row.customer.phone ? ` Â· ${row.customer.phone}` : ""}
                      </p>
                    </TableCell>
                    <TableCell className="font-medium">
                      #{String(row.sale.number).padStart(6, "0")}
                    </TableCell>
                    <TableCell>
                      <p className={row.status === "ATRASADA" ? "font-semibold text-red-600" : ""}>
                        {formatDate(row.dueDate)}
                      </p>
                      <p className="text-[11px] text-muted-foreground">
                        {row.installments}x
                      </p>
                    </TableCell>
                    <TableCell className="text-right text-base font-bold tabular-nums">
                      {formatBRL(row.amountCents)}
                    </TableCell>
                    <TableCell>
                      <Badge
                        variant={
                          row.status === "PAGO"
                            ? "success"
                            : row.status === "ATRASADA"
                              ? "danger"
                              : "warning"
                        }
                      >
                        {receivableStatusLabel(row.status)}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-xs text-muted-foreground">
                      {row.status === "PAGO"
                        ? `${paymentLabel(row.paymentMethod ?? "")} Â· ${formatDate(row.paidAt)}`
                        : "â€”"}
                    </TableCell>
                    <TableCell className="pr-5 text-right">
                      {row.status !== "PAGO" ? (
                        <Button
                          size="sm"
                          onClick={() => {
                            setMethod("DINHEIRO");
                            setReceiveTarget(row);
                          }}
                        >
                          <CheckCircle2 className="size-3.5" /> Receber
                        </Button>
                      ) : null}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}

          <div className="flex items-center justify-between border-t border-border px-5 py-3">
            <p className="text-xs text-muted-foreground">
              PÃ¡gina {page} de {totalPages} Â· {data?.meta?.total ?? 0} fiado(s)
            </p>
            <div className="flex gap-2">
              <Button
                variant="outline"
                size="sm"
                disabled={page <= 1}
                onClick={() => setPage((value) => Math.max(1, value - 1))}
              >
                Anterior
              </Button>
              <Button
                variant="outline"
                size="sm"
                disabled={page >= totalPages}
                onClick={() => setPage((value) => value + 1)}
              >
                PrÃ³xima
              </Button>
            </div>
          </div>
        </CardContent>
      </Card>

      <Dialog
        open={Boolean(receiveTarget)}
        onOpenChange={(open) => (!open ? setReceiveTarget(null) : undefined)}
      >
        <DialogContent className="max-w-md">
          <DialogHeader>
            <div className="mb-1 flex size-10 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600">
              <Wallet className="size-5" />
            </div>
            <DialogTitle>Receber fiado</DialogTitle>
            <DialogDescription>
              {receiveTarget?.customer.name} Â· venda #
              {receiveTarget ? String(receiveTarget.sale.number).padStart(6, "0") : ""} Â·
              vencimento {receiveTarget ? formatDate(receiveTarget.dueDate) : ""}
            </DialogDescription>
          </DialogHeader>

          <div className="rounded-xl bg-muted/60 p-4">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
              Valor a receber
            </p>
            <p className="mt-1 text-3xl font-bold tabular-nums">
              {formatBRL(receiveTarget?.amountCents ?? 0)}
            </p>
          </div>

          <div className="space-y-2">
            <Label>Forma de pagamento</Label>
            <Select value={method} onValueChange={(value) => setMethod(value as PaymentMethod)}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {receiveMethods.map((option) => (
                  <SelectItem key={option.value} value={option.value}>
                    {option.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <p className="text-[11px] text-muted-foreground">
              O recebimento exige um caixa aberto do operador. Em dinheiro, o valor entra no
              caixa; nas demais formas, fica registrado no histÃ³rico.
            </p>
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => setReceiveTarget(null)}>
              Cancelar
            </Button>
            <Button disabled={submitting} onClick={() => void receive()}>
              {submitting ? <Loader2 className="size-4 animate-spin" /> : <HandCoins className="size-4" />}
              Confirmar recebimento
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <CustomerFormDialog
        key={customerDialogOpen ? "customer-open" : "customer-closed"}
        open={customerDialogOpen}
        onOpenChange={setCustomerDialogOpen}
        onSaved={() => void mutate()}
      />
    </div>
  );
}
