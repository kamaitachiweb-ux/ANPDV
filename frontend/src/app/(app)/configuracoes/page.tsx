"use client";

import { useState } from "react";
import {
  AlertTriangle,
  BadgePercent,
  Check,
  CreditCard,
  Loader2,
  ShieldCheck,
  ShoppingBag,
} from "lucide-react";
import { toast } from "sonner";
import { PageHeader } from "@/components/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { api, ApiError } from "@/lib/api";
import { useAuth } from "@/lib/auth-context";
import { formatDate } from "@/lib/format";
import type { Company } from "@/lib/types";
import { cn } from "@/lib/utils";

export default function SettingsPage() {
  const { user, company, updateCompany } = useAuth();
  const isAdmin = user?.role === "ADMIN";

  const [allowNegativeStock, setAllowNegativeStock] = useState(
    company?.allowNegativeStock ?? false,
  );
  const [sellerLimit, setSellerLimit] = useState(company?.sellerMaxDiscountPercent ?? 5);
  const [managerLimit, setManagerLimit] = useState(company?.managerMaxDiscountPercent ?? 20);
  const [adminLimit, setAdminLimit] = useState(company?.adminMaxDiscountPercent ?? 100);
  const [saving, setSaving] = useState(false);

  if (!isAdmin) {
    return (
      <Card className="mx-auto mt-10 max-w-md p-8 text-center">
        <ShieldCheck className="mx-auto size-10 text-muted-foreground/50" />
        <h1 className="mt-3 text-lg font-bold">Acesso restrito</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Somente administradores podem alterar as configurações da empresa.
        </p>
      </Card>
    );
  }

  async function saveSettings(event: React.FormEvent) {
    event.preventDefault();
    if ([sellerLimit, managerLimit, adminLimit].some((value) => value < 0 || value > 100)) {
      toast.error("Os limites de desconto devem ficar entre 0% e 100%.");
      return;
    }
    setSaving(true);
    try {
      const updated = await api.patch<Company>("/company/settings", {
        allowNegativeStock,
        sellerMaxDiscountPercent: sellerLimit,
        managerMaxDiscountPercent: managerLimit,
        adminMaxDiscountPercent: adminLimit,
      });
      updateCompany(updated);
      toast.success("Configurações salvas.");
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : "Não foi possível salvar.");
    } finally {
      setSaving(false);
    }
  }

  const trialEndsAt = company?.trialEndsAt;

  return (
    <div className="space-y-5">
      <PageHeader
        title="Configurações"
        description="Regras de estoque, descontos e dados da assinatura."
      />

      <div className="grid gap-4 lg:grid-cols-[1.4fr_1fr]">
        <form onSubmit={saveSettings} className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <ShoppingBag className="size-4 text-emerald-600" /> Estoque
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <button
                type="button"
                onClick={() => setAllowNegativeStock((value) => !value)}
                className={cn(
                  "flex w-full items-start justify-between gap-3 rounded-xl border p-3 text-left transition",
                  allowNegativeStock
                    ? "border-amber-300 bg-amber-50"
                    : "border-border bg-card hover:bg-muted/40",
                )}
              >
                <div>
                  <p className="text-sm font-semibold">Permitir estoque negativo</p>
                  <p className="mt-0.5 text-xs leading-relaxed text-muted-foreground">
                    Quando desligado, o sistema bloqueia qualquer venda acima do saldo
                    disponível. Recomendado manter desligado.
                  </p>
                </div>
                <span
                  className={cn(
                    "mt-0.5 flex h-6 w-11 shrink-0 items-center rounded-full p-0.5 transition",
                    allowNegativeStock ? "bg-amber-500" : "bg-zinc-300",
                  )}
                >
                  <span
                    className={cn(
                      "size-5 rounded-full bg-white shadow transition",
                      allowNegativeStock ? "translate-x-5" : "translate-x-0",
                    )}
                  />
                </span>
              </button>
              {allowNegativeStock ? (
                <p className="flex items-start gap-2 rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-800">
                  <AlertTriangle className="mt-0.5 size-3.5 shrink-0" />
                  Vendas poderão deixar o saldo negativo. Use apenas se o seu processo permitir.
                </p>
              ) : null}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <BadgePercent className="size-4 text-emerald-600" /> Limite de desconto por cargo
              </CardTitle>
              <p className="text-sm text-muted-foreground">
                Vale para a soma dos descontos nos itens e na venda. O backend bloqueia
                qualquer valor acima do limite.
              </p>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid gap-3 sm:grid-cols-3">
                {[
                  {
                    label: "Vendedor",
                    value: sellerLimit,
                    setter: setSellerLimit,
                    hint: "Padrão: 5%",
                  },
                  {
                    label: "Gerente",
                    value: managerLimit,
                    setter: setManagerLimit,
                    hint: "Padrão: 20%",
                  },
                  {
                    label: "Administrador",
                    value: adminLimit,
                    setter: setAdminLimit,
                    hint: "Padrão: 100%",
                  },
                ].map((item) => (
                  <div key={item.label} className="space-y-2">
                    <Label className="text-xs">{item.label}</Label>
                    <div className="relative">
                      <Input
                        type="number"
                        min={0}
                        max={100}
                        value={item.value}
                        onChange={(event) =>
                          item.setter(
                            Math.max(0, Math.min(100, Number(event.target.value) || 0)),
                          )
                        }
                        className="pr-8 text-right font-semibold tabular-nums"
                      />
                      <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-xs text-muted-foreground">
                        %
                      </span>
                    </div>
                    <p className="text-[10px] text-muted-foreground">{item.hint}</p>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>

          <div className="flex justify-end">
            <Button type="submit" disabled={saving}>
              {saving ? <Loader2 className="size-4 animate-spin" /> : <Check className="size-4" />}
              Salvar configurações
            </Button>
          </div>
        </form>

        <div className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <CreditCard className="size-4 text-emerald-600" /> Assinatura
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-3 text-sm">
              <div className="flex items-center justify-between">
                <span className="text-muted-foreground">Status</span>
                <Badge
                  variant={
                    company?.subscriptionStatus === "ACTIVE"
                      ? "success"
                      : company?.subscriptionStatus === "TRIAL"
                        ? "info"
                        : "danger"
                  }
                >
                  {company?.subscriptionStatus === "ACTIVE"
                    ? "Ativa"
                    : company?.subscriptionStatus === "TRIAL"
                      ? "Período de teste"
                      : company?.subscriptionStatus}
                </Badge>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-muted-foreground">Empresa</span>
                <span className="font-medium">{company?.name}</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-muted-foreground">Código</span>
                <span className="font-mono text-xs">{company?.slug}</span>
              </div>
              {company?.subscriptionStatus === "TRIAL" && trialEndsAt ? (
                <div className="rounded-xl bg-sky-50 p-3 text-xs text-sky-800">
                  Período de teste até <strong>{formatDate(trialEndsAt)}</strong>. Após essa
                  data, o backend bloqueia vendas e caixa até a regularização.
                </div>
              ) : null}
              {trialEndsAt ? (
                <div className="flex items-center justify-between text-xs text-muted-foreground">
                  <span>Fim do teste</span>
                  <span>{formatDate(trialEndsAt)}</span>
                </div>
              ) : null}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <ShieldCheck className="size-4 text-emerald-600" /> Segurança e auditoria
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-2 text-xs leading-relaxed text-muted-foreground">
              <p>
                Todo acesso a dados é filtrado pela empresa do usuário autenticado. O cargo é
                validado no backend em cada operação.
              </p>
              <p>
                Aberturas, fechamentos, sangrias, reforços, vendas e cancelamentos geram
                registros de auditoria com usuário, data e IP.
              </p>
              <p>
                Vendas gravam o custo do produto no momento da venda para cálculo correto do
                lucro histórico.
              </p>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
