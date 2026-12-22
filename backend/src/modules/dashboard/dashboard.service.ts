import type { Prisma } from "../../generated/prisma/client.js";
import {
  endOfDateSaoPaulo,
  endOfTodaySaoPaulo,
  startOfDateSaoPaulo,
  startOfTodaySaoPaulo,
} from "../../lib/dates.js";
import { badRequest } from "../../lib/errors.js";
import type { DashboardQuery } from "./dashboard.schemas.js";

export interface DashboardRange {
  key: DashboardQuery["period"];
  from: Date;
  to: Date;
  days: number;
  label: string;
}

/** Cliente de consulta: aceita a transaÃ§Ã£o interativa ou o cliente do Prisma. */
type QueryClient = Pick<Prisma.TransactionClient, "$queryRaw">;

function shiftDays(date: Date, days: number): Date {
  return new Date(date.getTime() + days * 24 * 60 * 60 * 1000);
}

function isoDay(date: Date): string {
  const shifted = new Date(date.getTime() - 3 * 60 * 60 * 1000);
  return shifted.toISOString().slice(0, 10);
}

/** Resolve o perÃ­odo pedido em datas de SÃ£o Paulo. */
export function resolveRange(query: DashboardQuery): DashboardRange {
  const today = startOfTodaySaoPaulo();
  const todayIso = isoDay(today);

  if (query.period === "custom") {
    if (!query.from || !query.to) {
      throw badRequest(
        "Informe as datas inicial e final para o perÃ­odo personalizado.",
        "PERIODO_INVALIDO",
      );
    }
    const from = startOfDateSaoPaulo(query.from);
    const to = endOfDateSaoPaulo(query.to);
    if (from > to) {
      throw badRequest("A data inicial nÃ£o pode ser depois da final.", "PERIODO_INVALIDO");
    }
    const days = Math.round((to.getTime() - from.getTime()) / (24 * 60 * 60 * 1000)) + 1;
    return { key: "custom", from, to, days, label: `${query.from} a ${query.to}` };
  }

  if (query.period === "today") {
    return {
      key: "today",
      from: today,
      to: endOfTodaySaoPaulo(),
      days: 1,
      label: "Hoje",
    };
  }

  if (query.period === "month") {
    const first = isoDay(new Date(today.getTime() - 1000));
    const from = startOfDateSaoPaulo(`${first.slice(0, 8)}01`);
    return {
      key: "month",
      from,
      to: endOfTodaySaoPaulo(),
      days: Math.round((endOfTodaySaoPaulo().getTime() - from.getTime()) / 86400000) + 1,
      label: "MÃªs atual",
    };
  }

  const days = query.period === "7d" ? 7 : 30;
  const from = startOfDateSaoPaulo(isoDay(shiftDays(today, -(days - 1))));
  return {
    key: query.period,
    from,
    to: endOfTodaySaoPaulo(),
    days,
    label: days === 7 ? "Ãšltimos 7 dias" : "Ãšltimos 30 dias",
  };
}

type Num = number;

/**
 * SÃ©rie diÃ¡ria de vendas (receita, lucro e quantidade), agrupada pelo dia local
 * de SÃ£o Paulo. O lucro usa o custo congelado no item da venda.
 */
export async function salesSeries(
  tx: QueryClient,
  input: { companyId: string; from: Date; to: Date },
) {
  const rows = await tx.$queryRaw<
    Array<{ day: string; revenueCents: Num; profitCents: Num; salesCount: number }>
  >`
    SELECT
      to_char(s."createdAt" - INTERVAL '3 hours', 'YYYY-MM-DD') AS "day",
      COALESCE(SUM(s."totalCents"), 0)::numeric AS "revenueCents",
      COALESCE(SUM(s."profitCents"), 0)::numeric AS "profitCents",
      COUNT(*)::int AS "salesCount"
    FROM "Sale" s
    WHERE s."companyId" = ${input.companyId}
      AND s.status = 'CONCLUIDA'
      AND s."createdAt" >= ${input.from}
      AND s."createdAt" <= ${input.to}
    GROUP BY 1
    ORDER BY 1
  `;

  return rows.map((row) => ({
    day: row.day,
    revenueCents: Number(row.revenueCents),
    profitCents: Number(row.profitCents),
    salesCount: row.salesCount,
  }));
}

