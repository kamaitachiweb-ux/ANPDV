"use client";

import { useMemo } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ComposedChart,
  Line,
  Pie,
  PieChart,
  Area,
  AreaChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { formatBRL, formatQuantity } from "@/lib/format";
import type {
  DashboardCategory,
  DashboardFinanceMonth,
  DashboardPaymentMethod,
  DashboardProjection,
  DashboardSeller,
  DashboardSeriesPoint,
  DashboardTopProduct,
} from "@/lib/dashboard";
import { cn } from "@/lib/utils";

const AXIS = { fontSize: 11, fill: "#94a3b8" };
const GRID = { stroke: "#e5e7eb", strokeDasharray: "3 3", vertical: false };

const METHOD_COLORS: Record<string, string> = {
  DINHEIRO: "#047857",
  PIX: "#0ea5e9",
  DEBITO: "#6366f1",
  CREDITO: "#8b5cf6",
  VENDA_A_PRAZO: "#f59e0b",
  OUTRO: "#94a3b8",
};

const SERIES_COLORS = [
  "#047857",
  "#0ea5e9",
  "#8b5cf6",
  "#f59e0b",
  "#e11d48",
  "#14b8a6",
  "#f97316",
];

function moneyTick(value: number): string {
  if (value >= 1_000_000) return `${Math.round(value / 100_000)}k`;
  if (value >= 1_000) return `${(value / 1_000).toFixed(1)}k`;
  return String(Math.round(value));
}

function shortDay(day: string): string {
  const [, month, date] = day.split("-");
  return `${date}/${month}`;
}

function monthLabel(month: string): string {
  const [year, monthPart] = month.split("-");
  const names = [
    "jan",
    "fev",
    "mar",
    "abr",
    "mai",
    "jun",
    "jul",
    "ago",
    "set",
    "out",
    "nov",
    "dez",
  ];
  return `${names[Number(monthPart) - 1] ?? monthPart}/${year.slice(2)}`;
}

interface ChartCardProps {
  title: string;
  description?: string;
  action?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
}

function ChartCard({
  title,
  description,
  action,
  children,
  className,
}: ChartCardProps) {
  return (
    <Card className={cn("overflow-hidden", className)}>
      <CardHeader className="flex-row items-start justify-between gap-3 pb-2">
        <div>
          <CardTitle>{title}</CardTitle>
          {description ? (
            <p className="mt-0.5 text-xs text-muted-foreground">{description}</p>
          ) : null}
        </div>
        {action}
      </CardHeader>
      <CardContent className="pt-2">{children}</CardContent>
    </Card>
  );
}

const tooltipStyle = {
  contentStyle: {
    borderRadius: 12,
    border: "1px solid #e5e7eb",
    fontSize: 12,
    boxShadow: "0 12px 32px -24px rgba(16,24,40,0.45)",
  },
  labelStyle: { fontWeight: 600, marginBottom: 4 },
} as const;

export function SalesEvolutionChart({
  data,
}: {
  data: DashboardSeriesPoint[];
}) {
  const rows = data.map((point) => ({
    dia: shortDay(point.day),
    receita: point.revenueCents / 100,
    lucro: point.profitCents / 100,
    vendas: point.salesCount,
  }));

  return (
    <ChartCard
      title="Vendas por dia"
      description="Receita e lucro estimado no período selecionado"
    >
      <div className="h-72 w-full">
        <ResponsiveContainer width="100%" height="100%">
          <ComposedChart data={rows} margin={{ top: 8, right: 8, left: -12, bottom: 0 }}>
            <defs>
              <linearGradient id="anpdv-receita" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#047857" stopOpacity={0.28} />
                <stop offset="100%" stopColor="#047857" stopOpacity={0.02} />
              </linearGradient>
            </defs>
            <CartesianGrid {...GRID} />
            <XAxis dataKey="dia" tick={AXIS} tickLine={false} axisLine={false} interval="preserveStartEnd" />
            <YAxis tick={AXIS} tickLine={false} axisLine={false} tickFormatter={moneyTick} />
            <Tooltip
              {...tooltipStyle}
              formatter={(value, name) => [
                `R$ ${Number(value).toLocaleString("pt-BR", { minimumFractionDigits: 2 })}`,
                name === "receita" ? "Receita" : "Lucro estimado",
              ]}
            />
            <Area
              type="monotone"
              dataKey="receita"
              stroke="#047857"
              strokeWidth={2}
              fill="url(#anpdv-receita)"
            />
            <Line
              type="monotone"
              dataKey="lucro"
              stroke="#0ea5e9"
              strokeWidth={2}
              strokeDasharray="4 3"
              dot={false}
            />
          </ComposedChart>
        </ResponsiveContainer>
      </div>
    </ChartCard>
  );
}

