export function formatBRL(cents: number): string {
  return new Intl.NumberFormat("pt-BR", {
    style: "currency",
    currency: "BRL",
  }).format((cents ?? 0) / 100);
}

export function formatNumber(value: number): string {
  return new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 3 }).format(value);
}

export function formatQuantity(value: number): string {
  if (!Number.isFinite(value)) return "0";
  return new Intl.NumberFormat("pt-BR", {
    minimumFractionDigits: Number.isInteger(value) ? 0 : 1,
    maximumFractionDigits: 3,
  }).format(value);
}

export function formatDateTime(value: string | Date | null | undefined): string {
  if (!value) return "â€”";
  return new Intl.DateTimeFormat("pt-BR", {
    dateStyle: "short",
    timeStyle: "short",
  }).format(new Date(value));
}

export function formatDate(value: string | Date | null | undefined): string {
  if (!value) return "â€”";
  return new Intl.DateTimeFormat("pt-BR", { dateStyle: "short" }).format(new Date(value));
}

export function formatTime(value: string | Date | null | undefined): string {
  if (!value) return "â€”";
  return new Intl.DateTimeFormat("pt-BR", {
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(value));
}

/** Converte texto digitado em reais para centavos. Aceita "1.234,56", "10,5", "10.50", "10". */
export function parseMoneyToCents(input: string): number {
  const cleaned = input
    .replace(/[^\d.,-]/g, "")
    .replace(/\s/g, "")
    .trim();
  if (!cleaned) return 0;

  let normalized = cleaned;
  if (cleaned.includes(",")) {
    normalized = cleaned.replace(/\./g, "").replace(",", ".");
  } else if (cleaned.includes(".")) {
    const parts = cleaned.split(".");
    const last = parts[parts.length - 1] ?? "";
    if (parts.length > 2 || last.length === 3) {
      normalized = cleaned.replace(/\./g, "");
    }
  }

  const value = Number(normalized);
  if (!Number.isFinite(value)) return 0;
  return Math.round(value * 100);
}

export function formatCentsInput(cents: number): string {
  return (cents / 100).toFixed(2).replace(".", ",");
}

export function parsePercentToInt(input: string): number {
  const cleaned = input.replace(/[^\d,.-]/g, "").replace(",", ".");
  const value = Number(cleaned);
  if (!Number.isFinite(value)) return 0;
  return Math.max(0, Math.min(100, Math.round(value)));
}

export function getInitials(name: string): string {
  return name
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? "")
    .join("");
}

export function roleLabel(role: string): string {
  if (role === "ADMIN") return "Administrador";
  if (role === "GERENTE") return "Gerente";
  if (role === "ESTOQUE") return "Estoquista";
  return "Vendedor";
}

export function purchaseStatusLabel(status: string): string {
  if (status === "RASCUNHO") return "Rascunho";
  if (status === "CONFIRMADA") return "Confirmada";
  if (status === "CANCELADA") return "Cancelada";
  return status;
}

export function paymentStatusLabel(status: string): string {
  if (status === "PENDENTE") return "Pendente";
  if (status === "PAGO") return "Pago";
  if (status === "CANCELADO") return "Cancelado";
  return status;
}

export function stockMovementLabel(type: string): string {
  const labels: Record<string, string> = {
    ENTRADA: "Entrada por compra",
    ENTRADA_AVULSA: "Entrada avulsa",
    SAIDA: "SaÃ­da",
    BAIXA: "Baixa manual",
    AJUSTE: "Ajuste de inventÃ¡rio",
    VENDA: "Venda",
    ESTORNO_VENDA: "Estorno de venda",
    ESTORNO_COMPRA: "Estorno de compra",
  };
  return labels[type] ?? type;
}

export function movementDirection(
  type: string,
  quantity: number,
): "in" | "out" {
  if (type === "ENTRADA" || type === "ENTRADA_AVULSA" || type === "ESTORNO_VENDA") {
    return "in";
  }
  if (type === "AJUSTE") return quantity >= 0 ? "in" : "out";
  return "out";
}

export function formatDocument(document: string | null | undefined): string {
  if (!document) return "â€”";
  const digits = document.replace(/\D/g, "");
  if (digits.length === 11) {
    return digits.replace(/(\d{3})(\d{3})(\d{3})(\d{2})/, "$1.$2.$3-$4");
  }
  if (digits.length === 14) {
    return digits.replace(/(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})/, "$1.$2.$3/$4-$5");
  }
  return document;
}

export function toDateInput(value: string | Date | null | undefined): string {
  if (!value) return "";
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  const offset = date.getTimezoneOffset() * 60_000;
  return new Date(date.getTime() - offset).toISOString().slice(0, 10);
}

export function dateInputToISO(value: string): string | undefined {
  if (!value) return undefined;
  const date = new Date(`${value}T12:00:00`);
  if (Number.isNaN(date.getTime())) return undefined;
  return date.toISOString();
}

export function paymentLabel(method: string): string {
  const labels: Record<string, string> = {
    DINHEIRO: "Dinheiro",
    PIX: "PIX",
    DEBITO: "DÃ©bito",
    CREDITO: "CrÃ©dito",
    OUTRO: "Outro",
    VENDA_A_PRAZO: "Venda a prazo",
  };
  return labels[method] ?? method;
}

export function receivableStatusLabel(status: string): string {
  if (status === "PAGA") return "Paga";
  if (status === "PARCIAL") return "Parcial";
  if (status === "ATRASADA") return "Atrasada";
  if (status === "CANCELADA") return "Cancelada";
  return "Em aberto";
}

export function saleStatusLabel(status: string): string {
  return status === "CANCELADA" ? "Cancelada" : "ConcluÃ­da";
}

export function cashStatusLabel(status: string): string {
  return status === "ABERTO" ? "Aberto" : "Fechado";
}

export function todayISO(): string {
  const now = new Date();
  const offset = now.getTimezoneOffset() * 60_000;
  return new Date(now.getTime() - offset).toISOString().slice(0, 10);
}

export function firstDayOfMonthISO(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-01`;
}

export function classNames(...values: Array<string | false | null | undefined>): string {
  return values.filter(Boolean).join(" ");
}
