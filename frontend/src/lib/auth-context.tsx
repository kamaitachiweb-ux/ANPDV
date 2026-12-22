"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { mutate } from "swr";
import { api, getToken, setToken } from "@/lib/api";
import type { AuthResponse, Company, User } from "@/lib/types";

function clearDataCache() {
  void mutate(() => true, undefined, { revalidate: false });
}

interface AuthContextValue {
  user: User | null;
  company: Company | null;
  loading: boolean;
  login: (input: { companySlug: string; email: string; password: string }) => Promise<void>;
  logout: () => Promise<void>;
  refresh: () => Promise<void>;
  updateCompany: (company: Company) => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

/**
 * Bootstrap único (StrictMode monta o efeito duas vezes em desenvolvimento).
 * Evita duas rotações simultâneas do refresh token.
 */
let sessionBootstrap: Promise<{ user: User; company: Company } | null> | null = null;

/** Lê o `exp` do JWT para não chamar /auth/me com token já vencido. */
function tokenIsExpired(token: string): boolean {
  try {
    const payload = JSON.parse(atob(token.split(".")[1] ?? "")) as { exp?: number };
    if (typeof payload.exp !== "number") return false;
    return payload.exp * 1000 <= Date.now() + 30_000;
  } catch {
    return false;
  }
}

function bootstrapSession(): Promise<{ user: User; company: Company } | null> {
  if (sessionBootstrap) return sessionBootstrap;

  sessionBootstrap = (async () => {
    try {
      const token = getToken();
      if (token && !tokenIsExpired(token)) {
        return await api.get<{ user: User; company: Company }>("/auth/me");
      }
      const session = await api.post<AuthResponse>("/auth/refresh");
      setToken(session.accessToken);
      return { user: session.user, company: session.company };
    } catch {
      setToken(null);
      return null;
    }
  })();

  return sessionBootstrap;
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [company, setCompany] = useState<Company | null>(null);
  const [loading, setLoading] = useState(true);

  const clear = useCallback(() => {
    setToken(null);
    sessionBootstrap = null;
    clearDataCache();
    setUser(null);
    setCompany(null);
  }, []);

  useEffect(() => {
    let active = true;

    void bootstrapSession().then((session) => {
      if (!active) return;
      if (session) {
        setUser(session.user);
        setCompany(session.company);
      }
      setLoading(false);
    });

    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    const onExpired = () => clear();
    window.addEventListener("auth:expired", onExpired);
    return () => window.removeEventListener("auth:expired", onExpired);
  }, [clear]);

  const login = useCallback(
    async (input: { companySlug: string; email: string; password: string }) => {
      const session = await api.post<AuthResponse>("/auth/login", input);
      clearDataCache();
      sessionBootstrap = Promise.resolve({ user: session.user, company: session.company });
      setToken(session.accessToken);
      setUser(session.user);
      setCompany(session.company);
    },
    [],
  );

  const logout = useCallback(async () => {
    try {
      await api.post("/auth/logout");
    } catch {
      // Sessão local deve ser encerrada mesmo se o servidor falhar.
    }
    clear();
  }, [clear]);

  const refresh = useCallback(async () => {
    const me = await api.get<{ user: User; company: Company }>("/auth/me");
    setUser(me.user);
    setCompany(me.company);
  }, []);

  const updateCompany = useCallback((next: Company) => setCompany(next), []);

  const value = useMemo(
    () => ({ user, company, loading, login, logout, refresh, updateCompany }),
    [user, company, loading, login, logout, refresh, updateCompany],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) throw new Error("useAuth deve ser usado dentro de AuthProvider");
  return context;
}
