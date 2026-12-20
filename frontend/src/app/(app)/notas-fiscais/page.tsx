"use client";

import { FileText, Lock } from "lucide-react";
import { EmptyModule } from "@/components/empty-module";
import { PageHeader } from "@/components/page-header";
import { Card } from "@/components/ui/card";
import { useAuth } from "@/lib/auth-context";
import { canSeeFiscal } from "@/lib/permissions";

export default function FiscalNotesPage() {
  const { user } = useAuth();

  if (!canSeeFiscal(user?.role)) {
    return (
      <Card className="mx-auto mt-10 max-w-md p-8 text-center">
        <Lock className="mx-auto size-10 text-muted-foreground/50" />
        <h1 className="mt-3 text-lg font-bold">Acesso restrito</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Notas fiscais não estão disponíveis para o seu perfil.
        </p>
      </Card>
    );
  }

  return (
    <div className="space-y-5">
      <PageHeader
        title="Notas Fiscais"
        description="Emissão e acompanhamento de NFC-e e NF-e."
      />

      <EmptyModule
        icon={FileText}
        stage="Etapa 4"
        title="Emissão fiscal em construção"
        description="A emissão entra na Etapa 4 sobre uma camada de abstração de provedor fiscal, sempre começando em homologação. Nenhuma nota é emitida sem os dados fiscais completos da empresa e do produto."
        features={[
          "Dados fiscais da empresa, cliente e produto com validação",
          "NFC-e emitida ao finalizar a venda no PDV",
          "NF-e a partir de venda ou de tela própria",
          "Status PROCESSANDO, AUTORIZADA, REJEITADA e CANCELADA",
          "Download de XML e DANFE, com fila de reenvio",
          "Mensagem de rejeição legível e trilha de auditoria",
        ]}
        actionLabel="Voltar ao Dashboard"
        actionHref="/"
      />
    </div>
  );
}
