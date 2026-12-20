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
  ShieldCheck,
  ShoppingBag,
  TrendingUp,
  Zap,
} from "lucide-react";
import { toast } from "sonner";
import { AnpdvLogo } from "@/components/brand/anpdv-logo";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ApiError } from "@/lib/api";
import { useAuth } from "@/lib/auth-context";
import { BRAND } from "@/lib/brand";

const demoUsers = [
  { role: "Admin", email: "admin@demo.com", password: "admin123" },
  { role: "Gerente", email: "gerente@demo.com", password: "gerente123" },
  { role: "Vendedor", email: "vendedor@demo.com", password: "vendedor123" },
  { role: "Estoque", email: "estoque@demo.com", password: "estoque123" },
];

const features = [
  { icon: Zap, title: "PDV ágil", text: "Leitor de código, atalhos e teclado numérico." },
  { icon: ShieldCheck, title: "Caixa seguro", text: "Sangria, reforço e conferência no fechamento." },
  { icon: ShoppingBag, title: "Estoque em dia", text: "Baixa automática e alertas de reposição." },
  { icon: TrendingUp, title: "Gestão completa", text: "Vendas, custos, lucro e contas a receber." },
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

  function fillDemo(demo: (typeof demoUsers)[number]) {
    setCompanySlug("mercado-demo");
    setEmail(demo.email);
    setPassword(demo.password);
    setError(null);
  }

  return (
    <div className="min-h-dvh bg-background lg:grid lg:grid-cols-[1.04fr_1fr]">
      <aside className="relative hidden overflow-hidden bg-[#071f18] p-12 text-white lg:flex lg:flex-col lg:justify-between">
        <div
          className="pointer-events-none absolute inset-0 opacity-[0.55]"
          style={{
            backgroundImage:
              "linear-gradient(rgba(255,255,255,0.045) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,0.045) 1px, transparent 1px)",
            backgroundSize: "46px 46px",
          }}
          aria-hidden
        />
        <div
          className="pointer-events-none absolute -right-24 top-1/3 size-[360px] rounded-full bg-emerald-500/10 blur-3xl"
          aria-hidden
        />

        <div className="relative">
          <AnpdvLogo variant="light" size="lg" />

          <div className="mt-24 max-w-lg">
            <span className="inline-flex items-center gap-2 rounded-full border border-emerald-400/20 bg-emerald-400/10 px-3 py-1 text-xs font-medium text-emerald-200">
              <span className="size-1.5 rounded-full bg-emerald-300" />
              {BRAND.segment}
            </span>
            <h1 className="mt-6 text-[42px] font-bold leading-[1.08] tracking-[-0.04em] text-white">
              Gestão inteligente.
              <br />
              Controle total.
            </h1>
            <p className="mt-5 max-w-md text-sm leading-relaxed text-emerald-50/65">
              O ANPDV reúne ponto de venda, estoque, caixa, clientes e indicadores em um
              sistema único, rápido e feito para o balcão.
            </p>
          </div>

          <div className="mt-12 grid max-w-lg gap-3 sm:grid-cols-2">
            {features.map((feature) => (
              <div
                key={feature.title}
                className="rounded-2xl border border-white/[0.08] bg-white/[0.045] p-4 backdrop-blur-sm"
              >
                <feature.icon className="size-5 text-emerald-300" />
                <p className="mt-3 text-sm font-semibold text-white">{feature.title}</p>
                <p className="mt-1 text-[11px] leading-relaxed text-emerald-50/55">
                  {feature.text}
                </p>
              </div>
            ))}
          </div>
        </div>

        <div className="relative flex items-center justify-between gap-4 text-[11px] text-emerald-50/40">
          <span>
            © {new Date().getFullYear()} {BRAND.name}
          </span>
          <span>Desenvolvido pela {BRAND.developer}</span>
        </div>
      </aside>

      <main className="flex min-h-dvh flex-col">
        <div className="flex items-center justify-between border-b border-border px-6 py-4 lg:hidden">
          <AnpdvLogo size="sm" />
          <span className="rounded-full bg-emerald-50 px-2.5 py-1 text-[10px] font-semibold text-emerald-700">
            Acesso seguro
          </span>
        </div>

        <div className="flex flex-1 items-center justify-center px-5 py-10 sm:px-8">
          <div className="w-full max-w-[420px]">
            <div className="mb-8">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wider text-emerald-700">
                <ShieldCheck className="size-3" />
                Ambiente protegido
              </span>
              <h2 className="mt-4 text-[28px] font-bold tracking-[-0.035em]">
                Entrar na sua conta
              </h2>
              <p className="mt-1.5 text-sm text-muted-foreground">
                Informe o código da empresa e suas credenciais para continuar.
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
                <p
                  role="alert"
                  className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700"
                >
                  {error}
                </p>
              ) : null}

              <Button type="submit" size="lg" className="h-11 w-full" disabled={submitting}>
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

            <div className="mt-8 rounded-2xl border border-border bg-card p-4 shadow-[0_1px_2px_rgba(16,24,40,0.04)]">
              <div className="flex items-center justify-between gap-2">
                <p className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                  Acesso de demonstração
                </p>
                <span className="rounded-full bg-muted px-2 py-0.5 font-mono text-[10px] text-muted-foreground">
                  mercado-demo
                </span>
              </div>
              <p className="mt-1 text-xs text-muted-foreground">
                Clique em um perfil para preencher as credenciais.
              </p>
              <div className="mt-3 grid grid-cols-2 gap-2">
                {demoUsers.map((demo) => (
                  <button
                    key={demo.role}
                    type="button"
                    onClick={() => fillDemo(demo)}
                    className="rounded-lg border border-border bg-muted/50 px-2 py-2 text-xs font-semibold transition hover:border-emerald-300 hover:bg-emerald-50 hover:text-emerald-700"
                  >
                    {demo.role}
                  </button>
                ))}
              </div>
            </div>

            <p className="mt-8 text-center text-xs text-muted-foreground">
              Acesso restrito. Cada operador deve usar o seu próprio login.
            </p>
            <p className="mt-2 text-center text-[10px] text-muted-foreground/70">
              {BRAND.name} — Desenvolvido pela {BRAND.developer}
            </p>
          </div>
        </div>
      </main>
    </div>
  );
}
