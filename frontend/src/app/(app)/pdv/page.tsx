"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import useSWR from "swr";
import {
  AlertCircle,
  ArrowLeft,
  BadgePercent,
  Banknote,
  CalendarClock,
  Check,
  Clock,
  CreditCard,
  Loader2,
  LogOut,
  Minus,
  Package,
  Plus,
  QrCode,
  ReceiptText,
  ScanBarcode,
  Search,
  ShoppingCart,
  Trash2,
  Volume2,
  VolumeX,
  Wallet,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { AnpdvMark } from "@/components/brand/anpdv-logo";
import { OpenCashDialog } from "@/components/cash-dialogs";
import { CancelSaleDialog } from "@/components/pdv/cancel-sale-dialog";
import { PaymentDialog, type PayMethod, type PaymentExtra, type PaymentInput } from "@/components/pdv/payment-dialog";
import { ProductSearchModal } from "@/components/pdv/product-search-modal";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { CurrencyInput } from "@/components/ui/currency-input";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { api, ApiError } from "@/lib/api";
import { useAuth } from "@/lib/auth-context";
import { formatBRL, formatQuantity, formatTime, roleLabel } from "@/lib/format";
import {
  calcCartTotals,
  clearPendingSale,
  discountCentsFor,
  discountLimitForRole,
  discountPercentOf,
  lineTotalCents,
  loadPendingSale,
  parseQuantityInput,
  pendingSaleKey,
  roundQuantity,
  savePendingSale,
  type CartItem,
  type Discount,
  type DiscountType,
} from "@/lib/pos";
import type { CashSummary, Product, Sale } from "@/lib/types";
import {
  refreshCash,
  refreshDashboard,
  refreshProducts,
  refreshSales,
} from "@/lib/swr-helpers";
import { cn } from "@/lib/utils";

const paymentMethods: Array<{
  value: PayMethod;
  label: string;
  icon: typeof Banknote;
}> = [
  { value: "DINHEIRO", label: "Dinheiro", icon: Banknote },
  { value: "PIX", label: "PIX", icon: QrCode },
  { value: "DEBITO", label: "Débito", icon: CreditCard },
  { value: "CREDITO", label: "Crédito", icon: CreditCard },
  { value: "VENDA_A_PRAZO", label: "A Prazo", icon: CalendarClock },
];

function playBeep(enabled: boolean) {
  if (!enabled || typeof window === "undefined") return;
  try {
    const AudioContextClass =
      window.AudioContext ??
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioContextClass) return;
    const context = new AudioContextClass();
    const oscillator = context.createOscillator();
    const gain = context.createGain();
    oscillator.frequency.value = 880;
    gain.gain.value = 0.035;
    oscillator.connect(gain);
    gain.connect(context.destination);
    oscillator.start();
    oscillator.stop(context.currentTime + 0.07);
    window.setTimeout(() => void context.close(), 180);
  } catch {
    // Som é opcional; se o navegador bloquear, a venda continua.
  }
}

