"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import useSWR from "swr";
import {
  ArrowLeft,
  Ban,
  CheckCircle2,
  DollarSign,
  Loader2,
  Pencil,
  RotateCcw,
  Trash2,
  Truck,
} from "lucide-react";
import { toast } from "sonner";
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
import { Textarea } from "@/components/ui/textarea";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { api, ApiError } from "@/lib/api";
import { useAuth } from "@/lib/auth-context";
import {
  formatBRL,
  formatDate,
  formatDateTime,
  formatDocument,
  formatQuantity,
  paymentStatusLabel,
  purchaseStatusLabel,
} from "@/lib/format";
import { canCancelPurchase, canManagePayments, isStockRole } from "@/lib/permissions";
import type { Purchase } from "@/lib/types";
import {
  refreshDashboard,
  refreshProducts,
  refreshPurchases,
  refreshStockMovements,
} from "@/lib/swr-helpers";

export function PurchaseDetailClient({ id }: { id: string }) {
  const router = useRouter();
  const { user } = useAuth();
  const canWrite = isStockRole(user?.role);
  const canCancel = canCancelPurchase(user?.role);
  const canPayment = canManagePayments(user?.role);

  const { data: purchase, error, isLoading, mutate } = useSWR<Purchase>(
    `/purchases/${id}`,
    (path: string) => api.get<Purchase>(path),
  );

  const [confirmOpen, setConfirmOpen] = useState(false);
  const [cancelOpen, setCancelOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [cancelReason, setCancelReason] = useState("");
  const [busy, setBusy] = useState(false);

  async function refreshAll() {
    await Promise.all([
      mutate(),
      refreshPurchases(),
      refreshStockMovements(),
      refreshProducts(),
      refreshDashboard(),
    ]);
  }

  async function confirmPurchase() {
    setBusy(true);
    try {
      await api.post(`/purchases/${id}/confirm`);
      toast.success("Nota confirmada. Estoque e custo médio atualizados.");
      setConfirmOpen(false);
      await refreshAll();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : "Não foi possível confirmar.");
    } finally {
      setBusy(false);
    }
  }

  async function cancelPurchase() {
    if (cancelReason.trim().length < 3) {
      toast.error("Informe o motivo do cancelamento.");
      return;
    }
    setBusy(true);
    try {
      await api.post(`/purchases/${id}/cancel`, { reason: cancelReason.trim() });
      toast.success("Nota cancelada. Estoque estornado.");
      setCancelOpen(false);
      setCancelReason("");
      await refreshAll();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : "Não foi possível cancelar.");
    } finally {
      setBusy(false);
    }
  }

  async function deleteDraft() {
    setBusy(true);
    try {
      await api.delete(`/purchases/${id}`);
      toast.success("Rascunho excluído.");
      await Promise.all([refreshPurchases(), refreshStockMovements()]);
      router.push("/compras");
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : "Não foi possível excluir.");
      setBusy(false);
    }
  }

  async function togglePayment() {
    if (!purchase) return;
    setBusy(true);
    try {
      await api.patch(`/purchases/${id}/payment`, {
        paid: purchase.paymentStatus !== "PAGO",
      });
      toast.success(
        purchase.paymentStatus === "PAGO"
          ? "Pagamento reaberto como pendente."
          : "Nota marcada como paga.",
      );
      await refreshAll();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : "Não foi possível atualizar.");
    } finally {
      setBusy(false);
    }
  }

  if (isLoading) {
    return (
      <div className="flex min-h-[300px] items-center justify-center gap-2 text-sm text-muted-foreground">
        <Loader2 className="size-4 animate-spin" /> Carregando nota...
      </div>
    );
  }

  if (error || !purchase) {
    return (
      <Card className="mx-auto mt-10 max-w-md p-8 text-center">
        <p className="font-semibold">Nota não encontrada</p>
        <p className="mt-1 text-sm text-muted-foreground">
          {error instanceof ApiError ? error.message : "Verifique o link e tente novamente."}
        </p>
        <Button asChild variant="outline" className="mt-4">
          <Link href="/compras">Voltar para notas</Link>
        </Button>
      </Card>
    );
  }

  const statusBadge =
    purchase.status === "CONFIRMADA"
      ? "success"
      : purchase.status === "CANCELADA"
        ? "danger"
        : "warning";

  return (
    <div className="space-y-5">
      <div>
        <Button asChild variant="ghost" size="sm" className="-ml-2 mb-1 text-muted-foreground">
          <Link href="/compras">
            <ArrowLeft className="size-4" /> Notas de compra
          </Link>
        </Button>
        <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">
                Nota {purchase.number}
                {purchase.serie ? ` / ${purchase.serie}` : ""}
              </h1>
              <Badge variant={statusBadge}>{purchaseStatusLabel(purchase.status)}</Badge>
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
            </div>
            <p className="mt-1 text-sm text-muted-foreground">
              Entrada em {formatDate(purchase.entryDate)} · operador {purchase.user.name}
            </p>
          </div>

          <div className="flex flex-wrap gap-2">
            {purchase.status === "RASCUNHO" && canWrite ? (
              <>
                <Button asChild variant="outline">
                  <Link href={`/compras/${purchase.id}/editar`}>
                    <Pencil className="size-4" /> Editar
                  </Link>
                </Button>
                <Button onClick={() => setConfirmOpen(true)}>
                  <CheckCircle2 className="size-4" /> Confirmar nota
                </Button>
                <Button
                  variant="ghost"
                  className="text-red-600 hover:bg-red-50 hover:text-red-700"
                  onClick={() => setDeleteOpen(true)}
                >
                  <Trash2 className="size-4" /> Excluir
                </Button>
              </>
            ) : null}
            {purchase.status === "CONFIRMADA" && canCancel ? (
              <Button
                variant="outline"
                className="border-red-200 text-red-700 hover:bg-red-50"
                onClick={() => setCancelOpen(true)}
              >
                <Ban className="size-4" /> Cancelar nota
              </Button>
            ) : null}
            {purchase.status === "CONFIRMADA" && canPayment ? (
              <Button variant="outline" disabled={busy} onClick={() => void togglePayment()}>
                {busy ? (
                  <Loader2 className="size-4 animate-spin" />
                ) : purchase.paymentStatus === "PAGO" ? (
                  <RotateCcw className="size-4" />
                ) : (
                  <DollarSign className="size-4" />
                )}
                {purchase.paymentStatus === "PAGO" ? "Reabrir pagamento" : "Marcar como pago"}
              </Button>
            ) : null}
          </div>
        </div>
      </div>

      <div className="grid gap-4 lg:grid-cols-[1.5fr_1fr]">
        <Card>
          <CardHeader>
            <CardTitle>Itens da nota</CardTitle>
          </CardHeader>
          <CardContent className="px-0">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="pl-5">Produto</TableHead>
                  <TableHead className="text-right">Qtd.</TableHead>
                  <TableHead className="text-right">Custo unit.</TableHead>
                  <TableHead className="pr-5 text-right">Total</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {purchase.items.map((item) => (
                  <TableRow key={item.id}>
                    <TableCell className="pl-5">
                      <p className="font-medium">{item.productName}</p>
                      <p className="text-[11px] text-muted-foreground">
                        {item.product?.sku ?? "—"} · estoque atual {item.product?.stock ?? "—"}
                      </p>
                    </TableCell>
                    <TableCell className="text-right tabular-nums">
                      {formatQuantity(item.quantity)}
                    </TableCell>
                    <TableCell className="text-right tabular-nums">
                      {formatBRL(item.unitCostCents)}
                    </TableCell>
                    <TableCell className="pr-5 text-right font-semibold tabular-nums">
                      {formatBRL(item.totalCents)}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>

        <div className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle>Resumo</CardTitle>
            </CardHeader>
            <CardContent className="space-y-2 text-sm">
              <div className="flex justify-between text-muted-foreground">
                <span>Produtos</span>
                <span className="tabular-nums">
                  {formatBRL(purchase.totalCents - purchase.freightCents + purchase.discountCents)}
                </span>
              </div>
              <div className="flex justify-between text-muted-foreground">
                <span>Frete</span>
                <span className="tabular-nums">+{formatBRL(purchase.freightCents)}</span>
              </div>
              <div className="flex justify-between text-muted-foreground">
                <span>Desconto</span>
                <span className="tabular-nums">-{formatBRL(purchase.discountCents)}</span>
              </div>
              <div className="flex items-baseline justify-between border-t border-border pt-2">
                <span className="font-semibold">Total da nota</span>
                <span className="text-2xl font-bold tabular-nums">
                  {formatBRL(purchase.totalCents)}
                </span>
              </div>
              <div className="mt-3 space-y-1.5 border-t border-border pt-3 text-xs text-muted-foreground">
                <p>
                  Emissão: <strong className="text-foreground">{formatDate(purchase.issueDate)}</strong>
                </p>
                <p>
                  Entrada: <strong className="text-foreground">{formatDate(purchase.entryDate)}</strong>
                </p>
                <p>
                  Vencimento:{" "}
                  <strong className="text-foreground">
                    {purchase.dueDate ? formatDate(purchase.dueDate) : "—"}
                  </strong>
                </p>
                {purchase.paymentStatus === "PAGO" && purchase.paidAt ? (
                  <p>Pago em {formatDateTime(purchase.paidAt)}</p>
                ) : null}
                {purchase.confirmedAt ? (
                  <p>Confirmada em {formatDateTime(purchase.confirmedAt)}</p>
                ) : null}
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Truck className="size-4 text-emerald-600" /> Fornecedor
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-1.5 text-sm">
              <p className="font-semibold">{purchase.supplier.name}</p>
              <p className="text-xs text-muted-foreground">
                {formatDocument(purchase.supplier.document)}
              </p>
              {purchase.supplier.phone ? (
                <p className="text-xs text-muted-foreground">{purchase.supplier.phone}</p>
              ) : null}
              {purchase.supplier.email ? (
                <p className="text-xs text-muted-foreground">{purchase.supplier.email}</p>
              ) : null}
            </CardContent>
          </Card>

          {purchase.notes ? (
            <Card>
              <CardHeader>
                <CardTitle>Observações</CardTitle>
              </CardHeader>
              <CardContent className="text-sm text-muted-foreground">{purchase.notes}</CardContent>
            </Card>
          ) : null}

          {purchase.status === "CANCELADA" ? (
            <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800">
              <p className="font-semibold">Nota cancelada</p>
              <p className="mt-1 text-xs">{purchase.cancelReason}</p>
              {purchase.canceledBy ? (
                <p className="mt-1 text-[11px]">
                  Por {purchase.canceledBy.name} em {formatDateTime(purchase.canceledAt)}
                </p>
              ) : null}
            </div>
          ) : null}
        </div>
      </div>

      <Dialog open={confirmOpen} onOpenChange={setConfirmOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Confirmar entrada da nota?</DialogTitle>
            <DialogDescription>
              O estoque será aumentado, o custo médio ponderado será recalculado e uma
              movimentação ENTRADA será registrada. Esta ação não pode ser desfeita sem
              cancelar a nota.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setConfirmOpen(false)}>
              Voltar
            </Button>
            <Button variant="success" disabled={busy} onClick={() => void confirmPurchase()}>
              {busy ? <Loader2 className="size-4 animate-spin" /> : <CheckCircle2 className="size-4" />}
              Confirmar e dar entrada
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={cancelOpen} onOpenChange={setCancelOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Cancelar nota confirmada</DialogTitle>
            <DialogDescription>
              O estoque será estornado. O cancelamento é bloqueado se algum produto não tiver
              saldo suficiente para devolver.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-2">
            <Textarea
              value={cancelReason}
              onChange={(event) => setCancelReason(event.target.value)}
              placeholder="Motivo do cancelamento"
              maxLength={300}
              autoFocus
            />
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setCancelOpen(false)}>
              Voltar
            </Button>
            <Button variant="destructive" disabled={busy} onClick={() => void cancelPurchase()}>
              {busy ? <Loader2 className="size-4 animate-spin" /> : <Ban className="size-4" />}
              Confirmar cancelamento
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={deleteOpen} onOpenChange={setDeleteOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Excluir rascunho?</DialogTitle>
            <DialogDescription>
              O rascunho e seus itens serão removidos. Nenhum estoque foi movimentado.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDeleteOpen(false)}>
              Manter
            </Button>
            <Button variant="destructive" disabled={busy} onClick={() => void deleteDraft()}>
              {busy ? <Loader2 className="size-4 animate-spin" /> : <Trash2 className="size-4" />}
              Excluir rascunho
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
