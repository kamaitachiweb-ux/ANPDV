"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import useSWR from "swr";
import {
  CreditCard,
  Filter,
  HandCoins,
  Loader2,
  Plus,
  RefreshCw,
  Search,
  UserRound,
  Wallet,
} from "lucide-react";
import { CustomerDetailDialog } from "@/components/customers/customer-detail-dialog";
import { CustomerFormDialog } from "@/components/customers/customer-form-dialog";
import { PageHeader } from "@/components/page-header";
import { StatCard } from "@/components/stat-card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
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
  getInitials,
} from "@/lib/format";
import { isSalesRole } from "@/lib/permissions";
import { refreshCustomers, refreshDashboard, refreshReceivables } from "@/lib/swr-helpers";
import type {
  Customer,
  CustomerDetail,
  CustomerStats,
  PaginationMeta,
} from "@/lib/types";
import { cn } from "@/lib/utils";

const PAGE_SIZE = 20;

export default function CustomersPage() {
  const { user } = useAuth();
  const allowed = isSalesRole(user?.role);

  const [query, setQuery] = useState("");
  const [active, setActive] = useState("true");
  const [page, setPage] = useState(1);
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<Customer | null>(null);
  const [detailOpen, setDetailOpen] = useState(false);
  const [detailId, setDetailId] = useState<string | null>(null);

  const listKey = useMemo(() => {
    const params = new URLSearchParams({
      active,
      page: String(page),
      pageSize: String(PAGE_SIZE),
    });
    if (query.trim()) params.set("q", query.trim());
    return `/customers?${params.toString()}`;
  }, [active, page, query]);

  const { data, error, isLoading, isValidating, mutate } = useSWR<{
    data: Customer[];
    meta?: PaginationMeta;
  }>(allowed ? listKey : null, (path: string) => api.getWithMeta<Customer[]>(path));

  const { data: stats, mutate: mutateStats } = useSWR<CustomerStats>(
    allowed ? "/customers/stats" : null,
    (path: string) => api.get<CustomerStats>(path),
  );

  if (!allowed) {
    return (
      <Card className="mx-auto mt-10 max-w-md p-8 text-center">
        <UserRound className="mx-auto size-10 text-muted-foreground/50" />
        <h1 className="mt-3 text-lg font-bold">Acesso restrito</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          O estoquista não gerencia o cadastro de clientes.
        </p>
      </Card>
    );
  }

  const customers = data?.data ?? [];
  const totalPages = Math.max(1, Math.ceil((data?.meta?.total ?? 0) / PAGE_SIZE));

  function openNew() {
    setEditing(null);
    setFormOpen(true);
  }

  function openEdit(customer: Customer) {
    setEditing(customer);
    setFormOpen(true);
  }

  function openDetail(customer: Customer) {
    setDetailId(customer.id);
    setDetailOpen(true);
  }

  function editFromDetail(customer: CustomerDetail) {
    setDetailOpen(false);
    setDetailId(null);
    openEdit(customer);
  }

  async function afterSave() {
    await Promise.all([
      mutate(),
      mutateStats(),
      refreshCustomers(),
      refreshDashboard(),
      refreshReceivables(),
    ]);
  }

  async function refreshAll() {
    await Promise.all([mutate(), mutateStats()]);
  }

  return (
    <div className="space-y-5">
      <PageHeader
        title="Clientes"
        description="Cadastro, limite de crédito, histórico de compras e fiados."
        actions={
          <>
            <Button variant="outline" onClick={() => void refreshAll()}>
              <RefreshCw className={cn("size-4", isValidating && "animate-spin")} />
              Atualizar
            </Button>
            <Button variant="outline" asChild>
              <Link href="/contas-a-receber">
                <HandCoins className="size-4" /> Contas a Receber
              </Link>
            </Button>
            <Button onClick={openNew}>
              <Plus className="size-4" /> Novo cliente
            </Button>
          </>
        }
      />

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Clientes ativos"
          value={stats ? String(stats.totalActive) : "—"}
          hint="Disponíveis para venda"
          icon={UserRound}
          tone="emerald"
        />
        <StatCard
          label="Saldo a receber"
          value={stats ? formatBRL(stats.openBalanceCents) : "—"}
          hint="Fiados pendentes e atrasados"
          icon={Wallet}
          tone="amber"
        />
        <StatCard
          label="Com limite de crédito"
          value={stats ? String(stats.withCreditLimit) : "—"}
          hint="Clientes com limite definido"
          icon={CreditCard}
          tone="sky"
        />
        <StatCard
          label="Fiados atrasados"
          value={stats ? String(stats.overdueCount) : "—"}
          hint="Cobrança prioritária"
          icon={HandCoins}
          tone={stats && stats.overdueCount > 0 ? "amber" : "zinc"}
        />
      </div>

      <Card>
        <CardHeader className="gap-3">
          <div className="flex items-center gap-2">
            <Filter className="size-4 text-muted-foreground" />
            <CardTitle>Filtros</CardTitle>
            <span className="ml-auto text-[11px] text-muted-foreground">
              {data?.meta?.total ?? 0} cliente(s)
            </span>
          </div>
          <div className="grid gap-2 sm:grid-cols-[minmax(0,1fr)_180px_auto]">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                value={query}
                onChange={(event) => {
                  setQuery(event.target.value);
                  setPage(1);
                }}
                className="pl-9"
                placeholder="Buscar por nome, CPF/CNPJ ou telefone"
              />
            </div>
            <Select
              value={active}
              onValueChange={(value) => {
                setActive(value);
                setPage(1);
              }}
            >
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="true">Somente ativos</SelectItem>
                <SelectItem value="false">Somente inativos</SelectItem>
                <SelectItem value="all">Todos</SelectItem>
              </SelectContent>
            </Select>
            <Button
              variant="ghost"
              onClick={() => {
                setQuery("");
                setActive("true");
                setPage(1);
              }}
            >
              Limpar
            </Button>
          </div>
        </CardHeader>

        <CardContent className="px-0 pb-0">
          {error instanceof ApiError ? (
            <div className="px-5 pb-5 text-sm text-red-600">{error.message}</div>
          ) : null}

          {isLoading ? (
            <div className="flex items-center gap-2 px-5 py-10 text-sm text-muted-foreground">
              <Loader2 className="size-4 animate-spin" /> Carregando clientes...
            </div>
          ) : customers.length === 0 ? (
            <div className="flex flex-col items-center justify-center px-5 py-14 text-center">
              <UserRound className="size-9 text-muted-foreground/40" />
              <p className="mt-3 font-medium">Nenhum cliente encontrado</p>
              <p className="mt-1 text-sm text-muted-foreground">
                Cadastre um cliente para vender a prazo e acompanhar o histórico.
              </p>
              <Button className="mt-4" onClick={openNew}>
                <Plus className="size-4" /> Cadastrar cliente
              </Button>
            </div>
          ) : (
            <>
              <div className="hidden md:block">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead className="pl-5">Cliente</TableHead>
                      <TableHead>Contato</TableHead>
                      <TableHead className="text-right">Limite</TableHead>
                      <TableHead className="text-right">Em aberto</TableHead>
                      <TableHead className="text-right">Disponível</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead className="pr-5 text-right">Ações</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {customers.map((customer) => (
                      <TableRow key={customer.id}>
                        <TableCell className="pl-5">
                          <div className="flex items-center gap-3">
                            <div className="flex size-9 shrink-0 items-center justify-center rounded-full bg-emerald-50 text-[11px] font-bold text-emerald-700">
                              {getInitials(customer.name)}
                            </div>
                            <div className="min-w-0">
                              <p className="truncate font-semibold">{customer.name}</p>
                              <p className="text-[11px] text-muted-foreground">
                                {formatDocument(customer.document)}
                                {customer.createdAt
                                  ? ` · desde ${formatDate(customer.createdAt)}`
                                  : ""}
                              </p>
                            </div>
                          </div>
                        </TableCell>
                        <TableCell className="text-xs text-muted-foreground">
                          {customer.phone ? <p>{customer.phone}</p> : null}
                          {customer.email ? (
                            <p className="max-w-[180px] truncate">{customer.email}</p>
                          ) : null}
                          {!customer.phone && !customer.email ? "—" : null}
                        </TableCell>
                        <TableCell className="text-right text-sm tabular-nums">
                          {customer.creditLimitCents === null
                            ? "Sem limite"
                            : formatBRL(customer.creditLimitCents)}
                        </TableCell>
                        <TableCell
                          className={cn(
                            "text-right text-sm font-semibold tabular-nums",
                            (customer.openBalanceCents ?? 0) > 0
                              ? "text-amber-700"
                              : "text-muted-foreground",
                          )}
                        >
                          {formatBRL(customer.openBalanceCents ?? 0)}
                        </TableCell>
                        <TableCell className="text-right text-sm font-semibold tabular-nums text-emerald-700">
                          {customer.availableCreditCents === null ||
                          customer.availableCreditCents === undefined
                            ? "—"
                            : formatBRL(customer.availableCreditCents)}
                        </TableCell>
                        <TableCell>
                          <Badge variant={customer.active ? "success" : "secondary"}>
                            {customer.active ? "Ativo" : "Inativo"}
                          </Badge>
                        </TableCell>
                        <TableCell className="pr-5 text-right">
                          <div className="flex justify-end gap-1">
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() => openDetail(customer)}
                            >
                              Histórico
                            </Button>
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() => openEdit(customer)}
                            >
                              Editar
                            </Button>
                          </div>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>

              <div className="space-y-3 p-4 md:hidden">
                {customers.map((customer) => (
                  <div
                    key={customer.id}
                    className="rounded-xl border border-border bg-card p-4"
                  >
                    <div className="flex items-start gap-3">
                      <div className="flex size-10 shrink-0 items-center justify-center rounded-full bg-emerald-50 text-xs font-bold text-emerald-700">
                        {getInitials(customer.name)}
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2">
                          <p className="truncate font-semibold">{customer.name}</p>
                          <Badge variant={customer.active ? "success" : "secondary"}>
                            {customer.active ? "Ativo" : "Inativo"}
                          </Badge>
                        </div>
                        <p className="text-[11px] text-muted-foreground">
                          {formatDocument(customer.document)}
                          {customer.phone ? ` · ${customer.phone}` : ""}
                        </p>
                      </div>
                    </div>
                    <div className="mt-3 grid grid-cols-3 gap-2 rounded-lg bg-muted/40 p-2 text-center">
                      <div>
                        <p className="text-[9px] uppercase tracking-wide text-muted-foreground">
                          Limite
                        </p>
                        <p className="mt-0.5 text-xs font-bold tabular-nums">
                          {customer.creditLimitCents === null
                            ? "—"
                            : formatBRL(customer.creditLimitCents)}
                        </p>
                      </div>
                      <div>
                        <p className="text-[9px] uppercase tracking-wide text-muted-foreground">
                          Aberto
                        </p>
                        <p className="mt-0.5 text-xs font-bold tabular-nums text-amber-700">
                          {formatBRL(customer.openBalanceCents ?? 0)}
                        </p>
                      </div>
                      <div>
                        <p className="text-[9px] uppercase tracking-wide text-muted-foreground">
                          Disponível
                        </p>
                        <p className="mt-0.5 text-xs font-bold tabular-nums text-emerald-700">
                          {customer.availableCreditCents === null ||
                          customer.availableCreditCents === undefined
                            ? "—"
                            : formatBRL(customer.availableCreditCents)}
                        </p>
                      </div>
                    </div>
                    <div className="mt-3 grid grid-cols-2 gap-2">
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => openDetail(customer)}
                      >
                        Histórico
                      </Button>
                      <Button variant="outline" size="sm" onClick={() => openEdit(customer)}>
                        Editar
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            </>
          )}

          <div className="flex items-center justify-between border-t border-border px-5 py-3">
            <p className="text-xs text-muted-foreground">
              Página {page} de {totalPages} · {data?.meta?.total ?? 0} cliente(s)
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

      <CustomerDetailDialog
        customerId={detailId}
        open={detailOpen}
        onOpenChange={(open) => {
          setDetailOpen(open);
          if (!open) setDetailId(null);
        }}
        onEdit={editFromDetail}
      />

      <CustomerFormDialog
        key={`${editing?.id ?? "new"}-${formOpen ? "open" : "closed"}`}
        open={formOpen}
        onOpenChange={setFormOpen}
        customer={editing}
        onSaved={() => {
          setEditing(null);
          void afterSave();
        }}
      />
    </div>
  );
}
