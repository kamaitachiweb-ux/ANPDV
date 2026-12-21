export type Role = "ADMIN" | "GERENTE" | "VENDEDOR" | "ESTOQUE";

export type PaymentMethod =
  | "DINHEIRO"
  | "PIX"
  | "DEBITO"
  | "CREDITO"
  | "OUTRO"
  | "VENDA_A_PRAZO";

export interface Company {
  id: string;
  name: string;
  slug: string;
  subscriptionStatus: "TRIAL" | "ACTIVE" | "PAST_DUE" | "CANCELED";
  subscriptionActive: boolean;
  trialEndsAt: string | null;
  allowNegativeStock: boolean;
  sellerMaxDiscountPercent: number;
  managerMaxDiscountPercent: number;
  adminMaxDiscountPercent: number;
}

export interface User {
  id: string;
  name: string;
  email: string;
  role: Role;
  companyId: string;
  active?: boolean;
  createdAt?: string;
}

export interface Product {
  id: string;
  companyId: string;
  name: string;
  sku: string;
  barcode: string | null;
  category: string | null;
  description: string | null;
  unit: string;
  priceCents: number;
  costCents: number;
  lastCostCents: number;
  stock: number;
  minStock: number;
  active: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface StockOverview {
  productCount: number;
  totalQuantity: number;
  costValueCents: number;
  retailValueCents: number;
  potentialMarginCents: number;
  marginPercent: number;
  lowStockCount: number;
  outOfStockCount: number;
  movementsToday: {
    total: number;
    entries: number;
    exits: number;
  };
  lowStock: Array<{
    id: string;
    name: string;
    sku: string;
    stock: number;
    minStock: number;
    costCents: number;
    priceCents: number;
  }>;
}

export interface CashMovement {
  id: string;
  type: "SANGRIA" | "REFORCO" | "VENDA" | "ESTORNO_VENDA" | "RECEBIMENTO_FIADO";
  amountCents: number;
  paymentMethod: PaymentMethod | null;
  reason: string | null;
  saleId: string | null;
  receivableId: string | null;
  createdAt: string;
  user: { id: string; name: string };
}

export interface CashSession {
  id: string;
  companyId: string;
  userId: string;
  status: "ABERTO" | "FECHADO";
  openingAmountCents: number;
  openedAt: string;
  closedAt: string | null;
  expectedCashCents: number | null;
  countedCashCents: number | null;
  differenceCents: number | null;
  closingNotes: string | null;
  computedExpectedCashCents: number;
}

export interface CashTotals {
  salesCount: number;
  canceledSalesCount: number;
  salesTotalCents: number;
  discountCents: number;
  profitCents: number;
  averageTicketCents: number;
  openingAmountCents: number;
  sangriasCents: number;
  reforcosCents: number;
  estornosCents: number;
  expectedCashCents: number;
  countedCashCents: number | null;
  differenceCents: number | null;
}

export interface CashSummary {
  session: CashSession;
  payments: Record<PaymentMethod, number>;
  totals: CashTotals;
  movements: CashMovement[];
}

export interface CashSessionListItem {
  id: string;
  userId: string;
  user: { id: string; name: string; role: Role };
  status: "ABERTO" | "FECHADO";
  openingAmountCents: number;
  openedAt: string;
  closedAt: string | null;
  expectedCashCents: number;
  countedCashCents: number | null;
  differenceCents: number | null;
  salesCount: number;
  salesTotalCents: number;
}

export interface SaleItem {
  id: string;
  productId: string;
  productName: string;
  quantity: number;
  unitPriceCents: number;
  unitCostCents: number;
  discountCents: number;
  totalCents: number;
}

export interface SalePayment {
  id: string;
  method: PaymentMethod;
  amountCents: number;
  receivedCents: number | null;
  changeCents: number;
  installments: number | null;
  identification: string | null;
}

export interface Sale {
  id: string;
  companyId: string;
  number: number;
  cashSessionId: string;
  userId: string;
  customerId: string | null;
  status: "CONCLUIDA" | "CANCELADA";
  subtotalCents: number;
  discountCents: number;
  totalCents: number;
  costTotalCents: number;
  profitCents: number;
  changeCents: number;
  clientRequestId: string | null;
  canceledAt: string | null;
  canceledByUserId: string | null;
  cancelReason: string | null;
  createdAt: string;
  items: SaleItem[];
  payments: SalePayment[];
  user?: { id: string; name: string; email?: string };
  customer?: Customer | null;
  receivable?: AccountReceivable | null;
  canceledBy?: { id: string; name: string } | null;
  company?: { id: string; name: string; document: string | null; phone: string | null };
  cashSession?: {
    id: string;
    openedAt: string;
    closedAt: string | null;
    status: string;
    openingAmountCents: number;
  };
  _count?: { items: number };
}

export interface SaleListItem {
  id: string;
  number: number;
  status: "CONCLUIDA" | "CANCELADA";
  totalCents: number;
  subtotalCents: number;
  discountCents: number;
  createdAt: string;
  changeCents: number;
  user: { id: string; name: string };
  customer?: { id: string; name: string } | null;
  payments: SalePayment[];
  receivable?: { id: string; dueDate: string; status: string } | null;
  _count: { items: number };
  cancelReason?: string | null;
}

export interface Customer {
  id: string;
  companyId: string;
  name: string;
  document: string | null;
  phone: string | null;
  email: string | null;
  creditLimitCents: number | null;
  active: boolean;
  openBalanceCents?: number;
  availableCreditCents?: number | null;
  createdAt?: string;
  updatedAt?: string;
}

export interface CustomerSaleSummary {
  id: string;
  number: number;
  status: "CONCLUIDA" | "CANCELADA";
  totalCents: number;
  createdAt: string;
  payments: Array<{ method: PaymentMethod; amountCents: number }>;
}

export interface CustomerReceivableSummary {
  id: string;
  amountCents: number;
  paidCents?: number;
  dueDate: string;
  status: ReceivableStatus;
  paidAt: string | null;
  canceledAt?: string | null;
  paymentMethod: PaymentMethod | null;
  installments: number;
  sale?: { id: string; number: number; totalCents: number; createdAt: string };
  payments?: ReceivablePayment[];
}

export interface CustomerDetail
  extends Omit<Customer, "openBalanceCents" | "availableCreditCents"> {
  openBalanceCents: number;
  availableCreditCents: number | null;
  sales: CustomerSaleSummary[];
  receivables: CustomerReceivableSummary[];
  stats: {
    salesCount: number;
    totalPurchasedCents: number;
    lastPurchaseAt: string | null;
    openBalanceCents: number;
  };
}

export interface CustomerStats {
  totalActive: number;
  withCreditLimit: number;
  openBalanceCents: number;
  overdueCount: number;
}

export type ReceivableStatus =
  | "EM_ABERTO"
  | "PARCIAL"
  | "PAGA"
  | "ATRASADA"
  | "CANCELADA";

export interface ReceivablePayment {
  id: string;
  receiptNumber: number;
  amountCents: number;
  method: PaymentMethod;
  note: string | null;
  createdAt: string;
  user?: { id: string; name: string } | null;
}

export interface CustomerDebtSummary {
  customer: {
    id: string;
    name: string;
    document: string | null;
    phone: string | null;
    creditLimitCents: number | null;
  };
  openCount: number;
  debtCents: number;
  overdueCount: number;
  oldestDueDate: string | null;
  oldestOverdueDueDate: string | null;
  creditLimitCents: number | null;
  availableCreditCents: number | null;
}

export interface AccountReceivable {
  id: string;
  companyId: string;
  customerId: string;
  saleId: string;
  amountCents: number;
  paidCents: number;
  remainingCents?: number;
  dueDate: string;
  status: ReceivableStatus;
  installments: number;
  paidAt: string | null;
  canceledAt?: string | null;
  paidByUserId: string | null;
  paymentMethod: PaymentMethod | null;
  createdAt: string;
  customer: Customer;
  sale: { id: string; number: number; totalCents: number; createdAt: string };
  paidBy?: { id: string; name: string } | null;
  payments?: ReceivablePayment[];
}

export interface DashboardSummary {
  today: {
    salesCount: number;
    canceledCount: number;
    revenueCents: number;
    profitCents: number;
    discountCents: number;
    averageTicketCents: number;
  };
  lowStockCount: number;
  lowStock: Array<{
    id: string;
    name: string;
    sku: string;
    stock: number;
    minStock: number;
  }>;
  topProducts: Array<{
    productId: string;
    productName: string;
    quantity: number;
    totalCents: number;
  }>;
  recentSales: Array<{
    id: string;
    number: number;
    totalCents: number;
    status: string;
    createdAt: string;
    user: { name: string };
  }>;
  cash: {
    open: boolean;
    id: string | null;
    openedAt: string | null;
    openingAmountCents: number;
    expectedCashCents: number;
  };
}

export interface Supplier {
  id: string;
  companyId: string;
  name: string;
  document: string | null;
  phone: string | null;
  email: string | null;
  notes: string | null;
  active: boolean;
  createdAt: string;
  updatedAt: string;
  _count?: { purchases: number };
}

export type StockMovementType =
  | "ENTRADA"
  | "ENTRADA_AVULSA"
  | "SAIDA"
  | "BAIXA"
  | "AJUSTE"
  | "VENDA"
  | "ESTORNO_VENDA"
  | "ESTORNO_COMPRA";

export interface StockMovement {
  id: string;
  companyId: string;
  productId: string;
  userId: string;
  type: StockMovementType;
  quantity: number;
  previousStock: number;
  newStock: number;
  unitCostCents: number;
  totalCostCents: number;
  reason: string | null;
  saleId: string | null;
  purchaseId: string | null;
  createdAt: string;
  product: {
    id: string;
    name: string;
    sku: string;
    barcode: string | null;
    unit: string;
  };
  user: { id: string; name: string; role: Role };
  purchase?: {
    id: string;
    number: string;
    serie: string;
    supplier: { id: string; name: string };
  } | null;
  sale?: { id: string; number: number } | null;
}

export type PurchaseStatus = "RASCUNHO" | "CONFIRMADA" | "CANCELADA";
export type PurchasePaymentStatus = "PENDENTE" | "PAGO" | "CANCELADO";

export interface PurchaseItem {
  id: string;
  purchaseId: string;
  productId: string;
  productName: string;
  quantity: number;
  unitCostCents: number;
  totalCents: number;
  product?: {
    id: string;
    sku: string;
    barcode: string | null;
    unit: string;
    stock: number;
  };
}

export interface Purchase {
  id: string;
  companyId: string;
  supplierId: string;
  number: string;
  serie: string;
  issueDate: string;
  entryDate: string;
  dueDate: string | null;
  freightCents: number;
  discountCents: number;
  totalCents: number;
  notes: string | null;
  status: PurchaseStatus;
  paymentStatus: PurchasePaymentStatus;
  paidAt: string | null;
  userId: string;
  confirmedAt: string | null;
  canceledAt: string | null;
  canceledByUserId: string | null;
  cancelReason: string | null;
  createdAt: string;
  supplier: Supplier;
  user: { id: string; name: string; email?: string };
  canceledBy?: { id: string; name: string } | null;
  items: PurchaseItem[];
  _count?: { items: number };
}

export interface PurchaseListItem {
  id: string;
  number: string;
  serie: string;
  issueDate: string;
  entryDate: string;
  dueDate: string | null;
  totalCents: number;
  freightCents: number;
  discountCents: number;
  status: PurchaseStatus;
  paymentStatus: PurchasePaymentStatus;
  supplier: { id: string; name: string; document: string | null };
  user: { id: string; name: string };
  _count: { items: number };
}

export interface UserOption {
  id: string;
  name: string;
  role: Role;
}

export interface PaginationMeta {
  total: number;
  page: number;
  pageSize: number;
}

export interface ListResponse<T> {
  data: T[];
  meta: PaginationMeta;
}

export interface AuthResponse {
  accessToken: string;
  user: User;
  company: Company;
}
