"use client";

import Link from "next/link";
import { CheckCircle2, Printer, ScanBarcode } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { formatBRL } from "@/lib/format";
import type { Sale } from "@/lib/types";

interface SaleSuccessDialogProps {
  sale: Sale | null;
  onClose: () => void;
}

export function SaleSuccessDialog({ sale, onClose }: SaleSuccessDialogProps) {
  return (
    <Dialog open={Boolean(sale)} onOpenChange={(open) => (!open ? onClose() : undefined)}>
      <DialogContent className="max-w-md text-center">
        <div className="mx-auto flex size-16 items-center justify-center rounded-full bg-emerald-100 text-emerald-600">
          <CheckCircle2 className="size-9" />
        </div>
        <DialogHeader className="items-center">
          <DialogTitle className="text-xl">Venda concluída!</DialogTitle>
          <DialogDescription>
            Venda #{sale ? String(sale.number).padStart(6, "0") : ""} registrada e estoque
            atualizado.
          </DialogDescription>
        </DialogHeader>

        {sale ? (
          <div className="space-y-3">
            <div className="rounded-2xl bg-muted/60 p-5">
              <p className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                Total
              </p>
              <p className="text-3xl font-bold tracking-tight tabular-nums">
                {formatBRL(sale.totalCents)}
              </p>
              {sale.changeCents > 0 ? (
                <p className="mt-2 inline-flex rounded-full bg-emerald-100 px-3 py-1 text-sm font-bold text-emerald-700">
                  Troco: {formatBRL(sale.changeCents)}
                </p>
              ) : (
                <p className="mt-2 text-xs text-muted-foreground">Sem troco</p>
              )}
            </div>
            <div className="flex flex-col gap-2">
              <Button asChild variant="outline">
                <Link href={`/cupom/${sale.id}`} target="_blank">
                  <Printer className="size-4" /> Imprimir comprovante
                </Link>
              </Button>
              <Button onClick={onClose}>
                <ScanBarcode className="size-4" /> Nova venda
              </Button>
            </div>
          </div>
        ) : null}
      </DialogContent>
    </Dialog>
  );
}
