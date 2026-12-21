"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import useSWR from "swr";
import {
  CalendarClock,
  Filter,
  HandCoins,
  Loader2,
  RefreshCw,
  Search,
  TrendingDown,
  UserRound,
  Wallet,
} from "lucide-react";
import { toast } from "sonner";
import { PageHeader } from "@/components/page-header";
import { ReceivePaymentDialog } from "@/components/receivables/receive-payment-dialog";
import { CustomerStatementDialog } from "@/components/receivables/customer-statement-dialog";
import { StatCard } from "@/components/stat-card";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { api, ApiError } from "@/lib/api";
import { useAuth } from "@/lib/auth-context";
import {
  formatBRL,
  formatDate,
  formatDocument,
  receivableStatusLabel,
} from "@/lib/format";
import { isSalesRole } from "@/lib/permissions";
import { refreshCash, refreshDashboard, refreshReceivables } from "@/lib/swr-helpers";
import type {
  AccountReceivable,
  CustomerDebtSummary,
  PaginationMeta,
  ReceivableStatus,
} from "@/lib/types";
import { cn } from "@/lib/utils";

const PAGE_SIZE = 15;

type Tab = "customers" | "accounts";

interface CustomersMeta extends PaginationMeta {
  totals?: {
    debtCents: number;
    overdueCount: number;
    dueTodayCount: number;
    dueSoonCount: number;
  };
}

