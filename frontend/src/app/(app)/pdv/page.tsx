"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import useSWR from "swr";
import {
  AlertCircle,
  ArrowLeft,
  BadgePercent,
  Banknote,
  Check,
  CircleDollarSign,
  Clock,
  Loader2,
  Minus,
  Package,
  Plus,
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
import { PaymentDialog, type PaymentExtra, type PaymentInput } from "@/components/pdv/payment-dialog";
import { ProductSearchModal } from "@/components/pdv/product-search-modal";
import { SaleSuccessDialog } from "@/components/pdv/sale-success-dialog";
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
import {
  formatBRL,
  formatQuantity,
  formatTime,
  roleLabel,
} from "@/lib/format";
import {
  calcCartTotals,
  discountCentsFor,
  discountLimitForRole,
  discountPercentOf,
  lineTotalCents,
  parseQuantityInput,
  roundQuantity,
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
  const { user, company } = useAuth();
  const quickRef = useRef<HTMLInputElement>(null);
  const focusQuick = useCallback(() => {
    requestAnimationFrame(() => quickRef.current?.focus());
  }, []);

  const [quickCode, setQuickCode] = useState("");
  const [codeBusy, setCodeBusy] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [cart, setCart] = useState<CartItem[]>([]);
  const [selectedItemId, setSelectedItemId] = useState<string | null>(null);
  const [lastAddedId, setLastAddedId] = useState<string | null>(null);
  const [saleDiscount, setSaleDiscount] = useState<Discount>({ type: "VALOR", value: 0 });
  const [clientRequestId, setClientRequestId] = useState<string | null>(null);

  const [searchOpen, setSearchOpen] = useState(false);
  const [searchInitialQuery, setSearchInitialQuery] = useState("");
  const [pendingQuantity, setPendingQuantity] = useState(1);
  const [paymentOpen, setPaymentOpen] = useState(false);
  const [openCashOpen, setOpenCashOpen] = useState(false);
  const [completedSale, setCompletedSale] = useState<Sale | null>(null);
  const [clearSaleOpen, setClearSaleOpen] = useState(false);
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

  useEffect(() => {
    focusQuick();
    const timer = window.setInterval(() => setNow(new Date()), 30_000);
    return () => window.clearInterval(timer);
  }, [focusQuick]);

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
    if (!cash?.session || cash.session.status !== "ABERTO") {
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
    setPaymentOpen(true);
  }, [cart.length, cash, limit, overLimit, totals.totalCents]);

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

  const removeSelectedItem = useCallback(() => {
    const item =
      cart.find((entry) => entry.productId === selectedItemId) ??
      cart.find((entry) => entry.productId === lastAddedId) ??
      cart[cart.length - 1];
    requestRemoveItem(item ?? null);
  }, [cart, lastAddedId, requestRemoveItem, selectedItemId]);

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

  function clearSale() {
    setCart([]);
    setSaleDiscount({ type: "VALOR", value: 0 });
    setSelectedItemId(null);
    setLastAddedId(null);
    setClientRequestId(null);
    setQuickCode("");
    setClearSaleOpen(false);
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
      focusQuick();
      return sale;
    },
    [cart, clientRequestId, focusQuick, mutateCash, saleDiscount],
  );

  useEffect(() => {
    const handler = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      const typing =
        target &&
        (/^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName) || target.isContentEditable);

      if (event.key === "F10") {
        event.preventDefault();
        if (!searchOpen && !paymentOpen && !removeItem && !completedSale && !clearSaleOpen) {
          openProductSearch();
        }
        return;
      }
      if (event.key === "F4" || event.key === "F6") {
        event.preventDefault();
        if (!searchOpen && !paymentOpen && !removeItem && !completedSale && !clearSaleOpen) {
          openPayment();
        }
        return;
      }
      if (event.key === "F8") {
        event.preventDefault();
        if (!searchOpen && !paymentOpen && !completedSale) removeSelectedItem();
        return;
      }
      if (event.key === "Escape") {
        if (searchOpen || paymentOpen || removeItem || completedSale || clearSaleOpen) return;
        if (quickCode) {
          setQuickCode("");
          setErrorMessage(null);
          focusQuick();
        } else if (cart.length > 0) {
          setClearSaleOpen(true);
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
    cart,
    changeQuantity,
    clearSaleOpen,
    completedSale,
    focusQuick,
    lastAddedId,
    openPayment,
    openProductSearch,
    paymentOpen,
    quickCode,
    removeItem,
    removeSelectedItem,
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

  return (
    <div className="flex min-h-dvh flex-col bg-background">
      <header className="sticky top-0 z-30 border-b border-slate-800 bg-sidebar text-white">
        <div className="mx-auto flex w-full max-w-[1700px] flex-wrap items-center gap-3 px-4 py-2.5 sm:px-6">
          <Link
            href="/"
            className="flex items-center gap-2 rounded-xl px-2 py-1.5 transition hover:bg-white/5"
            title="Voltar ao painel"
          >
            <ArrowLeft className="size-4 text-slate-400" />
            <AnpdvMark className="size-9" />
            <div className="hidden sm:block">
              <p className="text-sm font-bold leading-tight">ANPDV · PDV</p>
              <p className="text-[10px] text-slate-400">{company?.name}</p>
            </div>
          </Link>

          <div className="hidden items-center gap-2 border-l border-white/10 pl-3 text-xs md:flex">
            <span className="font-semibold text-slate-200">{user?.name}</span>
            <span className="text-slate-500">{user ? roleLabel(user.role) : ""}</span>
          </div>

          <div className="ml-auto flex flex-wrap items-center gap-2">
            <Badge
              variant={cashPending ? "secondary" : cash?.session.status === "ABERTO" ? "success" : "warning"}
              className="h-8 px-3"
            >
              <span
                className={cn(
                  "size-1.5 rounded-full",
                  cashPending
                    ? "bg-zinc-400"
                    : cash?.session.status === "ABERTO"
                      ? "bg-emerald-500"
                      : "bg-amber-500",
                )}
              />
              {cashPending
                ? "Consultando caixa"
                : cash?.session.status === "ABERTO"
                  ? `Caixa aberto · ${formatBRL(cash.totals.expectedCashCents)}`
                  : "Caixa fechado"}
            </Badge>
            <span className="hidden items-center gap-1.5 text-xs text-slate-400 sm:flex">
              <Clock className="size-3.5" />
              {now.toLocaleDateString("pt-BR")} · {formatTime(now)}
            </span>
            <button
              type="button"
              onClick={() => setSoundEnabled((value) => !value)}
              className="rounded-xl border border-white/10 bg-white/5 p-2 text-slate-300 transition hover:bg-white/10"
              title={soundEnabled ? "Desligar som" : "Ligar som"}
              aria-label={soundEnabled ? "Desligar som" : "Ligar som"}
            >
              {soundEnabled ? <Volume2 className="size-4" /> : <VolumeX className="size-4" />}
            </button>
            <Button
              asChild
              variant="outline"
              size="sm"
              className="border-white/15 bg-white/5 text-white hover:bg-white/10 hover:text-white"
            >
              <Link href="/vendas">
                <ReceiptText className="size-4" /> Vendas
              </Link>
            </Button>
            <Button
              asChild
              variant="outline"
              size="sm"
              className="border-white/15 bg-white/5 text-white hover:bg-white/10 hover:text-white"
            >
              <Link href="/caixa">
                <Wallet className="size-4" /> Caixa
              </Link>
            </Button>
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-[1700px] flex-1 px-4 pb-24 pt-4 sm:px-6">
        <div className="rounded-2xl border border-border bg-card p-3 shadow-sm sm:p-4">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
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
                placeholder="Código / quantidade*código — ex.: 5*7891234567890 ou 1,5*0045"
                className="h-16 rounded-2xl border-2 border-emerald-300 pl-14 pr-28 font-mono text-lg font-semibold shadow-sm focus-visible:border-emerald-500 sm:text-xl"
                autoComplete="off"
                spellCheck={false}
              />
              <div className="absolute right-3 top-1/2 flex -translate-y-1/2 items-center gap-2">
                {codeBusy ? <Loader2 className="size-5 animate-spin text-muted-foreground" /> : null}
                <kbd className="hidden rounded-lg border border-border bg-muted px-2 py-1 text-[10px] font-bold text-muted-foreground sm:block">
                  Enter
                </kbd>
              </div>
            </div>
            <Button
              type="button"
              variant="outline"
              className="h-16 rounded-2xl px-5 text-base"
              onClick={openProductSearch}
            >
              <Search className="size-5" /> F10 buscar
            </Button>
          </div>
          <p className="mt-2 text-[11px] text-muted-foreground">
            Digite o código e pressione Enter. Use <strong>quantidade*código</strong> para
            adicionar várias unidades; aceita decimal para peso. F10 busca pelo nome.
          </p>

          {errorMessage ? (
            <div
              role="alert"
              className="mt-3 flex items-start gap-3 rounded-xl border border-red-300 bg-red-50 px-4 py-3 text-base font-semibold text-red-800"
            >
              <AlertCircle className="mt-0.5 size-5 shrink-0" />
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
        </div>

        {!cashPending && !cash?.session ? (
          <button
            type="button"
            onClick={() => setOpenCashOpen(true)}
            className="mt-3 flex w-full items-center gap-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-left transition hover:bg-amber-100"
          >
            <Wallet className="size-5 text-amber-700" />
            <span className="text-sm font-semibold text-amber-900">
              Caixa fechado. Abra o caixa para finalizar vendas.
            </span>
            <span className="ml-auto text-xs font-bold text-amber-700">Abrir agora →</span>
          </button>
        ) : null}

        {lastItem ? (
          <div className="mt-3 flex flex-wrap items-center gap-3 rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3">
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

        <div className="mt-4 grid gap-4 lg:grid-cols-[minmax(0,1fr)_390px]">
          <section className="overflow-hidden rounded-2xl border border-border bg-card shadow-sm">
            <div className="flex items-center justify-between border-b border-border px-5 py-4">
              <div className="flex items-center gap-2">
                <ShoppingCart className="size-5 text-emerald-600" />
                <h2 className="text-lg font-bold">Carrinho</h2>
                <Badge variant="secondary" className="text-xs">
                  {formatQuantity(totals.itemCount)} item(ns)
                </Badge>
              </div>
              {cart.length > 0 ? (
                <button
                  type="button"
                  onClick={() => setClearSaleOpen(true)}
                  className="rounded-lg px-2 py-1 text-xs font-semibold text-muted-foreground transition hover:bg-red-50 hover:text-red-600"
                >
                  Limpar venda
                </button>
              ) : null}
            </div>

            {cart.length === 0 ? (
              <div className="flex flex-col items-center justify-center px-6 py-24 text-center">
                <div className="flex size-20 items-center justify-center rounded-3xl bg-muted text-muted-foreground/40">
                  <ScanBarcode className="size-10" />
                </div>
                <p className="mt-5 text-xl font-bold">Pronto para vender</p>
                <p className="mt-1 max-w-sm text-sm text-muted-foreground">
                  Bipe um código ou digite <strong>quantidade*código</strong> no campo acima.
                  Use F10 para buscar pelo nome.
                </p>
              </div>
            ) : (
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
                        "cursor-pointer p-4 transition sm:p-5",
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
                          <div className="flex flex-wrap items-start gap-2">
                            <p className="min-w-0 flex-1 truncate text-lg font-bold">
                              {item.name}
                            </p>
                            {selected ? (
                              <Badge variant="success" className="text-[9px]">
                                Selecionado · F8 remove
                              </Badge>
                            ) : null}
                          </div>
                          <p className="mt-0.5 text-xs text-muted-foreground">
                            {item.sku} · {formatBRL(item.unitPriceCents)} / un. ·{" "}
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
                                className="flex size-10 items-center justify-center rounded-l-xl text-muted-foreground transition hover:bg-muted hover:text-foreground"
                                aria-label="Diminuir quantidade"
                              >
                                <Minus className="size-4" />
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
                                className="h-10 w-20 border-x border-border bg-card text-center text-base font-bold tabular-nums outline-none"
                                aria-label={`Quantidade de ${item.name}`}
                              />
                              <button
                                type="button"
                                onClick={(event) => {
                                  event.stopPropagation();
                                  changeQuantity(item.productId, item.quantity + 1);
                                }}
                                className="flex size-10 items-center justify-center rounded-r-xl text-muted-foreground transition hover:bg-muted hover:text-foreground"
                                aria-label="Aumentar quantidade"
                              >
                                <Plus className="size-4" />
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
                                "inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold transition",
                                lineDiscount > 0
                                  ? "border-emerald-200 bg-emerald-50 text-emerald-700"
                                  : "border-border text-muted-foreground hover:bg-muted",
                              )}
                            >
                              <BadgePercent className="size-4" />
                              {lineDiscount > 0
                                ? `- ${formatBRL(lineDiscount)}`
                                : "Desconto"}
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
            )}
          </section>

          <aside>
            <div className="sticky top-20 space-y-3">
              <div className="rounded-2xl border border-border bg-card p-5 shadow-sm">
                <div className="space-y-2 text-sm">
                  <div className="flex justify-between text-muted-foreground">
                    <span>Subtotal</span>
                    <span className="tabular-nums">{formatBRL(totals.subtotalCents)}</span>
                  </div>
                  {totals.itemDiscountCents > 0 ? (
                    <div className="flex justify-between text-emerald-700">
                      <span>Desconto nos itens</span>
                      <span className="tabular-nums">-{formatBRL(totals.itemDiscountCents)}</span>
                    </div>
                  ) : null}
                  {totals.saleDiscountCents > 0 ? (
                    <div className="flex justify-between text-emerald-700">
                      <span>Desconto na venda</span>
                      <span className="tabular-nums">-{formatBRL(totals.saleDiscountCents)}</span>
                    </div>
                  ) : null}
                </div>

                <div className="mt-4 rounded-2xl bg-sidebar p-5 text-white">
                  <p className="text-[11px] font-bold uppercase tracking-widest text-slate-400">
                    Total a pagar
                  </p>
                  <p className="mt-1 text-5xl font-extrabold tracking-tight tabular-nums">
                    {formatBRL(totals.totalCents)}
                  </p>
                  <p className="mt-2 text-xs text-slate-400">
                    {formatQuantity(totals.itemCount)} item(ns) · lucro estimado{" "}
                    {user?.role !== "VENDEDOR" ? formatBRL(totals.profitCents) : "—"}
                  </p>
                </div>

                <div className="mt-4 space-y-2 rounded-xl border border-border p-3">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold">Desconto na venda</span>
                    <div className="flex rounded-lg border border-border p-0.5">
                      <button
                        type="button"
                        onClick={() => setSaleDiscount({ type: "VALOR", value: 0 })}
                        className={cn(
                          "rounded-md px-2.5 py-1 text-[10px] font-bold transition",
                          saleDiscount.type === "VALOR"
                            ? "bg-foreground text-background"
                            : "text-muted-foreground",
                        )}
                      >
                        R$
                      </button>
                      <button
                        type="button"
                        onClick={() => setSaleDiscount({ type: "PERCENT", value: 0 })}
                        className={cn(
                          "rounded-md px-2.5 py-1 text-[10px] font-bold transition",
                          saleDiscount.type === "PERCENT"
                            ? "bg-foreground text-background"
                            : "text-muted-foreground",
                        )}
                      >
                        %
                      </button>
                    </div>
                  </div>
                  {saleDiscount.type === "VALOR" ? (
                    <CurrencyInput
                      value={saleDiscount.value}
                      onValueChange={(value) => {
                        setSaleDiscount({ type: "VALOR", value });
                        setClientRequestId(null);
                      }}
                      className="h-10"
                    />
                  ) : (
                    <div className="relative">
                      <Input
                        type="number"
                        min={0}
                        max={100}
                        value={saleDiscount.value || ""}
                        onChange={(event) => {
                          setSaleDiscount({
                            type: "PERCENT",
                            value: Math.max(0, Math.min(100, Number(event.target.value) || 0)),
                          });
                          setClientRequestId(null);
                        }}
                        className="h-10 pr-8 text-right font-bold tabular-nums"
                        placeholder="0"
                      />
                      <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-xs text-muted-foreground">
                        %
                      </span>
                    </div>
                  )}
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="text-muted-foreground">
                      Limite do perfil: <strong>{limit}%</strong>
                    </span>
                    <span className={overLimit ? "font-bold text-red-600" : "text-muted-foreground"}>
                      {effectivePercent.toFixed(1)}% aplicado
                    </span>
                  </div>
                  {overLimit ? (
                    <p className="rounded-md bg-red-50 px-2 py-1.5 text-xs font-bold text-red-700">
                      Desconto acima do limite. Reduza para vender.
                    </p>
                  ) : null}
                </div>

                <div
                  className={cn(
                    "mt-3 flex items-center gap-2 rounded-xl border px-3 py-2.5 text-xs",
                    cash?.session.status === "ABERTO"
                      ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                      : "border-amber-200 bg-amber-50 text-amber-800",
                  )}
                >
                  <Wallet className="size-4 shrink-0" />
                  {cashPending ? (
                    "Consultando caixa..."
                  ) : cash?.session.status === "ABERTO" ? (
                    <span>
                      Caixa aberto · esperado{" "}
                      <strong className="tabular-nums">
                        {formatBRL(cash.totals.expectedCashCents)}
                      </strong>
                    </span>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setOpenCashOpen(true)}
                      className="flex flex-1 items-center gap-1 font-semibold underline-offset-2 hover:underline"
                    >
                      Caixa fechado. Abrir agora <ArrowLeft className="size-3 rotate-180" />
                    </button>
                  )}
                </div>

                <Button
                  size="xl"
                  className="mt-3 h-16 w-full text-lg"
                  onClick={openPayment}
                  disabled={totals.totalCents <= 0 || overLimit}
                >
                  <Banknote className="size-6" /> Finalizar venda
                  <kbd className="ml-auto rounded border border-white/20 bg-white/10 px-2 py-0.5 text-[10px]">
                    F4
                  </kbd>
                </Button>
              </div>

              <div className="rounded-xl border border-border bg-card p-3 text-[11px] text-muted-foreground">
                <p className="flex items-center gap-1.5">
                  <CircleDollarSign className="size-3.5 text-emerald-600" />
                  Dinheiro com troco automático · débito/crédito/PIX · venda a prazo.
                </p>
              </div>
            </div>
          </aside>
        </div>
      </main>

      <footer className="fixed inset-x-0 bottom-0 z-20 border-t border-border bg-card/95 backdrop-blur-md">
        <div className="mx-auto flex w-full max-w-[1700px] flex-wrap items-center gap-x-4 gap-y-1 px-4 py-2 text-[10px] text-muted-foreground sm:px-6">
          <span><kbd className="font-bold text-foreground">F10</kbd> buscar produto</span>
          <span><kbd className="font-bold text-foreground">F4/F6</kbd> pagamento</span>
          <span><kbd className="font-bold text-foreground">F8</kbd> cancelar item</span>
          <span><kbd className="font-bold text-foreground">+ / −</kbd> quantidade</span>
          <span><kbd className="font-bold text-foreground">↑ ↓</kbd> selecionar</span>
          <span><kbd className="font-bold text-foreground">Esc</kbd> fechar/cancelar</span>
          <span className="ml-auto hidden font-semibold text-foreground sm:block">
            {formatQuantity(totals.itemCount)} item(ns) · {formatBRL(totals.totalCents)}
          </span>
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
        open={paymentOpen}
        onOpenChange={(open) => {
          setPaymentOpen(open);
          if (!open) focusQuick();
        }}
        totalCents={totals.totalCents}
        itemCount={totals.itemCount}
        submit={submitSale}
        onSuccess={setCompletedSale}
      />

      <SaleSuccessDialog sale={completedSale} onClose={() => setCompletedSale(null)} />

      <OpenCashDialog
        key={openCashOpen ? "cash-open" : "cash-closed"}
        open={openCashOpen}
        onOpenChange={(open) => {
          setOpenCashOpen(open);
          if (!open) focusQuick();
        }}
        onOpened={() => void mutateCash()}
      />

      <Dialog open={clearSaleOpen} onOpenChange={setClearSaleOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Cancelar esta venda?</DialogTitle>
            <DialogDescription>
              O carrinho e os descontos serão descartados. Nenhuma venda será gravada.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setClearSaleOpen(false)}>
              Manter venda
            </Button>
            <Button variant="destructive" onClick={clearSale}>
              <X className="size-4" /> Descartar
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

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
