"use client";

import { useMemo, useState } from "react";
import useSWR from "swr";
import {
  ArrowDownToLine,
  ArrowUpFromLine,
  CalendarDays,
  CheckCircle2,
  CircleDollarSign,
  Clock,
  Eye,
  Loader2,
  LockKeyhole,
  RefreshCw,
  Wallet,
} from "lucide-react";
import {
  CashMovementDialog,
  CloseCashDialog,
  OpenCashDialog,
} from "@/components/cash-dialogs";
import { PageHeader } from "@/components/page-header";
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
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { api, ApiError } from "@/lib/api";
import { useAuth } from "@/lib/auth-context";
import {
  cashStatusLabel,
  firstDayOfMonthISO,
  formatBRL,
  formatDateTime,
  formatTime,
  paymentLabel,
  todayISO,
} from "@/lib/format";
import type {
  CashSessionListItem,
  CashSummary,
  PaymentMethod,
  PaginationMeta,
  User,
} from "@/lib/types";
import { refreshCash } from "@/lib/swr-helpers";
import { cn } from "@/lib/utils";

const methodOrder: PaymentMethod[] = [
  "DINHEIRO",
  "PIX",
  "DEBITO",
  "CREDITO",
  "VENDA_A_PRAZO",
  "OUTRO",
];

