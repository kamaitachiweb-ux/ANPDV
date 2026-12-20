const API_URL =
  process.env.NEXT_PUBLIC_API_URL?.replace(/\/$/, "") ?? "http://localhost:4000/api";

const TOKEN_KEY = "anpdv_access_token";
const LEGACY_TOKEN_KEY = "vendapro_access_token";

export class ApiError extends Error {
  status: number;
  code: string;
  details?: unknown;

  constructor(status: number, code: string, message: string, details?: unknown) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

export function getToken(): string | null {
  if (typeof window === "undefined") return null;
  const current = window.localStorage.getItem(TOKEN_KEY);
  if (current) return current;
  // Migração transparente da sessão antiga para a chave do ANPDV.
  const legacy = window.localStorage.getItem(LEGACY_TOKEN_KEY);
  if (legacy) {
    window.localStorage.setItem(TOKEN_KEY, legacy);
    window.localStorage.removeItem(LEGACY_TOKEN_KEY);
  }
  return legacy;
}

export function setToken(token: string | null) {
  if (typeof window === "undefined") return;
  if (token) window.localStorage.setItem(TOKEN_KEY, token);
  else window.localStorage.removeItem(TOKEN_KEY);
  window.localStorage.removeItem(LEGACY_TOKEN_KEY);
}

let refreshPromise: Promise<string | null> | null = null;

async function refreshAccessToken(): Promise<string | null> {
  if (refreshPromise) return refreshPromise;

  refreshPromise = (async () => {
    try {
      const response = await fetch(`${API_URL}/auth/refresh`, {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: "{}",
      });
      if (!response.ok) return null;
      const body = (await response.json()) as { data?: { accessToken?: string } };
      const token = body.data?.accessToken ?? null;
      if (token) setToken(token);
      return token;
    } catch {
      return null;
    } finally {
      refreshPromise = null;
    }
  })();

  return refreshPromise;
}

interface RequestOptions {
  method?: "GET" | "POST" | "PATCH" | "PUT" | "DELETE";
  body?: unknown;
  signal?: AbortSignal;
  retryOnUnauthorized?: boolean;
}

async function request<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const token = getToken();
  const headers: Record<string, string> = { Accept: "application/json" };
  if (options.body !== undefined) headers["Content-Type"] = "application/json";
  if (token) headers.Authorization = `Bearer ${token}`;

  let response: Response;
  try {
    response = await fetch(`${API_URL}${path}`, {
      method: options.method ?? "GET",
      headers,
      credentials: "include",
      body: options.body === undefined ? undefined : JSON.stringify(options.body),
      signal: options.signal,
      cache: "no-store",
    });
  } catch (error) {
    if ((error as Error)?.name === "AbortError") throw error;
    throw new ApiError(
      0,
      "SEM_CONEXAO",
      "Não foi possível conectar à API. Verifique se o servidor está rodando.",
    );
  }

  if (
    response.status === 401 &&
    options.retryOnUnauthorized !== false &&
    !path.startsWith("/auth/login") &&
    !path.startsWith("/auth/refresh") &&
    !path.startsWith("/auth/logout")
  ) {
    const newToken = await refreshAccessToken();
    if (newToken) {
      return request<T>(path, { ...options, retryOnUnauthorized: false });
    }
    setToken(null);
    if (typeof window !== "undefined") {
      window.dispatchEvent(new CustomEvent("auth:expired"));
    }
  }

  if (response.status === 204) return undefined as T;

  const contentType = response.headers.get("content-type") ?? "";
  const payload = contentType.includes("application/json")
    ? ((await response.json()) as {
        data?: T;
        meta?: unknown;
        error?: { code?: string; message?: string; details?: unknown };
      })
    : null;

  if (!response.ok) {
    throw new ApiError(
      response.status,
      payload?.error?.code ?? "ERRO_API",
      payload?.error?.message ?? "Não foi possível concluir a operação.",
      payload?.error?.details,
    );
  }

  return (
    payload && Object.prototype.hasOwnProperty.call(payload, "data")
      ? payload.data
      : payload
  ) as T;
}

async function requestWithMeta<T>(
  path: string,
  retry = true,
): Promise<{ data: T; meta?: { total: number; page: number; pageSize: number } }> {
  const token = getToken();
  const headers: Record<string, string> = { Accept: "application/json" };
  if (token) headers.Authorization = `Bearer ${token}`;
  let response: Response;
  try {
    response = await fetch(`${API_URL}${path}`, {
      headers,
      credentials: "include",
      cache: "no-store",
    });
  } catch {
    throw new ApiError(
      0,
      "SEM_CONEXAO",
      "Não foi possível conectar à API. Verifique se o servidor está rodando.",
    );
  }
  if (response.status === 401 && retry) {
    const newToken = await refreshAccessToken();
    if (newToken) return requestWithMeta<T>(path, false);
  }
  const payload = (await response.json()) as {
    data?: T;
    meta?: { total: number; page: number; pageSize: number };
    error?: { code?: string; message?: string };
  };
  if (!response.ok) {
    throw new ApiError(
      response.status,
      payload.error?.code ?? "ERRO_API",
      payload.error?.message ?? "Erro ao consultar.",
    );
  }
  return { data: payload.data as T, meta: payload.meta };
}

export const api = {
  get: <T>(path: string, signal?: AbortSignal) => request<T>(path, { signal }),
  getWithMeta: <T>(path: string) => requestWithMeta<T>(path),
  post: <T>(path: string, body?: unknown) =>
    request<T>(path, { method: "POST", body: body ?? {} }),
  patch: <T>(path: string, body?: unknown) =>
    request<T>(path, { method: "PATCH", body: body ?? {} }),
  put: <T>(path: string, body?: unknown) =>
    request<T>(path, { method: "PUT", body: body ?? {} }),
  delete: <T>(path: string) => request<T>(path, { method: "DELETE" }),
};

export async function refreshSession() {
  return refreshAccessToken();
}

export { API_URL };