export function PaymentMethodsChart({
  data,
}: {
  data: DashboardPaymentMethod[];
}) {
  const rows = data.map((row) => ({
    name: row.method,
    valor: row.amountCents / 100,
    fill: METHOD_COLORS[row.method] ?? "#94a3b8",
  }));

  return (
    <ChartCard title="Formas de pagamento" description="Participação no faturamento">
      {rows.length === 0 ? (
        <p className="py-12 text-center text-sm text-muted-foreground">
          Sem vendas no período.
        </p>
      ) : (
        <>
          <div className="h-52 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={rows}
                  dataKey="valor"
                  nameKey="name"
                  innerRadius={52}
                  outerRadius={82}
                  paddingAngle={2}
                  strokeWidth={0}
                >
                  {rows.map((row) => (
                    <Cell key={row.name} fill={row.fill} />
                  ))}
                </Pie>
                <Tooltip
                  {...tooltipStyle}
                  formatter={(value, name) => [
                    `R$ ${Number(value).toLocaleString("pt-BR", { minimumFractionDigits: 2 })}`,
                    String(name),
                  ]}
                />
              </PieChart>
            </ResponsiveContainer>
          </div>
          <ul className="mt-3 space-y-1.5">
            {rows.map((row) => (
              <li key={row.name} className="flex items-center gap-2 text-xs">
                <span
                  className="size-2.5 rounded-full"
                  style={{ background: row.fill }}
                  aria-hidden
                />
                <span className="text-muted-foreground">{row.name}</span>
                <span className="ml-auto font-semibold tabular-nums">
                  {formatBRL(row.valor * 100)}
                </span>
              </li>
            ))}
          </ul>
        </>
      )}
    </ChartCard>
  );
}

export function TopProductsChart({ data }: { data: DashboardTopProduct[] }) {
  const rows = data.slice(0, 8).map((row) => ({
    nome: row.productName.length > 22 ? `${row.productName.slice(0, 22)}…` : row.productName,
    receita: row.revenueCents / 100,
    quantidade: row.quantity,
  }));

  return (
    <ChartCard title="Produtos mais vendidos" description="Receita por produto no período">
      {rows.length === 0 ? (
        <p className="py-12 text-center text-sm text-muted-foreground">
          Sem vendas no período.
        </p>
      ) : (
        <div className="h-72 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={rows} layout="vertical" margin={{ top: 4, right: 12, left: 8, bottom: 4 }}>
              <CartesianGrid stroke="#e5e7eb" strokeDasharray="3 3" horizontal={false} />
              <XAxis type="number" tick={AXIS} tickLine={false} axisLine={false} tickFormatter={moneyTick} />
              <YAxis type="category" dataKey="nome" tick={AXIS} tickLine={false} axisLine={false} width={150} />
              <Tooltip
                {...tooltipStyle}
                formatter={(value, _name, item) => [
                  `R$ ${Number(value).toLocaleString("pt-BR", { minimumFractionDigits: 2 })}`,
                  `Receita · ${formatQuantity((item?.payload?.quantidade ?? 0) as number)} un.`,
                ]}
              />
              <Bar dataKey="receita" fill="#047857" radius={[0, 6, 6, 0]} barSize={16} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      )}
    </ChartCard>
  );
}

export function SellersChart({ data }: { data: DashboardSeller[] }) {
  const rows = data.map((row) => ({
    nome: row.name,
    receita: row.revenueCents / 100,
    vendas: row.salesCount,
  }));

  return (
    <ChartCard title="Vendas por funcionário" description="Receita por operador no período">
      {rows.length === 0 ? (
        <p className="py-12 text-center text-sm text-muted-foreground">
          Sem vendas no período.
        </p>
      ) : (
        <div className="h-64 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={rows} margin={{ top: 8, right: 8, left: -12, bottom: 0 }}>
              <CartesianGrid {...GRID} />
              <XAxis dataKey="nome" tick={AXIS} tickLine={false} axisLine={false} />
              <YAxis tick={AXIS} tickLine={false} axisLine={false} tickFormatter={moneyTick} />
              <Tooltip
                {...tooltipStyle}
                formatter={(value, _name, item) => [
                  `R$ ${Number(value).toLocaleString("pt-BR", { minimumFractionDigits: 2 })}`,
                  `${(item?.payload?.vendas ?? 0) as number} venda(s)`,
                ]}
              />
              <Bar dataKey="receita" fill="#0ea5e9" radius={[6, 6, 0, 0]} barSize={26} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      )}
    </ChartCard>
  );
}