/** Preenche os dias sem venda com zero, para o grÃ¡fico ficar contÃ­nuo. */
export function fillSeries(
  series: Array<{ day: string; revenueCents: number; profitCents: number; salesCount: number }>,
  range: { from: Date; to: Date },
) {
  const map = new Map(series.map((row) => [row.day, row]));
  const result: Array<{
    day: string;
    revenueCents: number;
    profitCents: number;
    salesCount: number;
  }> = [];
  const total = Math.floor((range.to.getTime() - range.from.getTime()) / 86400000) + 1;
  for (let index = 0; index < total; index += 1) {
    const day = isoDay(shiftDays(range.from, index));
    const found = map.get(day);
    result.push(
      found ?? { day, revenueCents: 0, profitCents: 0, salesCount: 0 },
    );
  }
  return result;
}

export async function paymentMethods(
  tx: QueryClient,
  input: { companyId: string; from: Date; to: Date },
) {
  const rows = await tx.$queryRaw<
    Array<{ method: string; amountCents: Num; salesCount: number }>
  >`
    SELECT
      p."method",
      COALESCE(SUM(p."amountCents"), 0)::numeric AS "amountCents",
      COUNT(DISTINCT p."saleId")::int AS "salesCount"
    FROM "SalePayment" p
    JOIN "Sale" s ON s.id = p."saleId"
    WHERE s."companyId" = ${input.companyId}
      AND s.status = 'CONCLUIDA'
      AND s."createdAt" >= ${input.from}
      AND s."createdAt" <= ${input.to}
    GROUP BY p."method"
    ORDER BY 2 DESC
  `;

  return rows.map((row) => ({
    method: row.method,
    amountCents: Number(row.amountCents),
    salesCount: row.salesCount,
  }));
}

export async function sellers(
  tx: QueryClient,
  input: { companyId: string; from: Date; to: Date },
) {
  const rows = await tx.$queryRaw<
    Array<{
      userId: string;
      name: string;
      salesCount: number;
      revenueCents: Num;
      profitCents: Num;
    }>
  >`
    SELECT
      s."userId",
      u."name",
      COUNT(*)::int AS "salesCount",
      COALESCE(SUM(s."totalCents"), 0)::numeric AS "revenueCents",
      COALESCE(SUM(s."profitCents"), 0)::numeric AS "profitCents"
    FROM "Sale" s
    JOIN "User" u ON u.id = s."userId"
    WHERE s."companyId" = ${input.companyId}
      AND s.status = 'CONCLUIDA'
      AND s."createdAt" >= ${input.from}
      AND s."createdAt" <= ${input.to}
    GROUP BY s."userId", u."name"
    ORDER BY 3 DESC
  `;

  return rows.map((row) => ({
    userId: row.userId,
    name: row.name,
    salesCount: row.salesCount,
    revenueCents: Number(row.revenueCents),
    profitCents: Number(row.profitCents),
  }));
}

export async function topProducts(
  tx: QueryClient,
  input: { companyId: string; from: Date; to: Date; limit: number },
) {
  const rows = await tx.$queryRaw<
    Array<{
      productId: string;
      productName: string;
      quantity: Num;
      revenueCents: Num;
      profitCents: Num;
    }>
  >`
    SELECT
      si."productId",
      si."productName",
      COALESCE(SUM(si.quantity), 0)::numeric AS "quantity",
      COALESCE(SUM(si."totalCents"), 0)::numeric AS "revenueCents",
      COALESCE(
        SUM(si."totalCents" - (si."unitCostCents" * si.quantity)), 0
      )::numeric AS "profitCents"
    FROM "SaleItem" si
    JOIN "Sale" s ON s.id = si."saleId"
    WHERE s."companyId" = ${input.companyId}
      AND s.status = 'CONCLUIDA'
      AND s."createdAt" >= ${input.from}
      AND s."createdAt" <= ${input.to}
    GROUP BY si."productId", si."productName"
    ORDER BY 3 DESC, 4 DESC
    LIMIT ${input.limit}
  `;

  return rows.map((row) => ({
    productId: row.productId,
    productName: row.productName,
    quantity: Number(row.quantity),
    revenueCents: Number(row.revenueCents),
    profitCents: Number(row.profitCents),
  }));
}