export default function CreditSalesPage() {
  const { user } = useAuth();
  const allowed = isSalesRole(user?.role);

  const [tab, setTab] = useState<Tab>("customers");
  const [query, setQuery] = useState("");
  const [debounced, setDebounced] = useState("");
  const [status, setStatus] = useState("open");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [page, setPage] = useState(1);
  const [statementId, setStatementId] = useState<string | null>(null);
  const [receiveTarget, setReceiveTarget] = useState<AccountReceivable | null>(null);

  const customersKey = useMemo(() => {
    const params = new URLSearchParams({
      page: String(page),
      pageSize: String(PAGE_SIZE),
    });
    if (debounced) params.set("q", debounced);
    return `/receivables/customers?${params.toString()}`;
  }, [debounced, page]);

  const accountsKey = useMemo(() => {
    const params = new URLSearchParams({
      status,
      page: String(page),
      pageSize: String(PAGE_SIZE),
    });
    if (debounced) params.set("q", debounced);
    if (from) params.set("from", from);
    if (to) params.set("to", to);
    return `/receivables?${params.toString()}`;
  }, [debounced, from, status, to, page]);

  const {
    data: customersData,
    isLoading: customersLoading,
    mutate: mutateCustomers,
  } = useSWR<{ data: CustomerDebtSummary[]; meta?: CustomersMeta }>(
    allowed && tab === "customers" ? customersKey : null,
    (path: string) => api.getWithMeta<CustomerDebtSummary[]>(path),
  );

  const {
    data: accountsData,
    error,
    isLoading: accountsLoading,
    mutate: mutateAccounts,
  } = useSWR<{ data: AccountReceivable[]; meta?: PaginationMeta }>(
    allowed && tab === "accounts" ? accountsKey : null,
    (path: string) => api.getWithMeta<AccountReceivable[]>(path),
  );

  if (!allowed) {
    return (
      <Card className="mx-auto mt-10 max-w-md p-8 text-center">
        <HandCoins className="mx-auto size-10 text-muted-foreground/50" />
        <h1 className="mt-3 text-lg font-bold">Acesso restrito</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Contas a prazo são operadas pela operação comercial.
        </p>
      </Card>
    );
  }

  const customers = customersData?.data ?? [];
  const accounts = accountsData?.data ?? [];
  const totals = customersData?.meta?.totals;
  const totalPages = Math.max(
    1,
    Math.ceil(
      (tab === "customers"
        ? (customersData?.meta?.total ?? 0)
        : (accountsData?.meta?.total ?? 0)) / PAGE_SIZE,
    ),
  );

  function refreshAll() {
    void mutateCustomers();
    void mutateAccounts();
    void refreshReceivables();
    void refreshDashboard();
    void refreshCash();
  }

  function statusBadge(receivableStatus: ReceivableStatus) {
    if (receivableStatus === "PAGA") return "chip-emerald";
    if (receivableStatus === "CANCELADA") return "chip-zinc";
    if (receivableStatus === "ATRASADA") return "chip-red";
    if (receivableStatus === "PARCIAL") return "chip-sky";
    return "chip-amber";
  }

  return (
    <div className="space-y-5">
      <PageHeader
        title="Contas a Prazo"
        description="Fiado dos clientes, extrato, recebimentos parciais e recibos."
        actions={
          <>
            <Button variant="outline" onClick={refreshAll}>
              <RefreshCw className="size-4" /> Atualizar
            </Button>
            <Button variant="outline" asChild>
              <Link href="/clientes">
                <UserRound className="size-4" /> Clientes
              </Link>
            </Button>
          </>
        }
      />

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Saldo devedor"
          value={totals ? formatBRL(totals.debtCents) : "—"}
          hint="Total em aberto com os clientes"
          icon={Wallet}
          tone="amber"
        />
        <StatCard
          label="Contas atrasadas"
          value={totals ? String(totals.overdueCount) : "—"}
          hint="Vencidas e ainda em aberto"
          icon={TrendingDown}
          tone={totals && totals.overdueCount > 0 ? "amber" : "zinc"}
        />
        <StatCard
          label="Vencem hoje"
          value={totals ? String(totals.dueTodayCount) : "—"}
          hint="Cobrança de hoje"
          icon={CalendarClock}
          tone="sky"
        />
        <StatCard
          label="Próximos 7 dias"
          value={totals ? String(totals.dueSoonCount) : "—"}
          hint="Planeje a cobrança"
          icon={CalendarClock}
          tone="violet"
        />
      </div>

      <div className="flex gap-2">
        <Button
          variant={tab === "customers" ? "default" : "outline"}
          onClick={() => {
            setTab("customers");
            setPage(1);
          }}
        >
          <UserRound className="size-4" /> Clientes com saldo
        </Button>
        <Button
          variant={tab === "accounts" ? "default" : "outline"}
          onClick={() => {
            setTab("accounts");
            setPage(1);
          }}
        >
          <HandCoins className="size-4" /> Contas
        </Button>
      </div>

      {tab === "accounts" ? (
        <Card>
          <CardHeader className="gap-3">
            <div className="flex items-center gap-2">
              <Filter className="size-4 text-muted-foreground" />
              <CardTitle>Filtros</CardTitle>
              <span className="ml-auto text-[11px] text-muted-foreground">
                {accountsData?.meta?.total ?? 0} conta(s)
              </span>
            </div>
            <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
              <div className="space-y-1 sm:col-span-2">
                <Label className="text-[11px] text-muted-foreground">
                  Buscar cliente
                </Label>
                <div className="relative">
                  <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
                  <Input
                    value={query}
                    onChange={(event) => {
                      setQuery(event.target.value);
                      setDebounced(event.target.value.trim());
                      setPage(1);
                    }}
                    className="pl-9"
                    placeholder="Nome ou CPF/CNPJ"
                  />
                </div>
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
                    <SelectItem value="EM_ABERTO">Em aberto</SelectItem>
                    <SelectItem value="PARCIAL">Parcial</SelectItem>
                    <SelectItem value="ATRASADA">Atrasada</SelectItem>
                    <SelectItem value="PAGA">Paga</SelectItem>
                    <SelectItem value="CANCELADA">Cancelada</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div className="space-y-1">
                  <Label className="text-[11px] text-muted-foreground">De</Label>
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
                  <Label className="text-[11px] text-muted-foreground">Até</Label>
                  <Input
                    type="date"
                    value={to}
                    onChange={(event) => {
                      setTo(event.target.value);
                      setPage(1);
                    }}
                  />
                </div>
              </div>
            </div>
          </CardHeader>

          <CardContent className="px-0 pb-0">
            {error instanceof ApiError ? (
              <div className="px-5 pb-5 text-sm text-red-600">{error.message}</div>
            ) : null}
            {accountsLoading ? (
              <div className="flex items-center gap-2 px-5 py-10 text-sm text-muted-foreground">
                <Loader2 className="size-4 animate-spin" /> Carregando contas...
              </div>
            ) : accounts.length === 0 ? (
              <div className="flex flex-col items-center justify-center px-5 py-14 text-center">
                <HandCoins className="size-9 text-muted-foreground/40" />
                <p className="mt-3 font-medium">Nenhuma conta a prazo encontrada</p>
                <p className="mt-1 text-sm text-muted-foreground">
                  Ajuste os filtros ou faça uma venda a prazo no PDV.
                </p>
                <Button asChild className="mt-4">
                  <Link href="/pdv">
                    <HandCoins className="size-4" /> Abrir PDV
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
                    <TableHead className="text-right">Total</TableHead>
                    <TableHead className="text-right">Pago</TableHead>
                    <TableHead className="text-right">Saldo</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead className="pr-5 text-right">Ações</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {accounts.map((receivable) => {
                    const paid = receivable.paidCents ?? 0;
                    const remaining = Math.max(0, receivable.amountCents - paid);
                    const overdue = receivable.status === "ATRASADA";
                    return (
                      <TableRow
                        key={receivable.id}
                        className={cn(overdue && "bg-red-50/40")}
                      >
                        <TableCell className="pl-5">
                          <p className="font-semibold">{receivable.customer.name}</p>
                          <p className="text-[11px] text-muted-foreground">
                            {formatDocument(receivable.customer.document)}
                          </p>
                        </TableCell>
                        <TableCell className="text-sm">
                          #{String(receivable.sale.number).padStart(6, "0")}
                        </TableCell>
                        <TableCell>
                          <p
                            className={cn(
                              "text-sm",
                              overdue && "font-semibold text-red-600",
                            )}
                          >
                            {formatDate(receivable.dueDate)}
                          </p>
                          <p className="text-[11px] text-muted-foreground">
                            {receivable.installments}x
                          </p>
                        </TableCell>
                        <TableCell className="text-right tabular-nums">
                          {formatBRL(receivable.amountCents)}
                        </TableCell>
                        <TableCell className="text-right tabular-nums text-emerald-700">
                          {formatBRL(paid)}
                        </TableCell>
                        <TableCell className="text-right font-bold tabular-nums">
                          {formatBRL(remaining)}
                        </TableCell>
                        <TableCell>
                          <span
                            className={cn(
                              "rounded-full px-2 py-0.5 text-[11px] font-semibold",
                              statusBadge(receivable.status),
                            )}
                          >
                            {receivableStatusLabel(receivable.status)}
                          </span>
                        </TableCell>
                        <TableCell className="pr-5 text-right">
                          <div className="flex justify-end gap-1">
                            {remaining > 0 ? (
                              <Button
                                variant="ghost"
                                size="sm"
                                onClick={() => setReceiveTarget(receivable)}
                              >
                                Receber
                              </Button>
                            ) : null}
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() => setStatementId(receivable.customerId)}
                            >
                              Extrato
                            </Button>
                          </div>
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            )}

            <div className="flex items-center justify-between border-t border-border px-5 py-3">
              <p className="text-xs text-muted-foreground">
                Página {page} de {totalPages}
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
                  Próxima
                </Button>
              </div>
            </div>
          </CardContent>
        </Card>
      ) : (
        <Card>
          <CardHeader className="gap-3">
            <div className="flex items-center gap-2">
              <Filter className="size-4 text-muted-foreground" />
              <CardTitle>Clientes com saldo devedor</CardTitle>
              <span className="ml-auto text-[11px] text-muted-foreground">
                {customersData?.meta?.total ?? 0} cliente(s)
              </span>
            </div>
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                value={query}
                onChange={(event) => {
                  setQuery(event.target.value);
                  setDebounced(event.target.value.trim());
                  setPage(1);
                }}
                className="pl-9"
                placeholder="Buscar por nome ou CPF/CNPJ"
              />
            </div>
          </CardHeader>

          <CardContent className="px-0 pb-0">
            {customersLoading ? (
              <div className="flex items-center gap-2 px-5 py-10 text-sm text-muted-foreground">
                <Loader2 className="size-4 animate-spin" /> Carregando clientes...
              </div>
            ) : customers.length === 0 ? (
              <div className="flex flex-col items-center justify-center px-5 py-14 text-center">
                <UserRound className="size-9 text-muted-foreground/40" />
                <p className="mt-3 font-medium">Nenhum cliente com saldo em aberto</p>
                <p className="mt-1 text-sm text-muted-foreground">
                  Quando houver venda a prazo, o cliente aparece aqui com o extrato.
                </p>
              </div>
            ) : (
              <div className="divide-y divide-border/70">
                {customers.map((row) => (
                  <button
                    key={row.customer.id}
                    type="button"
                    onClick={() => setStatementId(row.customer.id)}
                    className="flex w-full flex-wrap items-center gap-3 px-5 py-4 text-left transition hover:bg-muted/40"
                  >
                    <div className="flex size-10 shrink-0 items-center justify-center rounded-full bg-emerald-50 text-xs font-bold text-emerald-700">
                      {row.customer.name.slice(0, 2).toUpperCase()}
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-semibold">{row.customer.name}</p>
                      <p className="text-[11px] text-muted-foreground">
                        {formatDocument(row.customer.document)}
                        {row.customer.phone ? ` · ${row.customer.phone}` : ""}
                      </p>
                      <p className="mt-0.5 text-[11px] text-muted-foreground">
                        {row.openCount} conta(s) em aberto
                        {row.overdueCount > 0 ? (
                          <span className="font-semibold text-red-600">
                            {" "}
                            · {row.overdueCount} em atraso
                          </span>
                        ) : null}
                        {row.oldestOverdueDueDate
                          ? ` · mais antiga venceu ${formatDate(row.oldestOverdueDueDate)}`
                          : ""}
                      </p>
                    </div>
                    <div className="text-right">
                      <p className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
                        Saldo devedor
                      </p>
                      <p className="text-lg font-bold tabular-nums text-amber-700">
                        {formatBRL(row.debtCents)}
                      </p>
                      {row.creditLimitCents !== null ? (
                        <p className="text-[11px] text-muted-foreground">
                          disponível {formatBRL(row.availableCreditCents ?? 0)}
                        </p>
                      ) : null}
                    </div>
                  </button>
                ))}
              </div>
            )}

            <div className="flex items-center justify-between border-t border-border px-5 py-3">
              <p className="text-xs text-muted-foreground">
                Página {page} de {totalPages}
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
                  Próxima
                </Button>
              </div>
            </div>
          </CardContent>
        </Card>
      )}

      <CustomerStatementDialog
        open={Boolean(statementId)}
        onOpenChange={(open) => {
          if (!open) setStatementId(null);
        }}
        customerId={statementId}
        onChanged={refreshAll}
      />

      {receiveTarget ? (
        <ReceivePaymentDialog
          open
          onOpenChange={(open) => {
            if (!open) setReceiveTarget(null);
          }}
          receivable={receiveTarget}
          onReceived={(result) => {
            refreshAll();
            if (result.remainingCents === 0) {
              toast.success("Conta a prazo quitada.", {
                action: {
                  label: "Imprimir recibo",
                  onClick: () => window.open(`/cupom/fiado/${result.receiptNumber}`, "_blank"),
                },
              });
            }
          }}
        />
      ) : null}
    </div>
  );
}
