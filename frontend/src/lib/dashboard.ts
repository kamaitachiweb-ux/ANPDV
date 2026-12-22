export type DashboardPeriod = "today" | "7d" | "30d" | "month" | "custom";

export const DASHBOARD_PERIODS: Array<{ value: DashboardPeriod; label: string }> = [
  { value: "today", label: "Hoje" },
  { value: "7d", label: "7 dias" },
  { value: "30d", label: "30 dias" },
  { value: "month", label: "Mês" },
  { value: "custom", label: "Personalizado" },
];

export interface DashboardKpis {
  revenueCents: number;
  profitCents: number;
  discountCents: number;
  salesCount: number;
  canceledCount: number;
  averageTicketCents: number;
  itemsSold: number;
  lowStockCount: number;
  outOfStockCount: number;
  receivablesOpenCents: number;
  receivablesOverdueCount: number;
  payablesOpenCents: number;
  payablesOverdueCount: number;
}

export interface DashboardSeriesPoint {
  day: string;
  revenueCents: number;
  profitCents: number;
  salesCount: number;
}

export interface DashboardPaymentMethod {
  method: string;
  amountCents: number;
  salesCount: number;
}

export interface DashboardSeller {
  userId: string;
  name: string;
  salesCount: number;
  revenueCents: number;
  profitCents: number;
}

export interface DashboardTopProduct {
  productId: string;
  productName: string;
  quantity: number;
  revenueCents: number;
  profitCents: number;
}

export interface DashboardCategory {
  category: string;
  quantity: number;
  revenueCents: number;
}

export interface DashboardStockItem {
  id: string;
  name: string;
  sku: string;
  stock: number;
  minStock: number;
  priceCents: number;
}

export interface DashboardFinanceMonth {
  month: string;
  receivableCents: number;
  payableCents: number;
}

export interface DashboardProjection {
  method: string;
  days: Array<{ day: string; weekday: number; expectedCents: number }>;
  totalCents: number;
}

export interface DashboardAlert {
  severity: "critical" | "warning" | "info";
  title: string;
  description: string;
  href: string;
}

export interface DashboardActivity {
  id: string;
  action: string;
  entity: string;
  createdAt: string;
  user: { name: string } | null;
}

export interface DashboardRecentSale {
  id: string;
  number: number;
  createdAt: string;
  totalCents: number;
  status: "CONCLUIDA" | "CANCELADA";
  user: { name: string };
  customer: { name: string } | null;
  payments: Array<{ method: string; amountCents: number }>;
  items: number;
}

export interface DashboardOverview {
  period: {
    key: DashboardPeriod;
    label: string;
    from: string;
    to: string;
    days: number;
  };
  kpis: DashboardKpis;
  series: DashboardSeriesPoint[];
  paymentMethods: DashboardPaymentMethod[];
  sellers: DashboardSeller[];
  topProducts: DashboardTopProduct[];
  categories: DashboardCategory[];
  stock: { lowStock: DashboardStockItem[] };
  finance: { months: DashboardFinanceMonth[] };
  projection: DashboardProjection;
  recentSales: DashboardRecentSale[];
  alerts: DashboardAlert[];
  activities: DashboardActivity[];
}