export async function categories(
  tx: QueryClient,
  input: { companyId: string; from: Date; to: Date; limit: number },
) {
  const rows = await tx.$queryRaw<
    Array<{ category: string; quantity: Num; revenueCents: Num }>
  >`
    SELECT
      COALESCE(NULLIF(p.category, ''), 'Sem categoria') AS "category",
      COALESCE(SUM(si.quantity), 0)::numeric AS "quantity",
      COALESCE(SUM(si."totalCents"), 0)::numeric AS "revenueCents"
    FROM "SaleItem" si
    JOIN "Sale" s ON s.id = si."saleId"
    JOIN "Product" p ON p.id = si."productId"
    WHERE s."companyId" = ${input.companyId}
      AND s.status = 'CONCLUIDA'
      AND s."createdAt" >= ${input.from}
      AND s."createdAt" <= ${input.to}
    GROUP BY 1
    ORDER BY 3 DESC
    LIMIT ${input.limit}
  `;

  return rows.map((row) => ({
    category: row.category,
    quantity: Number(row.quantity),
    revenueCents: Number(row.revenueCents),
  }));
}

/**
 * ProjeÃ§Ã£o dos prÃ³ximos 30 dias: mÃ©dia de receita por dia da semana
 * calculada sobre os Ãºltimos 56 dias de vendas concluÃ­das.
 */
export async function projection(
  tx: QueryClient,
  input: { companyId: string; to: Date; days: number },
) {
  const historyFrom = startOfDateSaoPaulo(
    isoDay(new Date(input.to.getTime() - 55 * 86400000)),
  );

  const rows = await tx.$queryRaw<
    Array<{ weekday: number; revenueCents: Num; salesCount: number }>
  >`
    SELECT
      EXTRACT(DOW FROM (s."createdAt" - INTERVAL '3 hours'))::int AS "weekday",
      COALESCE(SUM(s."totalCents"), 0)::numeric AS "revenueCents",
      COUNT(*)::int AS "salesCount"
    FROM "Sale" s
    WHERE s."companyId" = ${input.companyId}
      AND s.status = 'CONCLUIDA'
      AND s."createdAt" >= ${historyFrom}
      AND s."createdAt" <= ${input.to}
    GROUP BY 1
  `;

  const byWeekday = new Map(
    rows.map((row) => [row.weekday, {
      total: Number(row.revenueCents),
      count: row.salesCount,
    }]),
  );

  const days: Array<{ day: string; weekday: number; expectedCents: number }> = [];
  let totalCents = 0;
  for (let index = 1; index <= input.days; index += 1) {
    const date = shiftDays(input.to, index);
    const dayIso = isoDay(date);
    // Dia da semana em São Paulo: 1 = segunda ... 7 = domingo.
    const [year, month, dayOfMonth] = dayIso.split("-").map(Number);
    const weekday = ((new Date(Date.UTC(year, month - 1, dayOfMonth)).getUTCDay() + 6) % 7) + 1;
    const entry = byWeekday.get(weekday);
    const expected = entry && entry.count > 0 ? entry.total / entry.count : 0;
    totalCents += expected;
    days.push({ day: dayIso, weekday, expectedCents: Math.round(expected) });
  }

  return {
    method: "media-por-dia-da-semana-56dias",
    days,
    totalCents: Math.round(totalCents),
  };
}
