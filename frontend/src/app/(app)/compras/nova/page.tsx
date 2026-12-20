"use client";

import Link from "next/link";
import { ShieldAlert } from "lucide-react";
import { PurchaseEditor } from "@/components/purchases/purchase-editor";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { useAuth } from "@/lib/auth-context";
import { isStockRole } from "@/lib/permissions";

export default function NewPurchasePage() {
  const { user } = useAuth();

  if (!isStockRole(user?.role)) {
    return (
      <Card className="mx-auto mt-10 max-w-md p-8 text-center">
        <ShieldAlert className="mx-auto size-10 text-muted-foreground/50" />
        <h1 className="mt-3 text-lg font-bold">Acesso restrito</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Apenas ADMIN, GERENTE e ESTOQUE podem lançar notas.
        </p>
        <Button asChild variant="outline" className="mt-4">
          <Link href="/compras">Voltar para notas</Link>
        </Button>
      </Card>
    );
  }

  return <PurchaseEditor />;
}
