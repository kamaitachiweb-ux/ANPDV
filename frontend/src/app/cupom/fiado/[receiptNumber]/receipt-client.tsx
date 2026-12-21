"use client";

import Link from "next/link";
import useSWR from "swr";
import { ArrowLeft, Loader2, Printer } from "lucide-react";
import { Button } from "@/components/ui/button";
import { api, ApiError } from "@/lib/api";
import { useAuth } from "@/lib/auth-context";
import { formatBRL, formatDateTime, paymentLabel } from "@/lib/format";

interface ReceiptPayment {
  id: string;
  receiptNumber: number;
  amountCents: number;
  method: string;
  note: string | null;
  createdAt: string;
  user?: { id: string; name: string } | null;
  receivable: {
    id: string;
    amountCents: number;
    paidCents: number;
    dueDate: string;
    status: string;
    customer: { id: string; name: string; document: string | null; phone: string | null };
    sale: { id: string; number: number; totalCents: number; createdAt: string };
  };
}

export function ReceiptClient({ receiptNumber }: { receiptNumber: string }) {
  const { user, loading } = useAuth();
  const { data, error, isLoading } = useSWR<ReceiptPayment>(
    user ? `/receivables/receipts/${receiptNumber}` : null,
    (path: string) => api.get<ReceiptPayment>(path),
  );

  if (loading || isLoading) {
    return (
      <div className="flex min-h-dvh items-center justify-center gap-2 bg-zinc-100 text-sm text-zinc-500">
        <Loader2 className="size-4 animate-spin" /> Carregando recibo...
      </div>
    );
  }

  if (!user) {
    return (
      <div className="flex min-h-dvh flex-col items-center justify-center gap-3 bg-zinc-100">
        <p className="text-sm text-zinc-600">Faça login para visualizar o recibo.</p>
        <Button asChild>
          <Link href="/login">Ir para o login</Link>
        </Button>
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="flex min-h-dvh flex-col items-center justify-center gap-3 bg-zinc-100">
        <p className="text-sm text-zinc-600">
          {error instanceof ApiError ? error.message : "Recibo não encontrado."}
        </p>
        <Button asChild variant="outline">
          <Link href="/contas-a-prazo">Voltar para contas a prazo</Link>
        </Button>
      </div>
    );
  }

  const remaining = Math.max(0, data.receivable.amountCents - data.receivable.paidCents);

  return (
    <div className="print-reset min-h-dvh bg-zinc-200 px-4 py-8">
      <div className="no-print mx-auto mb-4 flex max-w-sm items-center justify-between gap-2">
        <Button asChild variant="outline" size="sm">
          <Link href="/contas-a-prazo">
            <ArrowLeft className="size-4" /> Voltar
          </Link>
        </Button>
        <Button size="sm" onClick={() => window.print()}>
          <Printer className="size-4" /> Imprimir
        </Button>
      </div>

      <div className="receipt mx-auto bg-white p-4 text-black">
        <div className="text-center">
          <p className="text-sm font-bold tracking-tight">ANPDV</p>
          <p className="text-[10px] text-black/60">by ANovaStudio</p>
          <p className="mt-2 text-xs font-bold">
            RECIBO DE PAGAMENTO #{String(data.receiptNumber).padStart(6, "0")}
          </p>
          <p className="text-[10px] text-black/60">{formatDateTime(data.createdAt)}</p>
        </div>

        <div className="my-2 border-t border-dashed border-black/40" />

        <div className="space-y-1 text-[11px]">
          <p className="font-bold">{data.receivable.customer.name}</p>
          <p className="text-black/70">{data.receivable.customer.document ?? "-"}</p>
          {data.receivable.customer.phone ? (
            <p className="text-black/70">{data.receivable.customer.phone}</p>
          ) : null}
          <p className="text-black/70">
            Venda #{String(data.receivable.sale.number).padStart(6, "0")} ·{" "}
            {formatDateTime(data.receivable.sale.createdAt)}
          </p>
        </div>

        <div className="my-2 border-t border-dashed border-black/40" />

        <div className="space-y-1 text-[11px]">
          <div className="flex justify-between">
            <span>Valor da compra a prazo</span>
            <span>{formatBRL(data.receivable.amountCents)}</span>
          </div>
          <div className="flex justify-between">
            <span>Total já recebido</span>
            <span>{formatBRL(data.receivable.paidCents)}</span>
          </div>
          <div className="flex justify-between font-bold">
            <span>Valor recebido agora</span>
            <span>{formatBRL(data.amountCents)}</span>
          </div>
          <div className="flex justify-between">
            <span>Forma de pagamento</span>
            <span>{paymentLabel(data.method)}</span>
          </div>
          {data.note ? (
            <div className="flex justify-between">
              <span>Observação</span>
              <span>{data.note}</span>
            </div>
          ) : null}
          {data.user ? (
            <div className="flex justify-between">
              <span>Recebido por</span>
              <span>{data.user.name}</span>
            </div>
          ) : null}
        </div>

        <div className="my-2 border-t border-dashed border-black/40" />

        <div className="flex justify-between text-[11px]">
          <span>Saldo restante</span>
          <span className="font-bold">{formatBRL(remaining)}</span>
        </div>

        <p className="mt-4 text-center text-[9px] text-black/50">
          Documento sem valor fiscal. ANPDV — Desenvolvido pela ANovaStudio.
        </p>
      </div>
    </div>
  );
}
