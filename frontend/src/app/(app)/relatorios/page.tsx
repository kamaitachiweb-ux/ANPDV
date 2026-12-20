"use client";

import { BarChart3, Lock } from "lucide-react";
import { EmptyModule } from "@/components/empty-module";
import { PageHeader } from "@/components/page-header";
import { Card } from "@/components/ui/card";
import { useAuth } from "@/lib/auth-context";
import { canSeeReports } from "@/lib/permissions";

export default function ReportsPage() {
  const { user } = useAuth();

  if (!canSeeReports(user?.role)) {
    return (
      <Card className="mx-auto mt-10 max-w-md p-8 text-center">
        <Lock className="mx-auto size-10 text-muted-foreground/50" />
        <h1 className="mt-3 text-lg font-bold">Acesso restrito</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Relatórios completos são acessados pela gerência.
        </p>
      </Card>
    );
  }

  return (
    <div className="space-y-5">
      <PageHeader
        title="Relatórios"
        description="Análises de vendas, estoque e financeiro com dados reais."
      />

      <EmptyModule
        icon={BarChart3}
        stage="Etapa 3"
        title="Relatórios em construção"
        description="Os relatórios entram na Etapa 3, alimentados por endpoints agregados no banco, sem dados simulados, com filtro de período e exportação em PDF e Excel."
        features={[
          "Vendas por dia, semana e mês",
          "Faturamento x lucro estimado",
          "Produtos mais vendidos e vendas por categoria",
          "Vendas por forma de pagamento e por funcionário",
          "Contas a pagar x a receber no mês",
          "Projeção dos próximos 30 dias pelo histórico",
        ]}
        actionLabel="Voltar ao Dashboard"
        actionHref="/"
      />
    </div>
  );
}
