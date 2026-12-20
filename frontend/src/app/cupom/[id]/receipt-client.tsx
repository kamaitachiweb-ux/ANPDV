"use client";

import Link from "next/link";
import useSWR from "swr";
import { ArrowLeft, Loader2, Printer } from "lucide-react";
import { Button } from "@/components/ui/button";
import { api, ApiError } from "@/lib/api";
import { useAuth } from "@/lib/auth-context";
import { formatBRL, formatDateTime, paymentLabel } from "@/lib/format";
import type { Sale } from "@/lib/types";

export function ReceiptClient({ id }: { id: string }) {
  const { user, loading } = useAuth();
  const { data: sale, error, isLoading } = useSWR<Sale>(
    user ? `/sales/${id}` : null,
    (path: string) => api.get<Sale>(path),
  );

  if (loading || isLoading) {
    return (
      <div className="flex min-h-dvh items-center justify-center gap-2 bg-zinc-100 text-sm text-zinc-500">
        <Loader2 className="size-4 animate-spin" /> Carregando comprovante...
      </div>
    );
  }

  if (!user) {
    return (
      <div className="flex min-h-dvh flex-col items-center justify-center gap-3 bg-zinc-100">
        <p className="text-sm text-zinc-600">Faça login para visualizar o comprovante.</p>
        <Button asChild>
          <Link href="/login">Ir para o login</Link>
        </Button>
      </div>
    );
  }

  if (error || !sale) {
    return (
      <div className="flex min-h-dvh flex-col items-center justify-center gap-3 bg-zinc-100">
        <p className="text-sm text-zinc-600">
          {error instanceof ApiError ? error.message : "Comprovante não encontrado."}
        </p>
        <Button asChild variant="outline">
          <Link href="/vendas">Voltar para vendas</Link>
        </Button>
      </div>
    );
  }

  const paymentsTotal = sale.payments.reduce((acc, payment) => acc + payment.amountCents, 0);

  return (
    <div className="print-reset min-h-dvh bg-zinc-200 px-4 py-8">
      <div className="no-print mx-auto mb-4 flex max-w-sm items-center justify-between gap-2">
        <Button asChild variant="outline" size="sm">
          <Link href="/vendas">
            <ArrowLeft className="size-4" /> Voltar
          </Link>
        </Button>
        <Button size="sm" onClick={() => window.print()}>
          <Printer className="size-4" /> Imprimir
        </Button>
      </div>

      <div className="receipt mx-auto rounded-sm p-5 shadow-lg">
        <div className="text-center">
          <p className="text-base font-bold uppercase leading-tight">
            {sale.company?.name ?? "Empresa"}
          </p>
          {sale.company?.document ? <p className="text-[11px]">CNPJ: {sale.company.document}</p> : null}
          {sale.company?.phone ? <p className="text-[11px]">Tel: {sale.company.phone}</p> : null}
        </div>

        <div className="my-3 border-t border-dashed border-black/40" />

        <div className="space-y-0.5 text-[11px]">
          <div className="flex justify-between">
            <span>Venda</span>
            <span className="font-bold">#{String(sale.number).padStart(6, "0")}</span>
          </div>
          <div className="flex justify-between">
            <span>Data</span>
            <span>{formatDateTime(sale.createdAt)}</span>
          </div>
          <div className="flex justify-between">
            <span>Operador</span>
            <span>{sale.user?.name}</span>
          </div>
          {sale.customer ? (
            <div className="flex justify-between">
              <span>Cliente</span>
              <span className="max-w-[60%] truncate text-right">{sale.customer.name}</span>
            </div>
          ) : null}
        </div>

        {sale.status === "CANCELADA" ? (
          <div className="my-3 border-y border-black py-1 text-center text-xs font-bold uppercase">
            *** Venda cancelada ***
          </div>
        ) : null}

        <div className="my-3 border-t border-dashed border-black/40" />

        <table className="w-full text-[11px]">
          <thead>
            <tr className="border-b border-dashed border-black/40 text-left">
              <th className="pb-1 font-normal">Item</th>
              <th className="pb-1 text-center font-normal">Qtd</th>
              <th className="pb-1 text-right font-normal">Total</th>
            </tr>
          </thead>
          <tbody>
            {sale.items.map((item) => (
              <tr key={item.id} className="align-top">
                <td className="py-1 pr-1">
                  <p className="leading-tight">{item.productName}</p>
                  <p className="text-[10px] text-black/60">
                    {formatBRL(item.unitPriceCents)} un.
                    {item.discountCents > 0
                      ? ` · desc. ${formatBRL(item.discountCents)}`
                      : ""}
                  </p>
                </td>
                <td className="py-1 text-center">{item.quantity}</td>
                <td className="py-1 text-right">{formatBRL(item.totalCents)}</td>
              </tr>
            ))}
          </tbody>
        </table>

        <div className="my-3 border-t border-dashed border-black/40" />

        <div className="space-y-0.5 text-[11px]">
          <div className="flex justify-between">
            <span>Subtotal</span>
            <span>{formatBRL(sale.subtotalCents)}</span>
          </div>
          {sale.discountCents > 0 ? (
            <div className="flex justify-between">
              <span>Descontos</span>
              <span>-{formatBRL(sale.discountCents)}</span>
            </div>
          ) : null}
          <div className="mt-1 flex justify-between border-t border-black/30 pt-1 text-sm font-bold">
            <span>TOTAL</span>
            <span>{formatBRL(sale.totalCents)}</span>
          </div>
        </div>

        <div className="my-3 border-t border-dashed border-black/40" />

        <div className="space-y-0.5 text-[11px]">
          {sale.payments.map((payment) => (
            <div key={payment.id}>
              <div className="flex justify-between">
                <span>
                  {paymentLabel(payment.method)}
                  {payment.installments && payment.installments > 1
                    ? ` (${payment.installments}x)`
                    : ""}
                </span>
                <span>{formatBRL(payment.amountCents)}</span>
              </div>
              {payment.identification ? (
                <p className="text-[10px] text-black/50">ID: {payment.identification}</p>
              ) : null}
              {payment.method === "DINHEIRO" && payment.receivedCents ? (
                <p className="flex justify-between text-[10px] text-black/60">
                  <span>Recebido</span>
                  <span>{formatBRL(payment.receivedCents)}</span>
                </p>
              ) : null}
              {payment.method === "DINHEIRO" && payment.changeCents > 0 ? (
                <p className="flex justify-between text-[10px] text-black/60">
                  <span>Troco</span>
                  <span>{formatBRL(payment.changeCents)}</span>
                </p>
              ) : null}
            </div>
          ))}
          <div className="flex justify-between text-[10px] text-black/60">
            <span>Total aplicado</span>
            <span>{formatBRL(paymentsTotal)}</span>
          </div>
          {sale.changeCents > 0 ? (
            <div className="flex justify-between font-bold">
              <span>TROCO</span>
              <span>{formatBRL(sale.changeCents)}</span>
            </div>
          ) : null}
          {sale.receivable ? (
            <div className="mt-1 flex justify-between font-bold">
              <span>FIADO</span>
              <span>Vence {formatDateTime(sale.receivable.dueDate).split(",")[0]}</span>
            </div>
          ) : null}
        </div>

        <div className="my-3 border-t border-dashed border-black/40" />

        <div className="text-center text-[10px] leading-tight">
          <p className="font-bold uppercase">Comprovante não fiscal</p>
          <p className="mt-1">Obrigado pela preferência!</p>
          <p className="mt-1 text-black/50">
            Emitido em {formatDateTime(new Date().toISOString())}
          </p>
        </div>
      </div>
    </div>
  );
}
