"use client";

import Link from "next/link";
import { CreditCard, Lock } from "lucide-react";
import { EmptyModule } from "@/components/empty-module";
import { PageHeader } from "@/components/page-header";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { useAuth } from "@/lib/auth-context";
import { canManageFinance } from "@/lib/permissions";

export default function PayablesPage() {
  const { user } = useAuth();

  if (!canManageFinance(user?.role)) {
    return (
      <Card className="mx-auto mt-10 max-w-md p-8 text-center">
        <Lock className="mx-auto size-10 text-muted-foreground/50" />
        <h1 className="mt-3 text-lg font-bold">Acesso restrito</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Contas a pagar são gerenciadas pela gerência.
        </p>
      </Card>
    );
  }

  return (
    <div className="space-y-5">
      <PageHeader
        title="Contas a Pagar"
        description=" Compromissos com fornecedores e despesas da empresa."
      />

      <EmptyModule
        icon={CreditCard}
        stage="Etapa 2"
        title="Contas a Pagar em construção"
        description="O módulo entra na próxima etapa com cadastro completo, filtros por período e status, alertas de vencimento e baixa total ou parcial com lançamento no fluxo de caixa."
        features={[
          "Cadastro com fornecedor, descrição, categoria e valor",
          "Vencimento, número de parcelas e forma de pagamento",
          "Status ABERTA, PAGA, ATRASADA e CANCELADA",
          "Baixa total ou parcial registrada no caixa",
          "Alertas de vencimento: hoje, próximos 7 dias e atrasadas",
          "Cards com total a pagar, a receber, vencidas e saldo previsto",
        ]}
        actionLabel="Ver Entrada de Mercadorias"
        actionHref="/compras"
      />

      <div className="flex justify-center">
        <Button variant="outline" asChild>
          <Link href="/contas-a-receber">Ver Contas a Receber</Link>
        </Button>
      </div>
    </div>
  );
}
