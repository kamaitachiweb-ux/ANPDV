"use client";

import { useEffect, useMemo, useState } from "react";
import useSWR from "swr";
import {
  ArrowDownToLine,
  ArrowUpFromLine,
  ClipboardCheck,
  Filter,
  Loader2,
  PackageSearch,
  RefreshCw,
} from "lucide-react";
import { PageHeader } from "@/components/page-header";
import { StockOperationDialog } from "@/components/stock/stock-operation-dialog";
import { Badge } from "@/components/ui/badge";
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
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { api, ApiError } from "@/lib/api";
import { useAuth } from "@/lib/auth-context";
import {
  firstDayOfMonthISO,
  formatBRL,
  formatDateTime,
  formatQuantity,
  movementDirection,
  stockMovementLabel,
  todayISO,
} from "@/lib/format";
import { isStockRole } from "@/lib/permissions";
import type { PaginationMeta, StockMovement, UserOption } from "@/lib/types";
import { cn } from "@/lib/utils";

const typeOptions = [
  { value: "all", label: "Todos os tipos" },
  { value: "ENTRADA", label: "Entrada por compra" },
  { value: "ENTRADA_AVULSA", label: "Entrada avulsa" },
  { value: "VENDA", label: "Venda" },
  { value: "ESTORNO_VENDA", label: "Estorno de venda" },
  { value: "BAIXA", label: "Baixa manual" },
  { value: "AJUSTE", label: "Ajuste de inventário" },
  { value: "ESTORNO_COMPRA", label: "Estorno de compra" },
  { value: "SAIDA", label: "Saída (ajuste legado)" },
];

