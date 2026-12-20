"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import useSWR from "swr";
import {
  Eye,
  Filter,
  Loader2,
  Pencil,
  Plus,
  ReceiptText,
  RefreshCw,
  Search,
  Truck,
} from "lucide-react";
import { PageHeader } from "@/components/page-header";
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
  formatDate,
  paymentStatusLabel,
  purchaseStatusLabel,
  todayISO,
} from "@/lib/format";
import { isStockRole } from "@/lib/permissions";
import type { PaginationMeta, PurchaseListItem, Supplier } from "@/lib/types";

export default function PurchasesPage() {
  const { user } = useAuth();
  const canWrite = isStockRole(user?.role);

  const [from, setFrom] = useState(firstDayOfMonthISO());
  const [to, setTo] = useState(todayISO());
  const [status, setStatus] = useState("all");
  const [supplier, setSupplier] = useState("all");
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(1);

  const { data: suppliers } = useSWR<Supplier[]>(
    "/suppliers?active=all&pageSize=100",
    (path: string) => api.get<Supplier[]>(path),
  );

  const key = useMemo(() => {
    const params = new URLSearchParams({
      from,
      to,
      status,
      page: String(page),
      pageSize: "15",
    });
    if (supplier !== "all") params.set("supplierId", supplier);
    if (query.trim()) params.set("q", query.trim());
    return `/purchases?${params.toString()}`;
  }, [from, to, status, supplier, query, page]);

  const { data, error, isLoading, isValidating, mutate } = useSWR<{
    data: PurchaseListItem[];
    meta?: PaginationMeta;
  }>(key, (path: string) => api.getWithMeta<PurchaseListItem[]>(path));

  const purchases = data?.data ?? [];
  const totalPages = Math.max(1, Math.ceil((data?.meta?.total ?? 0) / 15));

  return (
    <div className="space-y-5">
      <PageHeader
        title="Notas de compra"
        description="Entradas de mercadorias, custos e contas a pagar."
        actions={
          <>
            <Button variant="outline" onClick={() => void mutate()}>
              <RefreshCw className="size-4" /> Atualizar
            </Button>
            {canWrite ? (
              <Button asChild>
                <Link href="/compras/nova">
                  <Plus className="size-4" /> Nova nota
                </Link>
              </Button>
            ) : null}
          </>
        }
      />

      <Card>
        <CardHeader className="gap-3">
          <div className="flex items-center gap-2">
            <Filter className="size-4 text-muted-foreground" />
            <CardTitle>Filtros</CardTitle>
          </div>
          <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-5">
            <div className="space-y-1">
              <Label className="text-[11px] text-muted-foreground">Entrada de</Label>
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
                  <SelectItem value="RASCUNHO">Rascunho</SelectItem>
                  <SelectItem value="CONFIRMADA">Confirmada</SelectItem>
                  <SelectItem value="CANCELADA">Cancelada</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1">
              <Label className="text-[11px] text-muted-foreground">Fornecedor</Label>
              <Select
                value={supplier}
                onValueChange={(value) => {
                  setSupplier(value);
                  setPage(1);
                }}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Todos</SelectItem>
                  {(suppliers ?? []).map((item) => (
                    <SelectItem key={item.id} value={item.id}>
                      {item.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1">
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
                  placeholder="Nº da nota ou fornecedor"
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
              <Loader2 className="size-4 animate-spin" /> Carregando notas...
            </div>
          ) : purchases.length === 0 ? (
            <div className="flex flex-col items-center justify-center px-5 py-14 text-center">
              <ReceiptText className="size-9 text-muted-foreground/40" />
              <p className="mt-3 font-medium">Nenhuma nota encontrada</p>
              <p className="text-sm text-muted-foreground">
                Registre a primeira entrada de mercadoria.
              </p>
              {canWrite ? (
                <Button asChild className="mt-4">
                  <Link href="/compras/nova">
                    <Plus className="size-4" /> Nova nota
                  </Link>
                </Button>
              ) : null}
            </div>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="pl-5">Nota</TableHead>
                  <TableHead>Fornecedor</TableHead>
                  <TableHead>Entrada</TableHead>
                  <TableHead className="text-right">Itens</TableHead>
                  <TableHead className="text-right">Total</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Pagamento</TableHead>
                  <TableHead className="pr-5 text-right">Ações</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {purchases.map((purchase) => (
                  <TableRow key={purchase.id}>
                    <TableCell className="pl-5">
                      <p className="font-semibold">
                        {purchase.number}
                        {purchase.serie ? ` / ${purchase.serie}` : ""}
                      </p>
                      <p className="text-[11px] text-muted-foreground">
                        Emissão {formatDate(purchase.issueDate)}
                      </p>
                    </TableCell>
                    <TableCell>
                      <div className="flex items-center gap-2">
                        <Truck className="size-3.5 text-muted-foreground" />
                        <span className="max-w-[220px] truncate text-sm">
                          {purchase.supplier.name}
                        </span>
                      </div>
                    </TableCell>
                    <TableCell className="text-xs text-muted-foreground">
                      {formatDate(purchase.entryDate)}
                    </TableCell>
                    <TableCell className="text-right tabular-nums">
                      {purchase._count.items}
                    </TableCell>
                    <TableCell className="text-right font-semibold tabular-nums">
                      {formatBRL(purchase.totalCents)}
                    </TableCell>
                    <TableCell>
                      <Badge
                        variant={
                          purchase.status === "CONFIRMADA"
                            ? "success"
                            : purchase.status === "CANCELADA"
                              ? "danger"
                              : "warning"
                        }
                      >
                        {purchaseStatusLabel(purchase.status)}
                      </Badge>
                    </TableCell>
                    <TableCell>
                      <Badge
                        variant={
                          purchase.paymentStatus === "PAGO"
                            ? "success"
                            : purchase.paymentStatus === "CANCELADO"
                              ? "secondary"
                              : "warning"
                        }
                      >
                        {paymentStatusLabel(purchase.paymentStatus)}
                      </Badge>
                    </TableCell>
                    <TableCell className="pr-5">
                      <div className="flex justify-end gap-1">
                        <Button asChild variant="ghost" size="icon-sm" title="Ver nota">
                          <Link href={`/compras/${purchase.id}`}>
                            <Eye className="size-4" />
                          </Link>
                        </Button>
                        {canWrite && purchase.status === "RASCUNHO" ? (
                          <Button asChild variant="ghost" size="icon-sm" title="Editar rascunho">
                            <Link href={`/compras/${purchase.id}/editar`}>
                              <Pencil className="size-4" />
                            </Link>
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
              Página {page} de {totalPages} · {data?.meta?.total ?? 0} nota(s)
              {isValidating ? " · atualizando..." : ""}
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
    </div>
  );
}
