import type { Metadata } from "next";
import {
  BarChart3,
  Building2,
  Code2,
  Database,
  Layers,
  LockKeyhole,
  Package,
  ScanBarcode,
  ShieldCheck,
  Sparkles,
  Users,
  Wallet,
} from "lucide-react";
import { AnpdvMark } from "@/components/brand/anpdv-logo";
import { PageHeader } from "@/components/page-header";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { BRAND } from "@/lib/brand";

export const metadata: Metadata = {
  title: "Sobre o sistema",
  description: "Conheça o ANPDV, sistema de gestão comercial desenvolvido pela ANovaStudio.",
};

const modules = [
  {
    icon: ScanBarcode,
    title: "PDV rápido",
    text: "Leitor de código, quantidade por peso, atalhos, pagamento dividido, troco e venda a prazo.",
  },
  {
    icon: Package,
    title: "Estoque e compras",
    text: "Entradas, baixas, inventário, custo médio, alertas de reposição e histórico de movimentações.",
  },
  {
    icon: Wallet,
    title: "Caixa e financeiro",
    text: "Abertura, sangria, reforço, fechamento com conferência e contas a receber.",
  },
  {
    icon: Users,
    title: "Clientes e equipe",
    text: "Cadastro, limite de crédito, histórico de compras e permissões por função.",
  },
  {
    icon: BarChart3,
    title: "Indicadores",
    text: "Faturamento, lucro, ticket médio, produtos mais vendidos e estoque crítico.",
  },
  {
    icon: ShieldCheck,
    title: "Controle e auditoria",
    text: "Operações críticas registradas, isolamento por empresa e validação no servidor.",
  },
];

const technologies = [
  { icon: Layers, label: "Next.js e React" },
  { icon: Code2, label: "TypeScript" },
  { icon: Database, label: "PostgreSQL e Prisma" },
  { icon: LockKeyhole, label: "JWT e bcrypt" },
];

export default function AboutPage() {
  return (
    <div className="space-y-6">
      <PageHeader
        title="Sobre o ANPDV"
        description="A identidade, a proposta e a tecnologia por trás do sistema."
      />

      <Card className="overflow-hidden">
        <div className="relative border-b border-border bg-[#071f18] px-6 py-10 text-white sm:px-10">
          <div
            className="pointer-events-none absolute inset-0 opacity-50"
            style={{
              backgroundImage:
                "linear-gradient(rgba(255,255,255,0.04) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,0.04) 1px, transparent 1px)",
              backgroundSize: "42px 42px",
            }}
            aria-hidden
          />
          <div className="relative flex flex-col gap-8 lg:flex-row lg:items-center lg:justify-between">
            <div className="flex items-start gap-4">
              <AnpdvMark className="size-16 rounded-2xl" />
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="text-3xl font-bold tracking-[-0.04em]">ANPDV</h2>
                  <Badge className="border-emerald-400/20 bg-emerald-400/10 text-emerald-200">
                    versão {BRAND.version}
                  </Badge>
                </div>
                <p className="mt-2 text-lg font-medium text-emerald-100/90">{BRAND.tagline}</p>
                <p className="mt-3 max-w-2xl text-sm leading-relaxed text-emerald-50/60">
                  {BRAND.description} Desenvolvido para ser rápido no balcão e confiável na
                  gestão do negócio.
                </p>
              </div>
            </div>
            <div className="shrink-0 rounded-2xl border border-white/10 bg-white/[0.05] px-5 py-4 backdrop-blur-sm">
              <p className="text-[10px] font-semibold uppercase tracking-wider text-emerald-200/60">
                Desenvolvido por
              </p>
              <p className="mt-1 text-xl font-bold tracking-tight">{BRAND.developer}</p>
              <p className="mt-1 text-[11px] text-emerald-50/50">Software de gestão comercial</p>
            </div>
          </div>
        </div>

        <CardContent className="grid gap-4 p-6 sm:grid-cols-2 lg:grid-cols-3">
          {modules.map((module) => (
            <div
              key={module.title}
              className="rounded-xl border border-border bg-muted/25 p-4 transition hover:border-emerald-200 hover:bg-emerald-50/40"
            >
              <span className="flex size-10 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700 ring-1 ring-emerald-100">
                <module.icon className="size-5" />
              </span>
              <p className="mt-3 text-sm font-semibold">{module.title}</p>
              <p className="mt-1 text-xs leading-relaxed text-muted-foreground">{module.text}</p>
            </div>
          ))}
        </CardContent>
      </Card>

      <div className="grid gap-4 lg:grid-cols-3">
        <Card>
          <CardHeader>
            <div className="flex size-10 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700">
              <Sparkles className="size-5" />
            </div>
            <CardTitle className="pt-2">Nossa proposta</CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-sm leading-relaxed text-muted-foreground">
              Unir operação e gestão em uma interface limpa, sem planilhas paralelas. Cada
              venda atualiza estoque, caixa e indicadores na mesma transação.
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <div className="flex size-10 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700">
              <Building2 className="size-5" />
            </div>
            <CardTitle className="pt-2">Para quem é</CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-sm leading-relaxed text-muted-foreground">
              Mercados, mercearias, depósitos, lojas de bairro e pequenos negócios que
              precisam vender com agilidade e enxergar o resultado com clareza.
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <div className="flex size-10 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700">
              <ShieldCheck className="size-5" />
            </div>
            <CardTitle className="pt-2">Confiança</CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-sm leading-relaxed text-muted-foreground">
              Valores em centavos, quantidades decimais, permissões no backend e trilha de
              auditoria. O sistema não depende apenas da validação da tela.
            </p>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Tecnologia</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-wrap gap-2">
          {technologies.map((tech) => (
            <span
              key={tech.label}
              className="inline-flex items-center gap-2 rounded-xl border border-border bg-muted/40 px-3 py-2 text-xs font-medium text-muted-foreground"
            >
              <tech.icon className="size-4 text-emerald-600" />
              {tech.label}
            </span>
          ))}
        </CardContent>
      </Card>

      <p className="pb-2 text-center text-[11px] text-muted-foreground">
        {BRAND.name} — Desenvolvido pela {BRAND.developer}
      </p>
    </div>
  );
}