export default function CashPage() {
  const { user, company } = useAuth();
  const isManager = user?.role === "ADMIN" || user?.role === "GERENTE";

  const [openCash, setOpenCash] = useState(false);
  const [closeOpen, setCloseOpen] = useState(false);
  const [movementOpen, setMovementOpen] = useState(false);
  const [movementType, setMovementType] = useState<"SANGRIA" | "REFORCO">("SANGRIA");
  const [detailId, setDetailId] = useState<string | null>(null);

  const [from, setFrom] = useState(firstDayOfMonthISO());
  const [to, setTo] = useState(todayISO());
  const [status, setStatus] = useState("all");
  const [operator, setOperator] = useState("all");
  const [page, setPage] = useState(1);

  const {
    data: current,
    error: currentError,
    isLoading: currentLoading,
    isValidating: currentValidating,
    mutate: mutateCurrent,
  } = useSWR<CashSummary | null>(
    "/cash-sessions/current",
    (path: string) => api.get<CashSummary | null>(path),
    { refreshInterval: 60_000, revalidateOnFocus: true },
  );
  const cashPending = currentLoading || (current === null && currentValidating);

  const usersKey = isManager ? "/users?active=true&pageSize=100" : null;
  const { data: users } = useSWR<User[]>(usersKey, (path: string) => api.get<User[]>(path));

  const historyKey = useMemo(() => {
    const params = new URLSearchParams({
      from,
      to,
      status,
      page: String(page),
      pageSize: "10",
    });
    if (isManager && operator !== "all") params.set("userId", operator);
    return `/cash-sessions?${params.toString()}`;
  }, [from, to, status, operator, page, isManager]);

  const {
    data: history,
    error: historyError,
    isLoading: historyLoading,
    mutate: mutateHistory,
  } = useSWR<{ data: CashSessionListItem[]; meta?: PaginationMeta }>(
    historyKey,
    (path: string) => api.getWithMeta<CashSessionListItem[]>(path),
  );

  function openMovement(type: "SANGRIA" | "REFORCO") {
    setMovementType(type);
    setMovementOpen(true);
  }

  async function refreshAll() {
    await Promise.all([mutateCurrent(), mutateHistory(), refreshCash()]);
  }

  const historyList = history?.data ?? [];
  const totalPages = Math.max(1, Math.ceil((history?.meta?.total ?? 0) / 10));
  const session = current?.session ?? null;
  const open = session?.status === "ABERTO";

  return (
    <div className="space-y-6">
      <PageHeader
        title="Caixa"
        description="Abra, movimente e feche o caixa com controle total do dinheiro."
        actions={
          <Button variant="outline" onClick={() => void refreshAll()}>
            <RefreshCw className="size-4" /> Atualizar
          </Button>
        }
      />

      {currentError instanceof ApiError ? (
        <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
          {currentError.message}
        </div>
      ) : null}

      {currentLoading || cashPending ? (
        <div className="grid gap-4 lg:grid-cols-[1.3fr_1fr]">
          <div className="h-[320px] animate-pulse rounded-2xl border border-border bg-card" />
          <div className="h-[320px] animate-pulse rounded-2xl border border-border bg-card" />
        </div>
      ) : !session ? (
        <Card className="overflow-hidden">
          <div className="grid gap-0 md:grid-cols-[1.2fr_1fr]">
            <div className="bg-sidebar p-7 text-white">
              <div className="flex size-12 items-center justify-center rounded-2xl bg-emerald-500/20 text-emerald-300">
                <Wallet className="size-6" />
              </div>
              <h2 className="mt-5 text-2xl font-bold tracking-tight">Caixa fechado</h2>
              <p className="mt-2 max-w-sm text-sm leading-relaxed text-slate-400">
                Abra o caixa informando o fundo de troco para começar a registrar vendas. Cada
                operador tem o seu próprio caixa.
              </p>
              <Button
                variant="success"
                size="lg"
                className="mt-6"
                onClick={() => setOpenCash(true)}
              >
                <CircleDollarSign className="size-5" /> Abrir meu caixa
              </Button>
            </div>
            <div className="p-7">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                Antes de abrir
              </p>
              <ul className="mt-3 space-y-3 text-sm text-muted-foreground">
                {[
                  "Confira o fundo de troco disponível na gaveta.",
                  "Só é permitido um caixa aberto por operador.",
                  "Sangrias e reforços ficam registrados com motivo.",
                  "O fechamento compara o dinheiro contado com o esperado.",
                ].map((text) => (
                  <li key={text} className="flex gap-2">
                    <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-emerald-500" />
                    {text}
                  </li>
                ))}
              </ul>
              <div className="mt-5 rounded-xl bg-muted/60 p-3 text-xs text-muted-foreground">
                Operador: <strong className="text-foreground">{user?.name}</strong>
                <br />
                Empresa: {company?.name}
              </div>
            </div>
          </div>
        </Card>
      ) : (
        <>
          <div className="grid gap-4 lg:grid-cols-[1.35fr_1fr]">
            <Card className="overflow-hidden">
              <div className="bg-sidebar p-6 text-white">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2">
                      <span
                        className={cn(
                          "size-2 rounded-full",
                          open ? "bg-emerald-400" : "bg-slate-500",
                        )}
                      />
                      <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                        Caixa {cashStatusLabel(session.status)}
                      </p>
                      {!open ? <Badge variant="secondary">Somente leitura</Badge> : null}
                    </div>
                    <p className="mt-3 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                      Dinheiro esperado na gaveta
                    </p>
                    <p className="mt-1 text-4xl font-bold tracking-tight tabular-nums">
                      {formatBRL(current?.totals.expectedCashCents ?? 0)}
                    </p>
                    <p className="mt-2 flex items-center gap-1.5 text-xs text-slate-400">
                      <Clock className="size-3.5" />
                      Aberto em {formatDateTime(session.openedAt)}
                      {session.closedAt ? ` · fechado em ${formatDateTime(session.closedAt)}` : ""}
                    </p>
                  </div>
                  <div className="rounded-xl border border-white/10 bg-white/5 px-3 py-2 text-right">
                    <p className="text-[10px] uppercase tracking-wide text-slate-500">Operador</p>
                    <p className="text-sm font-semibold">{user?.name}</p>
                    <p className="text-[11px] text-slate-400">{user?.role}</p>
                  </div>
                </div>

                {open ? (
                  <div className="mt-6 flex flex-wrap gap-2">
                    <Button
                      variant="outline"
                      className="border-white/15 bg-white/5 text-white hover:bg-white/10 hover:text-white"
                      onClick={() => openMovement("SANGRIA")}
                    >
                      <ArrowDownToLine className="size-4" /> Sangria
                    </Button>
                    <Button
                      variant="outline"
                      className="border-white/15 bg-white/5 text-white hover:bg-white/10 hover:text-white"
                      onClick={() => openMovement("REFORCO")}
                    >
                      <ArrowUpFromLine className="size-4" /> Reforço
                    </Button>
                    <Button variant="success" onClick={() => setCloseOpen(true)}>
                      <LockKeyhole className="size-4" /> Fechar caixa
                    </Button>
                  </div>
                ) : (
                  <p className="mt-6 rounded-xl border border-white/10 bg-white/5 p-3 text-xs text-slate-400">
                    Este fechamento está concluído. O resumo abaixo é um retrato do momento do
                    fechamento e não pode mais ser alterado.
                  </p>
                )}
              </div>

              <CardContent className="grid gap-3 p-5 sm:grid-cols-3">
                <div>
                  <p className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                    Vendas
                  </p>
                  <p className="mt-1 text-lg font-bold tabular-nums">
                    {formatBRL(current?.totals.salesTotalCents ?? 0)}
                  </p>
                  <p className="text-[11px] text-muted-foreground">
                    {current?.totals.salesCount ?? 0} venda(s)
                  </p>
                </div>
                <div>
                  <p className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                    Fundo de troco
                  </p>
                  <p className="mt-1 text-lg font-bold tabular-nums">
                    {formatBRL(session.openingAmountCents)}
                  </p>
                  <p className="text-[11px] text-muted-foreground">Valor inicial</p>
                </div>
                <div>
                  <p className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                    {session.status === "FECHADO" ? "Diferença" : "Descontos"}
                  </p>
                  <p
                    className={cn(
                      "mt-1 text-lg font-bold tabular-nums",
                      session.differenceCents === null
                        ? ""
                        : session.differenceCents === 0
                          ? "text-emerald-600"
                          : session.differenceCents > 0
                            ? "text-sky-600"
                            : "text-red-600",
                    )}
                  >
                    {session.status === "FECHADO"
                      ? session.differenceCents === 0
                        ? "Sem diferença"
                        : formatBRL(session.differenceCents ?? 0)
                      : formatBRL(current?.totals.discountCents ?? 0)}
                  </p>
                  <p className="text-[11px] text-muted-foreground">
                    {session.status === "FECHADO"
                      ? `Contado: ${formatBRL(session.countedCashCents ?? 0)}`
                      : "No período"}
                  </p>
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Vendas por forma de pagamento</CardTitle>
              </CardHeader>
              <CardContent className="space-y-2.5">
                {methodOrder.map((method) => (
                  <div key={method} className="flex items-center justify-between gap-3">
                    <span className="text-sm text-muted-foreground">{paymentLabel(method)}</span>
                    <span className="font-semibold tabular-nums">
                      {formatBRL(current?.payments[method] ?? 0)}
                    </span>
                  </div>
                ))}
                <div className="mt-3 space-y-2 border-t border-border pt-3 text-sm">
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Reforços</span>
                    <span className="font-semibold tabular-nums text-emerald-600">
                      +{formatBRL(current?.totals.reforcosCents ?? 0)}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Sangrias</span>
                    <span className="font-semibold tabular-nums text-red-600">
                      -{formatBRL(current?.totals.sangriasCents ?? 0)}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Estornos</span>
                    <span className="font-semibold tabular-nums text-amber-600">
                      -{formatBRL(current?.totals.estornosCents ?? 0)}
                    </span>
                  </div>
                  <div className="flex justify-between border-t border-border pt-2">
                    <span className="font-semibold">Dinheiro esperado</span>
                    <span className="font-bold tabular-nums">
                      {formatBRL(current?.totals.expectedCashCents ?? 0)}
                    </span>
                  </div>
                </div>
              </CardContent>
            </Card>
          </div>

          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <StatCard
              label="Vendas do caixa"
              value={formatBRL(current?.totals.salesTotalCents ?? 0)}
              hint={`${current?.totals.salesCount ?? 0} concluída(s) · ${current?.totals.canceledSalesCount ?? 0} cancelada(s)`}
              icon={CircleDollarSign}
              tone="emerald"
            />
            <StatCard
              label="Dinheiro em vendas"
              value={formatBRL(current?.payments.DINHEIRO ?? 0)}
              hint="Valor aplicado em dinheiro"
              icon={Wallet}
              tone="sky"
            />
            <StatCard
              label="Sangrias"
              value={formatBRL(current?.totals.sangriasCents ?? 0)}
              hint={`Reforços: ${formatBRL(current?.totals.reforcosCents ?? 0)}`}
              icon={ArrowDownToLine}
              tone="amber"
            />
            <StatCard
              label="Ticket médio"
              value={formatBRL(current?.totals.averageTicketCents ?? 0)}
              hint={`Lucro: ${formatBRL(current?.totals.profitCents ?? 0)}`}
              icon={RefreshCw}
              tone="violet"
            />
          </div>

          {current && current.movements.length > 0 ? (
            <Card>
              <CardHeader className="flex-row items-center justify-between">
                <CardTitle>Movimentações do caixa</CardTitle>
                <Badge variant="secondary">{current.movements.length}</Badge>
              </CardHeader>
              <CardContent className="space-y-1.5">
                {current.movements.slice(0, 8).map((movement) => {
                  const positive = movement.amountCents >= 0;
                  const label =
                    movement.type === "SANGRIA"
                      ? "Sangria"
                      : movement.type === "REFORCO"
                        ? "Reforço"
                        : movement.type === "VENDA"
                          ? "Venda em dinheiro"
                          : movement.type === "RECEBIMENTO_FIADO"
                            ? `Recebimento de fiado${
                                movement.paymentMethod
                                  ? ` (${paymentLabel(movement.paymentMethod)})`
                                  : ""
                              }`
                            : "Estorno de venda";
                  return (
                    <div
                      key={movement.id}
                      className="flex items-center gap-3 rounded-xl border border-border/60 px-3 py-2.5"
                    >
                      <span
                        className={cn(
                          "flex size-8 items-center justify-center rounded-lg",
                          positive
                            ? "bg-emerald-50 text-emerald-600"
                            : "bg-red-50 text-red-600",
                        )}
                      >
                        {positive ? (
                          <ArrowUpFromLine className="size-4" />
                        ) : (
                          <ArrowDownToLine className="size-4" />
                        )}
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-medium">{label}</p>
                        <p className="truncate text-[11px] text-muted-foreground">
                          {formatTime(movement.createdAt)} · {movement.user.name}
                          {movement.reason ? ` · ${movement.reason}` : ""}
                        </p>
                      </div>
                      <span
                        className={cn(
                          "text-sm font-bold tabular-nums",
                          positive ? "text-emerald-600" : "text-red-600",
                        )}
                      >
                        {positive ? "+" : "-"}
                        {formatBRL(Math.abs(movement.amountCents))}
                      </span>
                    </div>
                  );
                })}
              </CardContent>
            </Card>
          ) : null}
        </>
      )}

      <Card>
        <CardHeader className="gap-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <CardTitle>Histórico de caixas</CardTitle>
              <p className="text-sm text-muted-foreground">
                {isManager
                  ? "Todos os operadores da empresa"
                  : "Apenas os seus fechamentos"}
              </p>
            </div>
            <Button variant="outline" size="sm" onClick={() => void mutateHistory()}>
              <RefreshCw className="size-3.5" /> Atualizar
            </Button>
          </div>

          <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-5">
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
                  <SelectItem value="all">Todos</SelectItem>
                  <SelectItem value="ABERTO">Aberto</SelectItem>
                  <SelectItem value="FECHADO">Fechado</SelectItem>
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
            <div className="flex items-end">
              <div className="flex w-full items-center gap-2 rounded-xl border border-border bg-muted/40 px-3 py-2 text-xs text-muted-foreground">
                <CalendarDays className="size-4" />
                {history?.meta?.total ?? 0} registro(s)
              </div>
            </div>
          </div>
        </CardHeader>

        <CardContent className="px-0 pb-0">
          {historyError instanceof ApiError ? (
            <div className="px-5 pb-5 text-sm text-red-600">{historyError.message}</div>
          ) : null}
          {historyLoading ? (
            <div className="flex items-center gap-2 px-5 py-8 text-sm text-muted-foreground">
              <Loader2 className="size-4 animate-spin" /> Carregando histórico...
            </div>
          ) : historyList.length === 0 ? (
            <div className="flex flex-col items-center justify-center px-5 py-10 text-center">
              <p className="text-sm text-muted-foreground">
                Nenhum caixa encontrado com os filtros atuais.
              </p>
              <Button className="mt-4" onClick={() => setOpenCash(true)}>
                <CircleDollarSign className="size-4" /> Abrir meu caixa
              </Button>
            </div>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="pl-5">Abertura</TableHead>
                  <TableHead>Operador</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="text-right">Fundo</TableHead>
                  <TableHead className="text-right">Vendas</TableHead>
                  <TableHead className="text-right">Esperado</TableHead>
                  <TableHead className="text-right">Contado</TableHead>
                  <TableHead className="text-right">Diferença</TableHead>
                  <TableHead className="pr-5 text-right">Ações</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {historyList.map((item) => (
                  <TableRow key={item.id}>
                    <TableCell className="pl-5">
                      <p className="font-medium">{formatDateTime(item.openedAt)}</p>
                      {item.closedAt ? (
                        <p className="text-[11px] text-muted-foreground">
                          Fechado {formatDateTime(item.closedAt)}
                        </p>
                      ) : null}
                    </TableCell>
                    <TableCell>
                      <p className="font-medium">{item.user.name}</p>
                      <p className="text-[11px] text-muted-foreground">{item.user.role}</p>
                    </TableCell>
                    <TableCell>
                      <Badge variant={item.status === "ABERTO" ? "success" : "secondary"}>
                        {cashStatusLabel(item.status)}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-right tabular-nums">
                      {formatBRL(item.openingAmountCents)}
                    </TableCell>
                    <TableCell className="text-right tabular-nums">
                      {formatBRL(item.salesTotalCents)}
                      <p className="text-[11px] text-muted-foreground">{item.salesCount} venda(s)</p>
                    </TableCell>
                    <TableCell className="text-right tabular-nums">
                      {formatBRL(item.expectedCashCents)}
                    </TableCell>
                    <TableCell className="text-right tabular-nums">
                      {item.countedCashCents === null ? "—" : formatBRL(item.countedCashCents)}
                    </TableCell>
                    <TableCell
                      className={cn(
                        "text-right font-semibold tabular-nums",
                        item.differenceCents === null
                          ? "text-muted-foreground"
                          : item.differenceCents === 0
                            ? "text-emerald-600"
                            : item.differenceCents > 0
                              ? "text-sky-600"
                              : "text-red-600",
                      )}
                    >
                      {item.differenceCents === null ? "—" : formatBRL(item.differenceCents)}
                    </TableCell>
                    <TableCell className="pr-5 text-right">
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => setDetailId(item.id)}
                      >
                        <Eye className="size-3.5" /> Detalhes
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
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

      <OpenCashDialog
        key={openCash ? "cash-open" : "cash-closed"}
        open={openCash}
        onOpenChange={setOpenCash}
        onOpened={() => void mutateCurrent()}
      />
      <CashMovementDialog
        key={`${movementOpen ? "movement-open" : "movement-closed"}-${movementType}`}
        open={movementOpen}
        onOpenChange={setMovementOpen}
        summary={current ?? null}
        initialType={movementType}
      />
      <CloseCashDialog
        key={closeOpen ? "close-open" : "close-closed"}
        open={closeOpen}
        onOpenChange={setCloseOpen}
        summary={current ?? null}
      />
      <CashSessionDetailDialog id={detailId} onClose={() => setDetailId(null)} />
    </div>
  );
}

function CashSessionDetailDialog({
  id,
  onClose,
}: {
  id: string | null;
  onClose: () => void;
}) {
  const { data, isLoading } = useSWR<CashSummary>(
    id ? `/cash-sessions/${id}` : null,
    (path: string) => api.get<CashSummary>(path),
  );

  return (
    <Dialog open={Boolean(id)} onOpenChange={(open) => (!open ? onClose() : undefined)}>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle>Detalhes do caixa</DialogTitle>
          <DialogDescription>
            {data
              ? `${data.session.status === "ABERTO" ? "Caixa aberto" : "Caixa fechado"} · ${formatDateTime(data.session.openedAt)}`
              : "Carregando..."}
          </DialogDescription>
        </DialogHeader>

        {isLoading || !data ? (
          <div className="flex items-center gap-2 py-8 text-sm text-muted-foreground">
            <Loader2 className="size-4 animate-spin" /> Carregando resumo...
          </div>
        ) : (
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              {[
                { label: "Fundo", value: formatBRL(data.totals.openingAmountCents) },
                { label: "Vendas", value: formatBRL(data.totals.salesTotalCents) },
                { label: "Esperado", value: formatBRL(data.totals.expectedCashCents) },
                {
                  label: "Diferença",
                  value:
                    data.totals.differenceCents === null
                      ? "—"
                      : formatBRL(data.totals.differenceCents),
                },
              ].map((item) => (
                <div key={item.label} className="rounded-xl bg-muted/50 p-3">
                  <p className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
                    {item.label}
                  </p>
                  <p className="mt-1 text-sm font-bold tabular-nums">{item.value}</p>
                </div>
              ))}
            </div>

            <div className="grid gap-2 rounded-xl border border-border p-3 sm:grid-cols-2">
              {methodOrder.map((method) => (
                <div key={method} className="flex justify-between text-sm">
                  <span className="text-muted-foreground">{paymentLabel(method)}</span>
                  <span className="font-semibold tabular-nums">
                    {formatBRL(data.payments[method])}
                  </span>
                </div>
              ))}
              <div className="flex justify-between text-sm">
                <span className="text-muted-foreground">Sangrias</span>
                <span className="font-semibold tabular-nums text-red-600">
                  -{formatBRL(data.totals.sangriasCents)}
                </span>
              </div>
              <div className="flex justify-between text-sm">
                <span className="text-muted-foreground">Reforços</span>
                <span className="font-semibold tabular-nums text-emerald-600">
                  +{formatBRL(data.totals.reforcosCents)}
                </span>
              </div>
            </div>

            {data.movements.length > 0 ? (
              <div className="max-h-56 space-y-1.5 overflow-y-auto">
                {data.movements.map((movement) => (
                  <div
                    key={movement.id}
                    className="flex items-center justify-between rounded-lg border border-border/60 px-3 py-2 text-xs"
                  >
                    <div className="min-w-0">
                      <p className="font-medium">
                        {movement.type === "SANGRIA"
                          ? "Sangria"
                          : movement.type === "REFORCO"
                            ? "Reforço"
                            : movement.type === "VENDA"
                              ? "Venda"
                              : movement.type === "RECEBIMENTO_FIADO"
                                ? `Recebimento de fiado${
                                    movement.paymentMethod
                                      ? ` (${paymentLabel(movement.paymentMethod)})`
                                      : ""
                                  }`
                                : "Estorno"}
                      </p>
                      <p className="truncate text-muted-foreground">
                        {formatTime(movement.createdAt)} · {movement.user.name}
                        {movement.reason ? ` · ${movement.reason}` : ""}
                      </p>
                    </div>
                    <span
                      className={cn(
                        "font-bold tabular-nums",
                        movement.amountCents >= 0 ? "text-emerald-600" : "text-red-600",
                      )}
                    >
                      {movement.amountCents >= 0 ? "+" : "-"}
                      {formatBRL(Math.abs(movement.amountCents))}
                    </span>
                  </div>
                ))}
              </div>
            ) : null}

            {data.session.status === "ABERTO" ? (
              <Badge variant="success">Caixa em andamento</Badge>
            ) : (
              <p className="flex items-center gap-2 rounded-xl bg-muted/60 px-3 py-2 text-xs text-muted-foreground">
                <LockKeyhole className="size-3.5" /> Fechamento somente leitura. Contado:{" "}
                {formatBRL(data.session.countedCashCents ?? 0)}
              </p>
            )}
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