export function CategoriesChart({ data }: { data: DashboardCategory[] }) {
  const rows = data.map((row, index) => ({
    nome: row.category,
    receita: row.revenueCents / 100,
    fill: SERIES_COLORS[index % SERIES_COLORS.length],
  }));

  return (
    <ChartCard title="Vendas por categoria" description="Receita por categoria de produto">
      {rows.length === 0 ? (
        <p className="py-12 text-center text-sm text-muted-foreground">
          Sem vendas no período.
        </p>
      ) : (
        <div className="h-64 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={rows} margin={{ top: 8, right: 8, left: -12, bottom: 0 }}>
              <CartesianGrid {...GRID} />
              <XAxis dataKey="nome" tick={AXIS} tickLine={false} axisLine={false} />
              <YAxis tick={AXIS} tickLine={false} axisLine={false} tickFormatter={moneyTick} />
              <Tooltip
                {...tooltipStyle}
                formatter={(value) => [
                  `R$ ${Number(value).toLocaleString("pt-BR", { minimumFractionDigits: 2 })}`,
                  "Receita",
                ]}
              />
              <Bar dataKey="receita" radius={[6, 6, 0, 0]} barSize={26}>
                {rows.map((row) => (
                  <Cell key={row.nome} fill={row.fill} />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
      )}
    </ChartCard>
  );
}

export function FinanceChart({ data }: { data: DashboardFinanceMonth[] }) {
  const rows = data.map((row) => ({
    mes: monthLabel(row.month),
    aReceber: row.receivableCents / 100,
    aPagar: row.payableCents / 100,
  }));

  return (
    <ChartCard
      title="Contas a pagar × a receber"
      description="Saldos com vencimento em cada mês"
    >
      <div className="h-64 w-full">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={rows} margin={{ top: 8, right: 8, left: -12, bottom: 0 }}>
            <CartesianGrid {...GRID} />
            <XAxis dataKey="mes" tick={AXIS} tickLine={false} axisLine={false} />
            <YAxis tick={AXIS} tickLine={false} axisLine={false} tickFormatter={moneyTick} />
            <Tooltip
              {...tooltipStyle}
              formatter={(value, name) => [
                `R$ ${Number(value).toLocaleString("pt-BR", { minimumFractionDigits: 2 })}`,
                name === "aReceber" ? "A receber" : "A pagar",
              ]}
            />
            <Bar dataKey="aReceber" fill="#047857" radius={[6, 6, 0, 0]} barSize={22} />
            <Bar dataKey="aPagar" fill="#f59e0b" radius={[6, 6, 0, 0]} barSize={22} />
          </BarChart>
        </ResponsiveContainer>
      </div>
    </ChartCard>
  );
}

export function ProjectionChart({ data }: { data: DashboardProjection }) {
  const rows = data.days.map((day) => ({
    dia: shortDay(day.day),
    projetado: day.expectedCents / 100,
  }));

  const media = useMemo(() => {
    if (rows.length === 0) return 0;
    const total = rows.reduce((acc, row) => acc + row.projetado, 0);
    return total / rows.length;
  }, [rows]);

  return (
    <ChartCard
      title="Projeção dos próximos 30 dias"
      description={`Média por dia da semana (últimos 56 dias) · média diária R$ ${media.toLocaleString("pt-BR", { minimumFractionDigits: 2 })}`}
      action={
        <span className="rounded-full bg-emerald-50 px-2.5 py-1 text-[11px] font-semibold text-emerald-700">
          {formatBRL(data.totalCents)}
        </span>
      }
    >
      <div className="h-64 w-full">
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart data={rows} margin={{ top: 8, right: 8, left: -12, bottom: 0 }}>
            <defs>
              <linearGradient id="anpdv-projecao" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#0ea5e9" stopOpacity={0.3} />
                <stop offset="100%" stopColor="#0ea5e9" stopOpacity={0.02} />
              </linearGradient>
            </defs>
            <CartesianGrid {...GRID} />
            <XAxis dataKey="dia" tick={AXIS} tickLine={false} axisLine={false} interval={4} />
            <YAxis tick={AXIS} tickLine={false} axisLine={false} tickFormatter={moneyTick} />
            <Tooltip
              {...tooltipStyle}
              formatter={(value) => [
                `R$ ${Number(value).toLocaleString("pt-BR", { minimumFractionDigits: 2 })}`,
                "Projeção",
              ]}
            />
            <Area
              type="monotone"
              dataKey="projetado"
              stroke="#0ea5e9"
              strokeWidth={2}
              fill="url(#anpdv-projecao)"
            />
          </AreaChart>
        </ResponsiveContainer>
      </div>
    </ChartCard>
  );
}
