"use client";

import Link from "next/link";
import useSWR from "swr";
import { Loader2, ShieldAlert } from "lucide-react";
import { PurchaseEditor } from "@/components/purchases/purchase-editor";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { api, ApiError } from "@/lib/api";
import { useAuth } from "@/lib/auth-context";
import { isStockRole } from "@/lib/permissions";
import type { Purchase } from "@/lib/types";

export function EditPurchaseClient({ id }: { id: string }) {
  const { user } = useAuth();
  const { data: purchase, error, isLoading } = useSWR<Purchase>(
    `/purchases/${id}`,
    (path: string) => api.get<Purchase>(path),
  );

  if (!isStockRole(user?.role)) {
    return (
      <Card className="mx-auto mt-10 max-w-md p-8 text-center">
        <ShieldAlert className="mx-auto size-10 text-muted-foreground/50" />
        <h1 className="mt-3 text-lg font-bold">Acesso restrito</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Seu perfil não pode editar notas de compra.
        </p>
        <Button asChild variant="outline" className="mt-4">
          <Link href={`/compras/${id}`}>Ver nota</Link>
        </Button>
      </Card>
    );
  }

  if (isLoading) {
    return (
      <div className="flex min-h-[300px] items-center justify-center gap-2 text-sm text-muted-foreground">
        <Loader2 className="size-4 animate-spin" /> Carregando rascunho...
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

  if (purchase.status !== "RASCUNHO") {
    return (
      <Card className="mx-auto mt-10 max-w-md p-8 text-center">
        <p className="font-semibold">Esta nota não é mais um rascunho</p>
        <p className="mt-1 text-sm text-muted-foreground">
          Notas confirmadas ou canceladas são somente leitura.
        </p>
        <Button asChild variant="outline" className="mt-4">
          <Link href={`/compras/${id}`}>Abrir nota</Link>
        </Button>
      </Card>
    );
  }

  return <PurchaseEditor initial={purchase} />;
}
