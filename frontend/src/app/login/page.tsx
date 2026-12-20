"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import {
  ArrowRight,
  Building2,
  Eye,
  EyeOff,
  Loader2,
  Lock,
  Mail,
  ScanBarcode,
  ShieldCheck,
  ShoppingBag,
  TrendingUp,
  Zap,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useAuth } from "@/lib/auth-context";
import { ApiError } from "@/lib/api";

const demoUsers = [
  { role: "Admin", email: "admin@demo.com", password: "admin123" },
  { role: "Gerente", email: "gerente@demo.com", password: "gerente123" },
  { role: "Vendedor", email: "vendedor@demo.com", password: "vendedor123" },
  { role: "Estoque", email: "estoque@demo.com", password: "estoque123" },
];

export default function LoginPage() {
  const router = useRouter();
  const { login, user, loading: authLoading } = useAuth();
  const [companySlug, setCompanySlug] = useState("mercado-demo");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!authLoading && user) router.replace("/");
  }, [authLoading, user, router]);

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      await login({ companySlug, email, password });
      toast.success("Bem-vindo de volta!");
      router.replace("/");
    } catch (err) {
      const message =
        err instanceof ApiError ? err.message : "Não foi possível entrar. Tente novamente.";
      setError(message);
    } finally {
      setSubmitting(false);
    }
  }

  function fillDemo(user: (typeof demoUsers)[number]) {
    setCompanySlug("mercado-demo");
    setEmail(user.email);
    setPassword(user.password);
    setError(null);
  }

  return (
    <div className="grid min-h-dvh lg:grid-cols-[1.05fr_1fr]">
      <aside className="relative hidden overflow-hidden bg-sidebar p-12 text-sidebar-foreground lg:flex lg:flex-col lg:justify-between">
        <div
          className="pointer-events-none absolute -right-32 -top-32 size-[420px] rounded-full bg-emerald-500/15 blur-3xl"
          aria-hidden
        />
        <div
          className="pointer-events-none absolute -bottom-40 -left-24 size-[380px] rounded-full bg-sky-500/10 blur-3xl"
          aria-hidden
        />

        <div className="relative">
          <div className="flex items-center gap-3">
            <div className="flex size-11 items-center justify-center rounded-2xl bg-emerald-500 text-white shadow-lg shadow-emerald-500/30">
              <ScanBarcode className="size-6" />
            </div>
            <div>
              <p className="text-lg font-bold tracking-tight">VendaPro</p>
              <p className="text-xs text-slate-400">Gestão &amp; Ponto de venda</p>
            </div>
          </div>

          <div className="mt-24 max-w-md">
            <span className="inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/5 px-3 py-1 text-xs font-medium text-emerald-300">
              <span className="size-1.5 rounded-full bg-emerald-400" />
              Feito para vender mais rápido
            </span>
            <h1 className="mt-6 text-4xl font-bold leading-[1.15] tracking-tight text-white">
              Seu caixa, seu estoque e suas vendas em um só lugar.
            </h1>
            <p className="mt-4 text-sm leading-relaxed text-slate-400">
              Abra o caixa, bipe o produto, receba em dinheiro, PIX ou cartão e feche o dia
              com o resumo completo. Sem Planilhas.
            </p>
          </div>

          <div className="mt-12 grid gap-4 sm:grid-cols-2">
            {[
              { icon: Zap, title: "PDV ágil", text: "Atalhos, leitor de código e teclado numérico." },
              { icon: ShieldCheck, title: "Caixa seguro", text: "Sangria, reforço e diferença no fechamento." },
              { icon: ShoppingBag, title: "Estoque em dia", text: "Baixa automática em cada venda." },
              { icon: TrendingUp, title: "Lucro real", text: "Custo do produto guardado na venda." },
            ].map((feature) => (
              <div
                key={feature.title}
                className="rounded-2xl border border-white/10 bg-white/[0.04] p-4 backdrop-blur-sm"
              >
                <feature.icon className="size-5 text-emerald-400" />
                <p className="mt-3 text-sm font-semibold text-white">{feature.title}</p>
                <p className="mt-1 text-xs leading-relaxed text-slate-400">{feature.text}</p>
              </div>
            ))}
          </div>
        </div>

        <p className="relative text-xs text-slate-500">
          VendaPro © {new Date().getFullYear()} — Sistema multiempresa para varejo.
        </p>
      </aside>

      <main className="flex min-h-dvh flex-col bg-background">
        <div className="flex items-center gap-3 border-b border-border px-6 py-5 lg:hidden">
          <div className="flex size-10 items-center justify-center rounded-xl bg-emerald-500 text-white">
            <ScanBarcode className="size-5" />
          </div>
          <div>
            <p className="font-bold tracking-tight">VendaPro</p>
            <p className="text-[11px] text-muted-foreground">Gestão &amp; Ponto de venda</p>
          </div>
        </div>

        <div className="flex flex-1 items-center justify-center px-5 py-10 sm:px-8">
          <div className="w-full max-w-[400px]">
            <div className="mb-8">
              <h2 className="text-2xl font-bold tracking-tight">Entrar na sua conta</h2>
              <p className="mt-1.5 text-sm text-muted-foreground">
                Informe o código da empresa e suas credenciais.
              </p>
            </div>

            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="company">Código da empresa</Label>
                <div className="relative">
                  <Building2 className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
                  <Input
                    id="company"
                    value={companySlug}
                    onChange={(event) => setCompanySlug(event.target.value)}
                    placeholder="minha-empresa"
                    autoCapitalize="none"
                    autoCorrect="off"
                    className="h-11 pl-10"
                    required
                  />
                </div>
              </div>

              <div className="space-y-2">
                <Label htmlFor="email">E-mail</Label>
                <div className="relative">
                  <Mail className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
                  <Input
                    id="email"
                    type="email"
                    value={email}
                    onChange={(event) => setEmail(event.target.value)}
                    placeholder="voce@empresa.com"
                    autoComplete="email"
                    className="h-11 pl-10"
                    required
                  />
                </div>
              </div>

              <div className="space-y-2">
                <Label htmlFor="password">Senha</Label>
                <div className="relative">
                  <Lock className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
                  <Input
                    id="password"
                    type={showPassword ? "text" : "password"}
                    value={password}
                    onChange={(event) => setPassword(event.target.value)}
                    placeholder="••••••••"
                    autoComplete="current-password"
                    className="h-11 pl-10 pr-10"
                    required
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((value) => !value)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground transition hover:text-foreground"
                    aria-label={showPassword ? "Ocultar senha" : "Mostrar senha"}
                  >
                    {showPassword ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
                  </button>
                </div>
              </div>

              {error ? (
                <p className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
                  {error}
                </p>
              ) : null}

              <Button type="submit" size="lg" className="w-full" disabled={submitting}>
                {submitting ? (
                  <>
                    <Loader2 className="size-4 animate-spin" /> Entrando...
                  </>
                ) : (
                  <>
                    Entrar no sistema <ArrowRight className="size-4" />
                  </>
                )}
              </Button>
            </form>

            <div className="mt-8 rounded-2xl border border-border bg-card p-4">
              <p className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                Acesso de demonstração
              </p>
              <p className="mt-1 text-xs text-muted-foreground">
                Empresa <span className="font-mono font-semibold text-foreground">mercado-demo</span>.
                Clique em um perfil para preencher:
              </p>
              <div className="mt-3 grid grid-cols-2 gap-2">
                {demoUsers.map((user) => (
                  <button
                    key={user.role}
                    type="button"
                    onClick={() => fillDemo(user)}
                    className="rounded-lg border border-border bg-muted/50 px-2 py-2 text-xs font-semibold transition hover:border-emerald-300 hover:bg-emerald-50 hover:text-emerald-700"
                  >
                    {user.role}
                  </button>
                ))}
              </div>
            </div>

            <p className="mt-8 text-center text-xs text-muted-foreground">
              Acesso restrito. Cada operador deve usar o seu próprio login.
            </p>
          </div>
        </div>
      </main>
    </div>
  );
}