export default function PdvPage() {
  const { user, company, logout } = useAuth();
  const quickRef = useRef<HTMLInputElement>(null);
  const focusQuick = useCallback(() => {
    requestAnimationFrame(() => quickRef.current?.focus());
  }, []);

  const storageKey = pendingSaleKey(company?.id ?? "", user?.id ?? "");
  const canCancel = user?.role === "ADMIN" || user?.role === "GERENTE";

  const [quickCode, setQuickCode] = useState("");
  const [codeBusy, setCodeBusy] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [cart, setCart] = useState<CartItem[]>(() => {
    const pending = loadPendingSale(pendingSaleKey(company?.id ?? "", user?.id ?? ""));
    return pending?.cart ?? [];
  });
  const [selectedItemId, setSelectedItemId] = useState<string | null>(null);
  const [lastAddedId, setLastAddedId] = useState<string | null>(null);
  const [saleDiscount, setSaleDiscount] = useState<Discount>(() => {
    const pending = loadPendingSale(pendingSaleKey(company?.id ?? "", user?.id ?? ""));
    return pending?.discount ?? { type: "VALOR", value: 0 };
  });
  const [clientRequestId, setClientRequestId] = useState<string | null>(null);

  const [searchOpen, setSearchOpen] = useState(false);
  const [searchInitialQuery, setSearchInitialQuery] = useState("");
  const [pendingQuantity, setPendingQuantity] = useState(1);
  const [paymentOpen, setPaymentOpen] = useState(false);
  const [paymentSeed, setPaymentSeed] = useState(0);
  const [selectedMethod, setSelectedMethod] = useState<PayMethod>("DINHEIRO");
  const [openCashOpen, setOpenCashOpen] = useState(false);
  const [lastSale, setLastSale] = useState<Sale | null>(null);
  const [cancelState, setCancelState] = useState<
    { mode: "discard" | "cancel"; saleId?: string; saleNumber?: number } | null
  >(null);
  const [removeItem, setRemoveItem] = useState<CartItem | null>(null);
  const [discountItemId, setDiscountItemId] = useState<string | null>(null);
  const [discountType, setDiscountType] = useState<DiscountType>("VALOR");
  const [discountValue, setDiscountValue] = useState(0);
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [now, setNow] = useState(() => new Date());

  const {
    data: cash,
    isLoading: cashLoading,
    isValidating: cashValidating,
    mutate: mutateCash,
  } = useSWR<CashSummary | null>(
    "/cash-sessions/current",
    (path: string) => api.get<CashSummary | null>(path),
    { refreshInterval: 60_000, revalidateOnFocus: true },
  );
  const cashPending = cashLoading || (cash === null && cashValidating);
  const cashOpen = cash?.session?.status === "ABERTO";

  useEffect(() => {
    focusQuick();
    const timer = window.setInterval(() => setNow(new Date()), 30_000);
    return () => window.clearInterval(timer);
  }, [focusQuick]);

  // Guarda a venda em andamento para o operador não perder o carrinho ao navegar.
  useEffect(() => {
    if (!storageKey) return;
    if (cart.length === 0 && saleDiscount.value === 0) {
      clearPendingSale(storageKey);
      return;
    }
    savePendingSale(storageKey, {
      cart,
      discount: saleDiscount,
      savedAt: new Date().toISOString(),
    });
  }, [cart, saleDiscount, storageKey]);

  const totals = useMemo(() => calcCartTotals(cart, saleDiscount), [cart, saleDiscount]);
  const limit = user && company ? discountLimitForRole(company, user.role) : 0;
  const effectivePercent = discountPercentOf(totals.discountCents, totals.subtotalCents);
  const overLimit = totals.discountCents > 0 && effectivePercent > limit + 0.0001;

  const addProduct = useCallback(
    (product: Product, quantity: number) => {
      const normalizedQuantity = roundQuantity(quantity);
      if (!Number.isFinite(normalizedQuantity) || normalizedQuantity <= 0) {
        setErrorMessage("Quantidade inválida. Use até 3 casas decimais.");
        return false;
      }

      const existing = cart.find((item) => item.productId === product.id);
      const nextQuantity = roundQuantity((existing?.quantity ?? 0) + normalizedQuantity);
      if (!company?.allowNegativeStock && nextQuantity > product.stock) {
        setErrorMessage(
          `Estoque insuficiente para ${product.name}. Disponível: ${formatQuantity(product.stock)}.`,
        );
        return false;
      }

      setCart((current) => {
        const found = current.find((item) => item.productId === product.id);
        if (found) {
          return current.map((item) =>
            item.productId === product.id
              ? {
                  ...item,
                  quantity: roundQuantity(item.quantity + normalizedQuantity),
                  stock: product.stock,
                }
              : item,
          );
        }
        return [
          ...current,
          {
            productId: product.id,
            name: product.name,
            sku: product.sku,
            barcode: product.barcode,
            unitPriceCents: product.priceCents,
            costCents: product.costCents,
            stock: product.stock,
            quantity: normalizedQuantity,
            discount: { type: "VALOR", value: 0 },
          },
        ];
      });
      setLastAddedId(product.id);
      setSelectedItemId(product.id);
      setClientRequestId(null);
      setErrorMessage(null);
      playBeep(soundEnabled);
      focusQuick();

      if (product.stock - nextQuantity <= product.minStock) {
        toast.warning(
          `Estoque baixo: ${product.name} ficou com ${formatQuantity(product.stock - nextQuantity)} (mínimo ${formatQuantity(product.minStock)}).`,
        );
      }
      return true;
    },
    [cart, company?.allowNegativeStock, focusQuick, soundEnabled],
  );

  const submitQuickCode = useCallback(async () => {
    const raw = quickCode.trim();
    if (!raw) return;

    let quantity = 1;
    let code = raw;
    const separator = raw.indexOf("*");
    if (separator >= 0) {
      const parsed = parseQuantityInput(raw.slice(0, separator));
      if (parsed === null) {
        setErrorMessage(
          "Quantidade inválida. Exemplos válidos: 5*7891234567890 ou 1,5*0045.",
        );
        return;
      }
      quantity = parsed;
      code = raw.slice(separator + 1).trim();
    }
    if (!code) {
      setErrorMessage("Informe o código do produto depois do *.");
      return;
    }

    setCodeBusy(true);
    try {
      const product = await api.get<Product>(
        `/products/lookup?code=${encodeURIComponent(code)}`,
      );
      const added = addProduct(product, quantity);
      if (added) {
        setQuickCode("");
        setErrorMessage(null);
      }
    } catch (error) {
      setErrorMessage(
        error instanceof ApiError
          ? error.message
          : `Produto não encontrado para o código ${code}.`,
      );
    } finally {
      setCodeBusy(false);
      focusQuick();
    }
  }, [addProduct, focusQuick, quickCode]);

  const openProductSearch = useCallback(() => {
    let quantity = 1;
    let code = quickCode.trim();
    const separator = code.indexOf("*");
    if (separator >= 0) {
      const parsed = parseQuantityInput(code.slice(0, separator));
      if (parsed === null) {
        setErrorMessage("Quantidade inválida antes do *. Use, por exemplo, 1,5*0045.");
        return;
      }
      quantity = parsed;
      code = code.slice(separator + 1).trim();
    }
    setPendingQuantity(quantity);
    setSearchInitialQuery(code);
    setSearchOpen(true);
  }, [quickCode]);

  const openPayment = useCallback(() => {
    if (cart.length === 0) {
      setErrorMessage("Adicione ao menos um produto antes de finalizar.");
      return;
    }
    if (!cashOpen) {
      toast.error("Abra o seu caixa antes de finalizar a venda.");
      setOpenCashOpen(true);
      return;
    }
    if (overLimit) {
      setErrorMessage(
        `Desconto acima do limite do seu perfil (${limit}%). Ajuste para finalizar.`,
      );
      return;
    }
    if (totals.totalCents <= 0) {
      setErrorMessage("O total da venda deve ser maior que zero.");
      return;
    }
    setErrorMessage(null);
    setPaymentSeed((value) => value + 1);
    setPaymentOpen(true);
  }, [cart.length, cashOpen, limit, overLimit, totals.totalCents]);

  const changeQuantity = useCallback(
    (productId: string, nextQuantity: number) => {
      const normalized = roundQuantity(nextQuantity);
      if (!Number.isFinite(normalized) || normalized <= 0) {
        const item = cart.find((entry) => entry.productId === productId);
        if (item) setRemoveItem(item);
        return;
      }
      const item = cart.find((entry) => entry.productId === productId);
      if (!item) return;
      if (!company?.allowNegativeStock && normalized > item.stock) {
        setErrorMessage(
          `Estoque insuficiente. Disponível: ${formatQuantity(item.stock)}.`,
        );
        return;
      }
      setCart((current) =>
        current.map((entry) =>
          entry.productId === productId ? { ...entry, quantity: normalized } : entry,
        ),
      );
      setSelectedItemId(productId);
      setClientRequestId(null);
      setErrorMessage(null);
    },
    [cart, company?.allowNegativeStock],
  );

  const requestRemoveItem = useCallback((item: CartItem | null) => {
    if (!item) {
      setErrorMessage("Selecione um item do carrinho.");
      return;
    }
    setRemoveItem(item);
  }, []);

  function confirmRemoveItem() {
    if (!removeItem) return;
    const remaining = cart.filter((item) => item.productId !== removeItem.productId);
    setCart(remaining);
    if (selectedItemId === removeItem.productId) {
      setSelectedItemId(remaining[remaining.length - 1]?.productId ?? null);
    }
    if (lastAddedId === removeItem.productId) {
      setLastAddedId(remaining[remaining.length - 1]?.productId ?? null);
    }
    setRemoveItem(null);
    setClientRequestId(null);
    focusQuick();
  }

  function applyItemDiscount() {
    if (!discountItemId) return;
    setCart((current) =>
      current.map((item) =>
        item.productId === discountItemId
          ? { ...item, discount: { type: discountType, value: discountValue } }
          : item,
      ),
    );
    setClientRequestId(null);
    setDiscountItemId(null);
  }

  const submitSale = useCallback(
    async (payments: PaymentInput[], extra: PaymentExtra) => {
      const requestId = clientRequestId ?? crypto.randomUUID();
      if (!clientRequestId) setClientRequestId(requestId);

      const sale = await api.post<Sale>("/sales", {
        items: cart.map((item) => ({
          productId: item.productId,
          quantity: item.quantity,
          ...(item.discount.value > 0 ? { discount: item.discount } : {}),
        })),
        ...(saleDiscount.value > 0 ? { discount: saleDiscount } : {}),
        payments,
        clientRequestId: requestId,
        ...(extra.customerId ? { customerId: extra.customerId } : {}),
        ...(extra.receivableDueDate
          ? { receivableDueDate: extra.receivableDueDate }
          : {}),
      });

      await Promise.all([
        mutateCash(),
        refreshSales(),
        refreshCash(),
        refreshDashboard(),
        refreshProducts(),
      ]);

      setCart([]);
      setSaleDiscount({ type: "VALOR", value: 0 });
      setSelectedItemId(null);
      setLastAddedId(null);
      setClientRequestId(null);
      setQuickCode("");
      setErrorMessage(null);
      clearPendingSale(storageKey);
      setLastSale(sale);
      focusQuick();

      const change =
        sale.changeCents > 0 ? ` · troco ${formatBRL(sale.changeCents)}` : "";
      toast.success(
        `Venda #${String(sale.number).padStart(6, "0")} finalizada · ${formatBRL(sale.totalCents)}${change}`,
        {
          description: "Estoque e caixa atualizados. Pronto para a próxima venda.",
          duration: 6000,
          action: {
            label: "Imprimir",
            onClick: () => window.open(`/cupom/${sale.id}`, "_blank"),
          },
        },
      );
      return sale;
    },
    [cart, clientRequestId, focusQuick, mutateCash, saleDiscount, storageKey],
  );

  const requestCancel = useCallback(() => {
    if (cart.length > 0) {
      setCancelState({ mode: "discard" });
      return;
    }
    if (!lastSale) {
      setErrorMessage("Não há venda em andamento para excluir.");
      return;
    }
    if (!canCancel) {
      toast.error("Apenas administradores e gerentes podem cancelar uma venda já finalizada.");
      return;
    }
    setCancelState({
      mode: "cancel",
      saleId: lastSale.id,
      saleNumber: lastSale.number,
    });
  }, [canCancel, cart.length, lastSale]);

  const confirmCancel = useCallback(
    async (reason: string) => {
      if (!cancelState) return;
      if (cancelState.mode === "discard") {
        await api.post("/sales/discard", {
          reason,
          itemCount: totals.itemCount,
          totalCents: totals.totalCents,
        });
        setCart([]);
        setSaleDiscount({ type: "VALOR", value: 0 });
        setSelectedItemId(null);
        setLastAddedId(null);
        setClientRequestId(null);
        setQuickCode("");
        setErrorMessage(null);
        clearPendingSale(storageKey);
        toast.success("Venda em andamento excluída.");
        focusQuick();
        return;
      }

      if (!cancelState.saleId) return;
      await api.post(`/sales/${cancelState.saleId}/cancel`, { reason });
      await Promise.all([mutateCash(), refreshSales(), refreshCash(), refreshDashboard()]);
      setLastSale(null);
      toast.success("Venda cancelada. Estoque devolvido e histórico preservado.");
      focusQuick();
    },
    [cancelState, focusQuick, mutateCash, storageKey, totals.itemCount, totals.totalCents],
  );

  useEffect(() => {
    const handler = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      const typing =
        target &&
        (/^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName) || target.isContentEditable);

      if (event.key === "F10") {
        event.preventDefault();
        if (!searchOpen && !paymentOpen && !removeItem && !cancelState) {
          openProductSearch();
        }
        return;
      }
      if (event.key === "F5" || event.key === "F4" || event.key === "F6") {
        event.preventDefault();
        if (!searchOpen && !paymentOpen && !removeItem && !cancelState) {
          openPayment();
        }
        return;
      }
      if (event.key === "F8") {
        event.preventDefault();
        if (!searchOpen && !paymentOpen && !removeItem) {
          requestCancel();
        }
        return;
      }
      if (event.key === "Escape") {
        if (searchOpen || paymentOpen || removeItem || cancelState) return;
        if (quickCode) {
          setQuickCode("");
          setErrorMessage(null);
          focusQuick();
        }
        return;
      }
      if (typing) return;
      if (event.key === "+" || event.key === "=") {
        event.preventDefault();
        const item =
          cart.find((entry) => entry.productId === selectedItemId) ??
          cart.find((entry) => entry.productId === lastAddedId) ??
          cart[cart.length - 1];
        if (item) changeQuantity(item.productId, item.quantity + 1);
      } else if (event.key === "-") {
        event.preventDefault();
        const item =
          cart.find((entry) => entry.productId === selectedItemId) ??
          cart.find((entry) => entry.productId === lastAddedId) ??
          cart[cart.length - 1];
        if (item) changeQuantity(item.productId, item.quantity - 1);
      } else if (event.key === "ArrowDown" || event.key === "ArrowUp") {
        if (cart.length === 0) return;
        event.preventDefault();
        const currentIndex = cart.findIndex(
          (entry) => entry.productId === selectedItemId,
        );
        const nextIndex =
          event.key === "ArrowDown"
            ? Math.min(cart.length - 1, currentIndex + 1)
            : Math.max(0, currentIndex - 1);
        setSelectedItemId(cart[nextIndex]?.productId ?? null);
      }
    };
    window.addEventListener("keydown", handler, true);
    return () => window.removeEventListener("keydown", handler, true);
  }, [
    cancelState,
    cart,
    changeQuantity,
    focusQuick,
    lastAddedId,
    openPayment,
    openProductSearch,
    paymentOpen,
    quickCode,
    removeItem,
    requestCancel,
    searchOpen,
    selectedItemId,
  ]);

  const lastItem = cart.find((item) => item.productId === lastAddedId) ?? null;
  const discountItem = cart.find((item) => item.productId === discountItemId) ?? null;
  const discountPreview = discountItem
    ? discountCentsFor(discountItem.unitPriceCents, discountItem.quantity, {
        type: discountType,
        value: discountValue,
      })
    : 0;
  const selectedMethodLabel =
    paymentMethods.find((method) => method.value === selectedMethod)?.label ?? "Dinheiro";

  const totalPanel = (
    <>
      <div className="rounded-2xl border border-border bg-muted/40 p-4">
        <div className="flex items-center justify-between text-sm">
          <span className="text-muted-foreground">Subtotal</span>
          <span className="font-semibold tabular-nums">{formatBRL(totals.subtotalCents)}</span>
        </div>
        <div className="mt-1 flex items-center justify-between text-sm">
          <span className="text-muted-foreground">Desconto</span>
          <span
            className={cn(
              "font-semibold tabular-nums",
              totals.discountCents > 0 && "text-emerald-700",
            )}
          >
            {totals.discountCents > 0 ? `- ${formatBRL(totals.discountCents)}` : formatBRL(0)}
          </span>
        </div>
      </div>

      <div className="rounded-2xl bg-sidebar p-5 text-white">
        <p className="text-[11px] font-bold uppercase tracking-widest text-slate-400">
          Total a pagar
        </p>
        <p className="mt-1 text-5xl font-extrabold tracking-tight tabular-nums">
          {formatBRL(totals.totalCents)}
        </p>
        <p className="mt-1 text-xs text-slate-400">
          {formatQuantity(totals.itemCount)} item(ns)
          {user?.role !== "VENDEDOR" ? ` · lucro ${formatBRL(totals.profitCents)}` : ""}
        </p>
      </div>
    </>
  );

  return (
    <div
      className="flex h-dvh flex-col overflow-hidden bg-background"
      onMouseDown={(event) => {
        const target = event.target as HTMLElement | null;
        if (!target) return;
        if (/^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName) || target.isContentEditable) return;
        if (target.closest("[role='dialog']")) return;
        focusQuick();
      }}
    >
      <header className="z-20 flex h-14 shrink-0 items-center gap-2 border-b border-border bg-card px-3 sm:px-5">
        <Link
          href="/"
          className="flex items-center gap-2 rounded-xl px-2 py-1.5 transition hover:bg-muted"
          title="Voltar ao painel"
        >
          <ArrowLeft className="size-4 text-muted-foreground" />
          <AnpdvMark className="size-8" />
          <div className="hidden sm:block">
            <p className="text-sm font-bold leading-tight">ANPDV · PDV</p>
            <p className="text-[10px] text-muted-foreground">{company?.name}</p>
          </div>
        </Link>

        <div className="hidden items-center gap-2 border-l border-border pl-3 text-xs md:flex">
          <span className="font-semibold">{user?.name}</span>
          <span className="text-muted-foreground">{user ? roleLabel(user.role) : ""}</span>
        </div>

        <div className="ml-auto flex items-center gap-2">
          <Badge
            variant={cashPending ? "secondary" : cashOpen ? "success" : "warning"}
            className="h-8 px-3"
          >
            <span
              className={cn(
                "size-1.5 rounded-full",
                cashPending
                  ? "bg-zinc-400"
                  : cashOpen
                    ? "bg-emerald-500"
                    : "bg-amber-500",
              )}
            />
            {cashPending
              ? "Consultando caixa"
              : cashOpen
                ? `Caixa aberto · ${formatBRL(cash?.totals.expectedCashCents ?? 0)}`
                : "Caixa fechado"}
          </Badge>
          <span className="hidden items-center gap-1.5 text-xs text-muted-foreground sm:flex">
            <Clock className="size-3.5" />
            {now.toLocaleDateString("pt-BR")} · {formatTime(now)}
          </span>
          <button
            type="button"
            onClick={() => setSoundEnabled((value) => !value)}
            className="rounded-xl border border-border bg-muted/40 p-2 text-muted-foreground transition hover:bg-muted hover:text-foreground"
            title={soundEnabled ? "Desligar som" : "Ligar som"}
            aria-label={soundEnabled ? "Desligar som" : "Ligar som"}
          >
            {soundEnabled ? <Volume2 className="size-4" /> : <VolumeX className="size-4" />}
          </button>
          <Button asChild variant="ghost" size="sm" className="hidden sm:inline-flex">
            <Link href="/vendas">
              <ReceiptText className="size-4" /> Vendas
            </Link>
          </Button>
          <Button asChild variant="ghost" size="sm">
            <Link href="/caixa">
              <Wallet className="size-4" /> Caixa
            </Link>
          </Button>
          <button
            type="button"
            onClick={() => void logout()}
            className="rounded-xl border border-border bg-muted/40 p-2 text-muted-foreground transition hover:bg-red-50 hover:text-red-600"
            title="Sair"
            aria-label="Sair"
          >
            <LogOut className="size-4" />
          </button>
        </div>
      </header>

      <div className="flex min-h-0 flex-1">
        <section className="flex min-h-0 flex-1 flex-col">
          {!cashPending && !cashOpen ? (
            <div className="m-3 flex flex-wrap items-center gap-3 rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 sm:m-4">
              <Wallet className="size-5 text-amber-700" />
              <span className="text-sm font-semibold text-amber-900">
                Caixa fechado. Abra o caixa para liberar as vendas.
              </span>
              <Button size="sm" className="ml-auto" onClick={() => setOpenCashOpen(true)}>
                Abrir caixa
              </Button>
            </div>
          ) : null}

          {lastItem ? (
            <div className="m-3 flex flex-wrap items-center gap-3 rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 sm:m-4">
              <div className="flex size-11 items-center justify-center rounded-xl bg-emerald-600 text-white">
                <Check className="size-6" />
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-[10px] font-bold uppercase tracking-wider text-emerald-700">
                  Último item adicionado
                </p>
                <p className="truncate text-xl font-bold text-emerald-950">{lastItem.name}</p>
              </div>
              <div className="text-right">
                <p className="text-sm font-bold tabular-nums text-emerald-800">
                  {formatQuantity(lastItem.quantity)} × {formatBRL(lastItem.unitPriceCents)}
                </p>
                <p className="text-xl font-extrabold tabular-nums text-emerald-950">
                  {formatBRL(
                    lineTotalCents(lastItem.unitPriceCents, lastItem.quantity) -
                      discountCentsFor(
                        lastItem.unitPriceCents,
                        lastItem.quantity,
                        lastItem.discount,
                      ),
                  )}
                </p>
              </div>
            </div>
          ) : null}

          <div className="min-h-0 flex-1 overflow-y-auto px-3 pb-4 sm:px-5">
            {cart.length === 0 ? (
              <div className="flex h-full flex-col items-center justify-center px-6 py-16 text-center">
                <div className="flex size-20 items-center justify-center rounded-3xl bg-muted text-muted-foreground/40">
                  <ScanBarcode className="size-10" />
                </div>
                <p className="mt-5 text-2xl font-bold">Pronto para vender</p>
                <p className="mt-2 max-w-sm text-sm text-muted-foreground">
                  Bipe o código na barra abaixo ou digite{" "}
                  <strong>quantidade*código</strong>. Use <strong>F10</strong> para buscar pelo
                  nome.
                </p>
              </div>
            ) : (
              <div className="overflow-hidden rounded-2xl border border-border bg-card">
                <div className="flex items-center justify-between border-b border-border px-4 py-3">
                  <div className="flex items-center gap-2">
                    <ShoppingCart className="size-5 text-emerald-600" />
                    <h2 className="text-lg font-bold">Itens da venda</h2>
                    <Badge variant="secondary" className="text-xs">
                      {formatQuantity(totals.itemCount)} un.
                    </Badge>
                  </div>
                  <Button variant="ghost" size="sm" onClick={() => setCancelState({ mode: "discard" })}>
                    <Trash2 className="size-4" /> Excluir venda
                  </Button>
                </div>

                <div className="divide-y divide-border/70">
                  {cart.map((item) => {
                    const lineDiscount = discountCentsFor(
                      item.unitPriceCents,
                      item.quantity,
                      item.discount,
                    );
                    const lineTotal =
                      lineTotalCents(item.unitPriceCents, item.quantity) - lineDiscount;
                    const selected = selectedItemId === item.productId;
                    return (
                      <div
                        key={item.productId}
                        onClick={() => setSelectedItemId(item.productId)}
                        className={cn(
                          "cursor-pointer p-4 transition",
                          selected ? "bg-emerald-50/60" : "hover:bg-muted/30",
                        )}
                      >
                        <div className="flex items-start gap-3">
                          <div
                            className={cn(
                              "flex size-11 shrink-0 items-center justify-center rounded-xl",
                              selected
                                ? "bg-emerald-100 text-emerald-700"
                                : "bg-muted text-muted-foreground",
                            )}
                          >
                            <Package className="size-5" />
                          </div>
                          <div className="min-w-0 flex-1">
                            <p className="text-lg font-bold leading-tight">{item.name}</p>
                            <p className="mt-0.5 text-xs text-muted-foreground">
                              {item.sku}
                              {item.barcode ? ` · ${item.barcode}` : ""} ·{" "}
                              {formatBRL(item.unitPriceCents)} / un. ·{" "}
                              {formatQuantity(item.stock)} em estoque
                            </p>

                            <div className="mt-3 flex flex-wrap items-center gap-2">
                              <div className="flex items-center rounded-xl border border-border bg-card">
                                <button
                                  type="button"
                                  onClick={(event) => {
                                    event.stopPropagation();
                                    changeQuantity(item.productId, item.quantity - 1);
                                  }}
                                  className="flex size-11 items-center justify-center rounded-l-xl text-muted-foreground transition hover:bg-muted hover:text-foreground"
                                  aria-label="Diminuir quantidade"
                                >
                                  <Minus className="size-5" />
                                </button>
                                <input
                                  type="number"
                                  min={0.001}
                                  step={0.001}
                                  value={item.quantity}
                                  onClick={(event) => event.stopPropagation()}
                                  onChange={(event) =>
                                    changeQuantity(
                                      item.productId,
                                      roundQuantity(Number(event.target.value) || 0),
                                    )
                                  }
                                  className="h-11 w-24 border-x border-border bg-card text-center text-lg font-bold tabular-nums outline-none"
                                  aria-label={`Quantidade de ${item.name}`}
                                />
                                <button
                                  type="button"
                                  onClick={(event) => {
                                    event.stopPropagation();
                                    changeQuantity(item.productId, item.quantity + 1);
                                  }}
                                  className="flex size-11 items-center justify-center rounded-r-xl text-muted-foreground transition hover:bg-muted hover:text-foreground"
                                  aria-label="Aumentar quantidade"
                                >
                                  <Plus className="size-5" />
                                </button>
                              </div>

                              <button
                                type="button"
                                onClick={(event) => {
                                  event.stopPropagation();
                                  setDiscountItemId(item.productId);
                                  setDiscountType(item.discount.type);
                                  setDiscountValue(item.discount.value);
                                }}
                                className={cn(
                                  "inline-flex items-center gap-1.5 rounded-xl border px-3 py-2.5 text-xs font-semibold transition",
                                  lineDiscount > 0
                                    ? "border-emerald-200 bg-emerald-50 text-emerald-700"
                                    : "border-border text-muted-foreground hover:bg-muted",
                                )}
                              >
                                <BadgePercent className="size-4" />
                                {lineDiscount > 0 ? `- ${formatBRL(lineDiscount)}` : "Desconto"}
                              </button>
                            </div>
                          </div>

                          <div className="flex shrink-0 flex-col items-end gap-2">
                            <p className="text-2xl font-extrabold tabular-nums">
                              {formatBRL(lineTotal)}
                            </p>
                            <button
                              type="button"
                              onClick={(event) => {
                                event.stopPropagation();
                                requestRemoveItem(item);
                              }}
                              className="rounded-xl p-2 text-muted-foreground transition hover:bg-red-50 hover:text-red-600"
                              aria-label={`Remover ${item.name}`}
                            >
                              <Trash2 className="size-5" />
                            </button>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        </section>

        <aside className="hidden w-[400px] shrink-0 flex-col border-l border-border bg-card lg:flex xl:w-[440px]">
          <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto p-4">
            {totalPanel}

            <div className="rounded-2xl border border-border p-4">
              <div className="flex items-center justify-between">
                <p className="text-[11px] font-bold uppercase tracking-wide text-muted-foreground">
                  Desconto na venda
                </p>
                <span className="text-[11px] text-muted-foreground">
                  Limite do perfil: <strong>{limit}%</strong>
                </span>
              </div>
              <div className="mt-2 flex gap-2">
                <div className="relative flex-1">
                  <CurrencyInput
                    value={saleDiscount.type === "VALOR" ? saleDiscount.value : 0}
                    onValueChange={(value) => {
                      setSaleDiscount({ type: "VALOR", value });
                      setClientRequestId(null);
                    }}
                    className="h-11"
                  />
                </div>
                <div className="relative w-24">
                  <Input
                    type="number"
                    min={0}
                    max={100}
                    value={saleDiscount.type === "PERCENT" ? saleDiscount.value : 0}
                    onChange={(event) => {
                      setSaleDiscount({
                        type: "PERCENT",
                        value: Math.max(0, Math.min(100, Number(event.target.value) || 0)),
                      });
                      setClientRequestId(null);
                    }}
                    className="h-11 pr-7 text-right font-bold tabular-nums"
                    placeholder="%"
                    aria-label="Desconto percentual na venda"
                  />
                  <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-xs text-muted-foreground">
                    %
                  </span>
                </div>
              </div>
              <p className="mt-2 text-[11px] text-muted-foreground">
                {effectivePercent.toFixed(1)}% aplicado
                {overLimit ? (
                  <span className="ml-2 font-bold text-red-600">
                    acima do limite, reduza para finalizar
                  </span>
                ) : null}
              </p>
            </div>

            <div>
              <p className="mb-2 text-[11px] font-bold uppercase tracking-wide text-muted-foreground">
                Forma de pagamento
              </p>
              <div className="grid grid-cols-2 gap-2">
                {paymentMethods.map((method) => {
                  const selected = selectedMethod === method.value;
                  return (
                    <button
                      key={method.value}
                      type="button"
                      onClick={() => setSelectedMethod(method.value)}
                      aria-pressed={selected}
                      className={cn(
                        "flex h-16 flex-col items-center justify-center gap-1 rounded-xl border text-sm font-bold transition",
                        selected
                          ? "border-emerald-500 bg-emerald-600 text-white shadow-lg shadow-emerald-600/25"
                          : "border-border bg-card text-muted-foreground hover:bg-muted hover:text-foreground",
                      )}
                    >
                      <method.icon className="size-5" />
                      {method.label}
                    </button>
                  );
                })}
              </div>
              <p className="mt-2 text-[11px] text-muted-foreground">
                Selecionada: <strong className="text-foreground">{selectedMethodLabel}</strong> ·
                pressione <kbd className="font-bold text-foreground">F5</kbd> para pagar.
              </p>
            </div>

            <Button
              size="xl"
              className="h-16 text-lg"
              onClick={openPayment}
              disabled={totals.totalCents <= 0 || overLimit || !cashOpen}
            >
              <Banknote className="size-6" /> Finalizar venda
              <kbd className="ml-auto rounded border border-white/20 bg-white/10 px-2 py-0.5 text-[10px]">
                F5
              </kbd>
            </Button>
          </div>
        </aside>
      </div>

      <footer className="z-20 shrink-0 border-t border-border bg-card px-3 pb-2 pt-2 sm:px-5">
        {errorMessage ? (
          <div
            role="alert"
            className="mb-2 flex items-start gap-3 rounded-xl border border-red-300 bg-red-50 px-4 py-2.5 text-sm font-semibold text-red-800"
          >
            <AlertCircle className="mt-0.5 size-4 shrink-0" />
            <span className="flex-1">{errorMessage}</span>
            <button
              type="button"
              onClick={() => setErrorMessage(null)}
              className="rounded-lg p-1 hover:bg-red-100"
              aria-label="Fechar aviso"
            >
              <X className="size-4" />
            </button>
          </div>
        ) : null}

        <div className="mx-auto flex w-full max-w-[1700px] flex-col gap-2">
          <div className="flex items-center justify-between gap-3 lg:hidden">
            <div>
              <p className="text-[10px] font-bold uppercase tracking-wide text-muted-foreground">
                Total a pagar
              </p>
              <p className="text-3xl font-extrabold tabular-nums">
                {formatBRL(totals.totalCents)}
              </p>
            </div>
            <Button className="h-14 px-5 text-base" onClick={openPayment} disabled={!cashOpen}>
              <Banknote className="size-5" /> Pagar
              <kbd className="rounded border border-white/20 bg-white/10 px-1.5 py-0.5 text-[10px]">
                F5
              </kbd>
            </Button>
          </div>

          <div className="flex items-center gap-2">
            <div className="relative flex-1">
              <ScanBarcode className="pointer-events-none absolute left-4 top-1/2 size-6 -translate-y-1/2 text-emerald-600" />
              <Input
                ref={quickRef}
                value={quickCode}
                onChange={(event) => {
                  setQuickCode(event.target.value);
                  setErrorMessage(null);
                }}
                onKeyDown={(event) => {
                  if (event.key === "Enter") {
                    event.preventDefault();
                    void submitQuickCode();
                  }
                }}
                placeholder="Código / quantidade*código — ex.: 3*7891234567890"
                className="h-16 rounded-2xl border-2 border-emerald-300 pl-14 pr-14 font-mono text-lg font-semibold shadow-sm focus-visible:border-emerald-500"
                autoComplete="off"
                spellCheck={false}
                aria-label="Código do produto ou quantidade*código"
              />
              {codeBusy ? (
                <Loader2 className="absolute right-4 top-1/2 size-5 -translate-y-1/2 animate-spin text-muted-foreground" />
              ) : null}
            </div>
            <Button
              type="button"
              variant="outline"
              className="h-16 rounded-2xl px-5 text-base"
              onClick={openProductSearch}
            >
              <Search className="size-5" /> F10
            </Button>
          </div>

          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-muted-foreground">
            <span>
              <kbd className="font-bold text-foreground">F5</kbd> Pagamento
            </span>
            <span>
              <kbd className="font-bold text-foreground">F8</kbd> Excluir venda
            </span>
            <span>
              <kbd className="font-bold text-foreground">F10</kbd> Buscar produto
            </span>
            <span className="hidden sm:inline">
              <kbd className="font-bold text-foreground">+ / −</kbd> quantidade
            </span>
            <span className="hidden sm:inline">
              <kbd className="font-bold text-foreground">↑ ↓</kbd> selecionar
            </span>
            <span className="hidden md:inline">
              <kbd className="font-bold text-foreground">Esc</kbd> limpar o campo
            </span>
            <span className="ml-auto hidden lg:inline">
              Venda em andamento guardada neste navegador
            </span>
          </div>
        </div>
      </footer>

      {searchOpen ? (
        <ProductSearchModal
          open={searchOpen}
          onOpenChange={(open) => {
            setSearchOpen(open);
            if (!open) focusQuick();
          }}
          quantity={pendingQuantity}
          initialQuery={searchInitialQuery}
          onSelect={(product) => {
            addProduct(product, pendingQuantity);
            setQuickCode("");
            setSearchInitialQuery("");
          }}
        />
      ) : null}

      <PaymentDialog
        key={paymentSeed}
        open={paymentOpen}
        onOpenChange={(open) => {
          setPaymentOpen(open);
          if (!open) focusQuick();
        }}
        totalCents={totals.totalCents}
        itemCount={totals.itemCount}
        initialMethod={selectedMethod}
        submit={submitSale}
        onSuccess={() => focusQuick()}
      />

      {cancelState ? (
        <CancelSaleDialog
          open
          onOpenChange={(open) => {
            if (!open) setCancelState(null);
          }}
          mode={cancelState.mode}
          itemCount={totals.itemCount}
          totalCents={totals.totalCents}
          saleNumber={cancelState.saleNumber ?? null}
          onConfirm={confirmCancel}
        />
      ) : null}

      <OpenCashDialog
        key={openCashOpen ? "cash-open" : "cash-closed"}
        open={openCashOpen}
        onOpenChange={(open) => {
          setOpenCashOpen(open);
          if (!open) focusQuick();
        }}
        onOpened={() => {
          void mutateCash();
          focusQuick();
        }}
      />

      <Dialog
        open={Boolean(removeItem)}
        onOpenChange={(open) => {
          if (!open) {
            setRemoveItem(null);
            focusQuick();
          }
        }}
      >
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="text-xl">Remover item?</DialogTitle>
            <DialogDescription>
              <strong>{removeItem?.name}</strong> sairá do carrinho. Esta ação pode ser desfeita
              apenas adicionando o produto novamente.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setRemoveItem(null)}>
              Manter item
            </Button>
            <Button variant="destructive" onClick={confirmRemoveItem}>
              <Trash2 className="size-4" /> Remover
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog
        open={Boolean(discountItem)}
        onOpenChange={(open) => {
          if (!open) {
            setDiscountItemId(null);
            focusQuick();
          }
        }}
      >
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="text-xl">Desconto no item</DialogTitle>
            <DialogDescription>{discountItem?.name}</DialogDescription>
          </DialogHeader>
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => {
                setDiscountType("VALOR");
                setDiscountValue(0);
              }}
              className={cn(
                "rounded-xl border px-3 py-3 text-sm font-bold transition",
                discountType === "VALOR"
                  ? "border-emerald-300 bg-emerald-50 text-emerald-700"
                  : "border-border hover:bg-muted",
              )}
            >
              Valor (R$)
            </button>
            <button
              type="button"
              onClick={() => {
                setDiscountType("PERCENT");
                setDiscountValue(0);
              }}
              className={cn(
                "rounded-xl border px-3 py-3 text-sm font-bold transition",
                discountType === "PERCENT"
                  ? "border-emerald-300 bg-emerald-50 text-emerald-700"
                  : "border-border hover:bg-muted",
              )}
            >
              Percentual (%)
            </button>
          </div>
          {discountType === "VALOR" ? (
            <CurrencyInput value={discountValue} onValueChange={setDiscountValue} />
          ) : (
            <div className="relative">
              <Input
                type="number"
                min={0}
                max={100}
                value={discountValue || ""}
                onChange={(event) =>
                  setDiscountValue(Math.max(0, Math.min(100, Number(event.target.value) || 0)))
                }
                className="h-12 pr-10 text-right text-lg font-bold tabular-nums"
                autoFocus
              />
              <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground">
                %
              </span>
            </div>
          )}
          <div className="rounded-xl bg-muted/60 p-3 text-sm">
            <div className="flex justify-between text-muted-foreground">
              <span>Total da linha</span>
              <span className="tabular-nums">
                {formatBRL(
                  lineTotalCents(
                    discountItem?.unitPriceCents ?? 0,
                    discountItem?.quantity ?? 0,
                  ),
                )}
              </span>
            </div>
            <div className="mt-1 flex justify-between font-bold text-emerald-700">
              <span>Com desconto</span>
              <span className="tabular-nums">
                {formatBRL(
                  lineTotalCents(
                    discountItem?.unitPriceCents ?? 0,
                    discountItem?.quantity ?? 0,
                  ) - discountPreview,
                )}
              </span>
            </div>
          </div>
          <DialogFooter>
            {discountItem && discountItem.discount.value > 0 ? (
              <Button
                variant="ghost"
                className="mr-auto text-red-600 hover:bg-red-50 hover:text-red-700"
                onClick={() => {
                  setDiscountValue(0);
                  if (discountItemId) {
                    setCart((current) =>
                      current.map((item) =>
                        item.productId === discountItemId
                          ? { ...item, discount: { type: "VALOR", value: 0 } }
                          : item,
                      ),
                    );
                  }
                  setDiscountItemId(null);
                }}
              >
                Remover desconto
              </Button>
            ) : null}
            <Button variant="outline" onClick={() => setDiscountItemId(null)}>
              Cancelar
            </Button>
            <Button onClick={applyItemDiscount}>
              <Check className="size-4" /> Aplicar
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
