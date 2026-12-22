"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import useSWR from "swr";
import {
  Ban,
  Banknote,
  CalendarDays,
  Eye,
  Filter,
  Loader2,
  Printer,
  ReceiptText,
  RefreshCw,
  ScanBarcode,
  Search,
  ShoppingCart,
  XCircle,
} from "lucide-react";
import { toast } from "sonner";
import { PageHeader } from "@/components/page-header";
import { CancelSaleDialog } from "@/components/pdv/cancel-sale-dialog";
import { StatCard } from "@/components/stat-card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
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
  firstDayOfMonthISO,
  formatBRL,
  formatDate,
  formatDateTime,
  formatTime,
  paymentLabel,
  receivableStatusLabel,
  saleStatusLabel,
  todayISO,
} from "@/lib/format";
import type {
  PaginationMeta,
  Sale,
  SaleListItem,
  User,
} from "@/lib/types";
import { cn } from "@/lib/utils";
import {
  refreshCash,
  refreshDashboard,
  refreshProducts,
  refreshSales,
} from "@/lib/swr-helpers";

interface SalesMeta extends PaginationMeta {
  totals?: {
    salesCount: number;
    canceledCount: number;
    revenueCents: number;
    profitCents: number;
    averageTicketCents: number;
  };
}

export default function SalesPage() {
  const { user } = useAuth();
  const isManager = user?.role === "ADMIN" || user?.role === "GERENTE";
  const [from, setFrom] = useState(firstDayOfMonthISO());
  const [to, setTo] = useState(todayISO());
  const [status, setStatus] = useState("all");
  const [paymentMethod, setPaymentMethod] = useState("all");
  const [operator, setOperator] = useState("all");
  const [query, setQuery] = useState("");
  const [debouncedQuery, setDebouncedQuery] = useState("");
  const [page, setPage] = useState(1);

  const [detailId, setDetailId] = useState<string | null>(null);
  const [cancelTarget, setCancelTarget] = useState<SaleListItem | null>(null);

  useEffect(() => {
    const timer = setTimeout(() => setDebouncedQuery(query.trim()), 300);
    return () => clearTimeout(timer);
  }, [query]);

  const { data: users } = useSWR<User[]>(
    isManager ? "/users?active=true&pageSize=100" : null,
    (path: string) => api.get<User[]>(path),
  );

  const key = useMemo(() => {
    const params = new URLSearchParams({
      from,
      to,
      status,
      paymentMethod,
      page: String(page),
      pageSize: "12",
    });
    if (isManager && operator !== "all") params.set("userId", operator);
    if (debouncedQuery) params.set("q", debouncedQuery);
    return `/sales?${params.toString()}`;
  }, [from, to, status, paymentMethod, operator, page, isManager, debouncedQuery]);

  const {
    data,
    error,
    isLoading,
    mutate,
  } = useSWR<{ data: SaleListItem[]; meta?: SalesMeta }>(
    key,
    (path: string) => api.getWithMeta<SaleListItem[]>(path),
  );

  const sales = data?.data ?? [];
  const totals = data?.meta?.totals;
  const totalPages = Math.max(1, Math.ceil((data?.meta?.total ?? 0) / 12));

  async function cancelSale(reason: string) {
    if (!cancelTarget) return;
    try {
      await api.post(`/sales/${cancelTarget.id}/cancel`, { reason });
      toast.success("Venda cancelada. Estoque e caixa estornados.");
      setCancelTarget(null);
      await Promise.all([
        mutate(),
        refreshSales(),
        refreshCash(),
        refreshDashboard(),
        refreshProducts(),
      ]);
    } catch (err) {
      toast.error(
        err instanceof ApiError ? err.message : "Não foi possível cancelar a venda.",
      );
      throw err;
    }
  }

  return (
    <div className="space-y-5">
      <PageHeader
        title="Vendas"
        description="Histórico completo com comprovantes e cancelamentos."
        actions={
          <>
            <Button variant="outline" onClick={() => void mutate()}>
              <RefreshCw className="size-4" /> Atualizar
            </Button>
            <Button asChild variant="outline">
              <Link href="/pdv">
                <ScanBarcode className="size-4" /> Nova venda
              </Link>
            </Button>
          </>
        }
      />

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Vendas no período"
          value={totals ? String(totals.salesCount) : "—"}
          hint={`${data?.meta?.total ?? 0} registro(s) na lista`}
          icon={ReceiptText}
          tone="emerald"
        />
        <StatCard
          label="Faturamento"
          value={totals ? formatBRL(totals.revenueCents) : "—"}
          hint="Vendas concluídas do filtro"
          icon={Banknote}
          tone="sky"
        />
        <StatCard
          label="Ticket médio"
          value={totals ? formatBRL(totals.averageTicketCents) : "—"}
          hint="Média por venda concluída"
          icon={ShoppingCart}
          tone="violet"
        />
        <StatCard
          label="Canceladas"
          value={totals ? String(totals.canceledCount) : "—"}
          hint="Mantidas no histórico"
          icon={Ban}
          tone={totals && totals.canceledCount > 0 ? "amber" : "zinc"}
        />
      </div>

      <Card>
        <CardHeader className="gap-3">
          <div className="flex items-center gap-2">
            <Filter className="size-4 text-muted-foreground" />
            <CardTitle>Filtros</CardTitle>
          </div>
          <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-6">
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
                  <SelectItem value="all">Todas</SelectItem>
                  <SelectItem value="CONCLUIDA">Concluídas</SelectItem>
                  <SelectItem value="CANCELADA">Canceladas</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1">
              <Label className="text-[11px] text-muted-foreground">Forma de pagamento</Label>
              <Select
                value={paymentMethod}
                onValueChange={(value) => {
                  setPaymentMethod(value);
                  setPage(1);
                }}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Todas</SelectItem>
                  <SelectItem value="DINHEIRO">Dinheiro</SelectItem>
                  <SelectItem value="PIX">PIX</SelectItem>
                  <SelectItem value="DEBITO">Débito</SelectItem>
                  <SelectItem value="CREDITO">Crédito</SelectItem>
                  <SelectItem value="VENDA_A_PRAZO">Venda a prazo</SelectItem>
                </SelectContent>
              </Select>
            </div>
            {isManager ? (
              <div className="space-y-1">
                <Label className="text-[11px] text-muted-foreground">Operador</Label>
                <Select
                  value={operator}
                  onValueChange={(value) => {
                    setOperator(value);
                    setPage(1);
                  }}
                >
                  <SelectTrigger>
                    <SelectValue placeholder="Todos" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">Todos</SelectItem>
                    {(users ?? []).map((userOption) => (
                      <SelectItem key={userOption.id} value={userOption.id}>
                        {userOption.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            ) : null}
            <div className="space-y-1 sm:col-span-2 xl:col-span-2">
              <Label className="text-[11px] text-muted-foreground">Buscar</Label>
              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
                <Input
                  value={query}
                  onChange={(event) => {
                    setQuery(event.target.value);
                    setPage(1);
                  }}
                  className="pl-9"
                  placeholder="Nº da venda ou operador"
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
              <Loader2 className="size-4 animate-spin" /> Carregando vendas...
            </div>
          ) : sales.length === 0 ? (
            <div className="flex flex-col items-center justify-center px-5 py-14 text-center">
              <ReceiptText className="size-9 text-muted-foreground/40" />
              <p className="mt-3 font-medium">Nenhuma venda encontrada</p>
              <p className="text-sm text-muted-foreground">
                Ajuste os filtros ou registre uma nova venda no PDV.
              </p>
              <Button asChild className="mt-4">
                <Link href="/pdv">Ir para o PDV</Link>
              </Button>
            </div>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="pl-5">Venda</TableHead>
                  <TableHead>Data</TableHead>
                  <TableHead>Operador / cliente</TableHead>
                  <TableHead>Pagamento</TableHead>
                  <TableHead className="text-right">Itens</TableHead>
                  <TableHead className="text-right">Total</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="pr-5 text-right">Ações</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {sales.map((sale) => (
                  <TableRow key={sale.id}>
                    <TableCell className="pl-5 font-semibold">
                      #{String(sale.number).padStart(6, "0")}
                    </TableCell>
                    <TableCell>
                      <p>{formatDateTime(sale.createdAt)}</p>
                    </TableCell>
                    <TableCell className="text-muted-foreground">
                      <p>{sale.user.name}</p>
                      {sale.customer ? (
                        <p className="text-[11px] text-sky-700">Cliente: {sale.customer.name}</p>
                      ) : null}
                    </TableCell>
                    <TableCell>
                      <div className="flex flex-wrap items-center gap-1">
                        {sale.payments.map((payment) => (
                          <span
                            key={payment.id}
                            className="rounded-md bg-muted px-1.5 py-0.5 text-[10px] font-medium text-muted-foreground"
                          >
                            {paymentLabel(payment.method)}
                          </span>
                        ))}
                        {sale.receivable ? (
                          <span
                            className={cn(
                              "rounded-md px-1.5 py-0.5 text-[10px] font-semibold",
                              sale.receivable.status === "PAGA"
                                ? "chip-emerald"
                                : sale.receivable.status === "ATRASADA"
                                  ? "chip-red"
                                  : sale.receivable.status === "CANCELADA"
                                    ? "chip-zinc"
                                    : "chip-amber",
                            )}
                            title={`Conta a prazo: ${receivableStatusLabel(sale.receivable.status)}`}
                          >
                            A PRAZO · {receivableStatusLabel(sale.receivable.status)}
                          </span>
                        ) : null}
                      </div>
                    </TableCell>
                    <TableCell className="text-right tabular-nums">
                      {sale._count.items}
                    </TableCell>
                    <TableCell className="text-right font-semibold tabular-nums">
                      {formatBRL(sale.totalCents)}
                    </TableCell>
                    <TableCell>
                      <Badge variant={sale.status === "CANCELADA" ? "danger" : "success"}>
                        {saleStatusLabel(sale.status)}
                      </Badge>
                    </TableCell>
                    <TableCell className="pr-5">
                      <div className="flex justify-end gap-1">
                        <Button variant="ghost" size="icon-sm" onClick={() => setDetailId(sale.id)} title="Ver detalhes">
                          <Eye className="size-4" />
                        </Button>
                        <Button asChild variant="ghost" size="icon-sm" title="Imprimir cupom">
                          <Link href={`/cupom/${sale.id}`} target="_blank">
                            <Printer className="size-4" />
                          </Link>
                        </Button>
                        {isManager && sale.status === "CONCLUIDA" ? (
                          <Button
                            variant="ghost"
                            size="icon-sm"
                            className="text-red-600 hover:bg-red-50 hover:text-red-700"
                            title="Cancelar venda"
                            onClick={() => {
                              setCancelTarget(sale);
                            }}
                          >
                            <XCircle className="size-4" />
                          </Button>
                        ) : null}
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}

          <div className="flex items-center justify-between border-t border-border px-5 py-3">
            <p className="text-xs text-muted-foreground">
              Página {page} de {totalPages} · {data?.meta?.total ?? 0} venda(s)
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

      <SaleDetailDialog id={detailId} onClose={() => setDetailId(null)} />

      {cancelTarget ? (
        <CancelSaleDialog
          key={`cancel-${cancelTarget.id}`}
          open
          onOpenChange={(open) => {
            if (!open) setCancelTarget(null);
          }}
          mode="cancel"
          itemCount={cancelTarget._count.items}
          totalCents={cancelTarget.totalCents}
          saleNumber={cancelTarget.number}
          onConfirm={cancelSale}
        />
      ) : null}
    </div>
  );
}

function SaleDetailDialog({ id, onClose }: { id: string | null; onClose: () => void }) {
  const { data, isLoading } = useSWR<Sale>(
    id ? `/sales/${id}` : null,
    (path: string) => api.get<Sale>(path),
  );

  return (
    <Dialog open={Boolean(id)} onOpenChange={(open) => (!open ? onClose() : undefined)}>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle>
            Venda #{data ? String(data.number).padStart(6, "0") : ""}
          </DialogTitle>
          <DialogDescription>
            {data ? `${formatDateTime(data.createdAt)} · ${data.user?.name}` : "Carregando..."}
          </DialogDescription>
        </DialogHeader>

        {isLoading || !data ? (
          <div className="flex items-center gap-2 py-8 text-sm text-muted-foreground">
            <Loader2 className="size-4 animate-spin" /> Carregando venda...
          </div>
        ) : (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant={data.status === "CANCELADA" ? "danger" : "success"}>
                {saleStatusLabel(data.status)}
              </Badge>
              {data.receivable ? (
                <Badge
                  variant={
                    data.receivable.status === "CANCELADA"
                      ? "danger"
                      : data.receivable.status === "PAGA"
                        ? "success"
                        : "warning"
                  }
                >
                  A PRAZO · {receivableStatusLabel(data.receivable.status)}
                </Badge>
              ) : null}
              {data.customer ? (
                <span className="text-xs text-sky-700">Cliente: {data.customer.name}</span>
              ) : null}
              {data.receivable && data.receivable.status !== "CANCELADA" ? (
                <span className="text-xs text-muted-foreground">
                  Vence {formatDate(data.receivable.dueDate)} ·{" "}
                  {data.receivable.installments}x
                </span>
              ) : null}
            </div>

            {data.status === "CANCELADA" ? (
              <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3">
                <p className="text-[11px] font-bold uppercase tracking-wide text-red-700">
                  Venda cancelada
                </p>
                <p className="mt-1 text-sm font-medium text-red-800">
                  Motivo: {data.cancelReason ?? "não informado"}
                </p>
                <p className="text-xs text-red-700">
                  {data.canceledBy?.name ? `Por ${data.canceledBy.name}` : ""}
                  {data.canceledAt ? ` · ${formatDateTime(data.canceledAt)}` : ""}
                </p>
                {data.receivable?.status === "CANCELADA" ? (
                  <p className="mt-1 text-xs font-semibold text-red-700">
                    O fiado vinculado foi estornado e segue no extrato como cancelado.
                  </p>
                ) : null}
              </div>
            ) : null}

            <div className="overflow-hidden rounded-xl border border-border">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Item</TableHead>
                    <TableHead className="text-right">Qtd</TableHead>
                    <TableHead className="text-right">Unitário</TableHead>
                    <TableHead className="text-right">Desc.</TableHead>
                    <TableHead className="text-right">Total</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {data.items.map((item) => (
                    <TableRow key={item.id}>
                      <TableCell>
                        <p className="font-medium">{item.productName}</p>
                        <p className="text-[11px] text-muted-foreground">
                          custo {formatBRL(item.unitCostCents)}
                        </p>
                      </TableCell>
                      <TableCell className="text-right tabular-nums">{item.quantity}</TableCell>
                      <TableCell className="text-right tabular-nums">
                        {formatBRL(item.unitPriceCents)}
                      </TableCell>
                      <TableCell className="text-right tabular-nums text-emerald-700">
                        {item.discountCents > 0 ? `-${formatBRL(item.discountCents)}` : "—"}
                      </TableCell>
                      <TableCell className="text-right font-semibold tabular-nums">
                        {formatBRL(item.totalCents)}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5 rounded-xl bg-muted/50 p-3 text-sm">
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Subtotal</span>
                  <span className="tabular-nums">{formatBRL(data.subtotalCents)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Descontos</span>
                  <span className="tabular-nums text-emerald-700">
                    -{formatBRL(data.discountCents)}
                  </span>
                </div>
                <div className="flex justify-between border-t border-border pt-1.5 font-bold">
                  <span>Total</span>
                  <span className="tabular-nums">{formatBRL(data.totalCents)}</span>
                </div>
                <div className="flex justify-between text-[11px] text-muted-foreground">
                  <span>Lucro</span>
                  <span className="tabular-nums">{formatBRL(data.profitCents)}</span>
                </div>
              </div>
              <div className="space-y-1.5 rounded-xl bg-muted/50 p-3 text-sm">
                {data.payments.map((payment) => (
                  <div key={payment.id} className="flex justify-between">
                    <span className="text-muted-foreground">
                      {paymentLabel(payment.method)}
                      {payment.installments && payment.installments > 1
                        ? ` (${payment.installments}x)`
                        : ""}
                    </span>
                    <span className="font-medium tabular-nums">
                      {formatBRL(payment.amountCents)}
                    </span>
                  </div>
                ))}
                <div className="flex justify-between border-t border-border pt-1.5 text-[11px] text-muted-foreground">
                  <span>Troco</span>
                  <span className="tabular-nums">{formatBRL(data.changeCents)}</span>
                </div>
              </div>
            </div>

            <div className="flex flex-wrap gap-2">
              <Button asChild variant="outline">
                <Link href={`/cupom/${data.id}`} target="_blank">
                  <Printer className="size-4" /> Imprimir comprovante
                </Link>
              </Button>
              <span className="ml-auto flex items-center gap-1 text-[11px] text-muted-foreground">
                <CalendarDays className="size-3.5" /> {formatTime(data.createdAt)}
              </span>
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