export default function StockMovementsPage() {
  const { user } = useAuth();
  const canOperate = isStockRole(user?.role);

  const [from, setFrom] = useState(firstDayOfMonthISO());
  const [to, setTo] = useState(todayISO());
  const [type, setType] = useState("all");
  const [operator, setOperator] = useState("all");
  const [query, setQuery] = useState("");
  const [debounced, setDebounced] = useState("");
  const [page, setPage] = useState(1);

  const [dialogOpen, setDialogOpen] = useState(false);
  const [mode, setMode] = useState<"entry" | "exit" | "inventory">("entry");

  useEffect(() => {
    const timer = setTimeout(() => setDebounced(query.trim()), 280);
    return () => clearTimeout(timer);
  }, [query]);

  const key = useMemo(() => {
    const params = new URLSearchParams({
      from,
      to,
      type,
      page: String(page),
      pageSize: "15",
    });
    if (operator !== "all") params.set("userId", operator);
    if (debounced) params.set("q", debounced);
    return `/stock/movements?${params.toString()}`;
  }, [from, to, type, operator, page, debounced]);

  const { data, error, isLoading, isValidating, mutate } = useSWR<{
    data: StockMovement[];
    meta?: PaginationMeta;
  }>(key, (path: string) => api.getWithMeta<StockMovement[]>(path));

  const { data: users } = useSWR<UserOption[]>(
    "/users/options",
    (path: string) => api.get<UserOption[]>(path),
  );

  const movements = data?.data ?? [];
  const totalPages = Math.max(1, Math.ceil((data?.meta?.total ?? 0) / 15));

  function openDialog(nextMode: "entry" | "exit" | "inventory") {
    setMode(nextMode);
    setDialogOpen(true);
  }

  return (
    <div className="space-y-5">
      <PageHeader
        title="Movimentações de estoque"
        description="Entradas, vendas, baixas e ajustes — com custo, operador e data."
        actions={
          <>
            <Button variant="outline" onClick={() => void mutate()}>
              <RefreshCw className={cn("size-4", isValidating && "animate-spin")} /> Atualizar
            </Button>
            {canOperate ? (
              <>
                <Button variant="outline" onClick={() => openDialog("entry")}>
                  <ArrowUpFromLine className="size-4" /> Entrada avulsa
                </Button>
                <Button variant="outline" onClick={() => openDialog("exit")}>
                  <ArrowDownToLine className="size-4" /> Baixa
                </Button>
                <Button onClick={() => openDialog("inventory")}>
                  <ClipboardCheck className="size-4" /> Inventário
                </Button>
              </>
            ) : null}
          </>
        }
      />

      {!canOperate ? (
        <div className="rounded-xl border border-sky-200 bg-sky-50 px-4 py-3 text-sm text-sky-800">
          Seu perfil tem acesso somente para consulta ao histórico de movimentações.
        </div>
      ) : null}

      <Card>
        <CardHeader className="gap-3">
          <div className="flex items-center gap-2">
            <Filter className="size-4 text-muted-foreground" />
            <CardTitle>Filtros</CardTitle>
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
              <Label className="text-[11px] text-muted-foreground">Tipo</Label>
              <Select
                value={type}
                onValueChange={(value) => {
                  setType(value);
                  setPage(1);
                }}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {typeOptions.map((option) => (
                    <SelectItem key={option.value} value={option.value}>
                      {option.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1">
              <Label className="text-[11px] text-muted-foreground">Usuário</Label>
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
                  {(users ?? []).map((option) => (
                    <SelectItem key={option.id} value={option.id}>
                      {option.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1">
              <Label className="text-[11px] text-muted-foreground">Produto / motivo</Label>
              <Input
                value={query}
                onChange={(event) => {
                  setQuery(event.target.value);
                  setPage(1);
                }}
                placeholder="Nome, SKU, código ou motivo"
              />
            </div>
          </div>
        </CardHeader>

        <CardContent className="px-0 pb-0">
          {error instanceof ApiError ? (
            <div className="px-5 pb-5 text-sm text-red-600">{error.message}</div>
          ) : null}

          {isLoading ? (
            <div className="flex items-center gap-2 px-5 py-10 text-sm text-muted-foreground">
              <Loader2 className="size-4 animate-spin" /> Carregando movimentações...
            </div>
          ) : movements.length === 0 ? (
            <div className="flex flex-col items-center justify-center px-5 py-14 text-center">
              <PackageSearch className="size-9 text-muted-foreground/40" />
              <p className="mt-3 font-medium">Nenhuma movimentação encontrada</p>
              <p className="text-sm text-muted-foreground">
                Ajuste os filtros ou registre uma entrada/baixa.
              </p>
              {canOperate ? (
                <Button className="mt-4" onClick={() => openDialog("entry")}>
                  <ArrowUpFromLine className="size-4" /> Registrar entrada
                </Button>
              ) : null}
            </div>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="pl-5">Data</TableHead>
                  <TableHead>Produto</TableHead>
                  <TableHead>Tipo</TableHead>
                  <TableHead className="text-right">Qtd.</TableHead>
                  <TableHead className="text-right">Custo unit.</TableHead>
                  <TableHead className="text-right">Custo total</TableHead>
                  <TableHead className="text-right">Saldo</TableHead>
                  <TableHead>Usuário</TableHead>
                  <TableHead className="pr-5">Motivo / origem</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {movements.map((movement) => {
                  const direction = movementDirection(movement.type, movement.quantity);
                  const signed =
                    movement.type === "AJUSTE" && movement.quantity < 0
                      ? movement.quantity
                      : Math.abs(movement.quantity);
                  return (
                    <TableRow key={movement.id}>
                      <TableCell className="pl-5 text-xs text-muted-foreground">
                        {formatDateTime(movement.createdAt)}
                      </TableCell>
                      <TableCell>
                        <p className="max-w-[220px] truncate font-medium">
                          {movement.product.name}
                        </p>
                        <p className="text-[11px] text-muted-foreground">{movement.product.sku}</p>
                      </TableCell>
                      <TableCell>
                        <Badge
                          variant={
                            direction === "in"
                              ? "success"
                              : movement.type === "AJUSTE"
                                ? "info"
                                : "danger"
                          }
                        >
                          {stockMovementLabel(movement.type)}
                        </Badge>
                      </TableCell>
                      <TableCell
                        className={cn(
                          "text-right font-bold tabular-nums",
                          direction === "in" ? "text-emerald-600" : "text-red-600",
                        )}
                      >
                        {signed > 0 ? "+" : ""}
                        {formatQuantity(signed)}
                      </TableCell>
                      <TableCell className="text-right tabular-nums text-muted-foreground">
                        {formatBRL(movement.unitCostCents)}
                      </TableCell>
                      <TableCell className="text-right tabular-nums">
                        {formatBRL(movement.totalCostCents)}
                      </TableCell>
                      <TableCell className="text-right text-xs tabular-nums text-muted-foreground">
                        {formatQuantity(movement.previousStock)} →{" "}
                        {formatQuantity(movement.newStock)}
                      </TableCell>
                      <TableCell className="text-xs text-muted-foreground">
                        {movement.user.name}
                      </TableCell>
                      <TableCell className="pr-5">
                        <p className="max-w-[240px] truncate text-xs">
                          {movement.reason ?? "—"}
                        </p>
                        {movement.purchase ? (
                          <p className="text-[10px] text-muted-foreground">
                            Nota {movement.purchase.number}
                            {movement.purchase.serie ? `/${movement.purchase.serie}` : ""} ·{" "}
                            {movement.purchase.supplier.name}
                          </p>
                        ) : movement.sale ? (
                          <p className="text-[10px] text-muted-foreground">
                            Venda #{String(movement.sale.number).padStart(6, "0")}
                          </p>
                        ) : null}
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          )}

          <div className="flex items-center justify-between border-t border-border px-5 py-3">
            <p className="text-xs text-muted-foreground">
              Página {page} de {totalPages} · {data?.meta?.total ?? 0} movimentação(ões)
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

      <StockOperationDialog
        key={`${mode}-${dialogOpen ? "open" : "closed"}`}
        open={dialogOpen}
        onOpenChange={setDialogOpen}
        mode={mode}
      />
    </div>
  );
}
