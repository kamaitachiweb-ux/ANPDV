export type ThemeName = "claro" | "escuro" | "alto-contraste";

export interface ThemeOption {
  value: ThemeName;
  label: string;
  description: string;
}

export const THEMES: ThemeOption[] = [
  {
    value: "claro",
    label: "Claro",
    description: "Padrão do sistema, com fundo claro e surfaces brancos.",
  },
  {
    value: "escuro",
    label: "Escuro",
    description: "Parauso balcão com pouca luz ou uso noturno.",
  },
  {
    value: "alto-contraste",
    label: "Alto contraste",
    description: "Bordas reforçadas e máxima legibilidade.",
  },
];

export const THEME_STORAGE_KEY = "anpdv_theme";
export const DEFAULT_THEME: ThemeName = "claro";

export function isThemeName(value: unknown): value is ThemeName {
  return typeof value === "string" && THEMES.some((theme) => theme.value === value);
}

export function applyTheme(theme: ThemeName): void {
  if (typeof document === "undefined") return;
  document.documentElement.setAttribute("data-theme", theme);
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) {
    meta.setAttribute("content", theme === "escuro" ? "#0b1120" : "#f6f7f9");
  }
}

/**
 * Executado antes da hidratação para evitar "flash" de tema incorreto.
 * Mantido como string simples porque roda no <head> do documento.
 */
export const themeInitScript = `(function(){try{var t=localStorage.getItem("${THEME_STORAGE_KEY}");if(t!=="claro"&&t!=="escuro"&&t!=="alto-contraste"){t="${DEFAULT_THEME}";}document.documentElement.setAttribute("data-theme",t);}catch(e){document.documentElement.setAttribute("data-theme","${DEFAULT_THEME}");}})();`;

const listeners = new Set<() => void>();

/** Assina mudanças de tema vindas do seletor. */
export function subscribeTheme(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** Tema atual guardado no navegador. */
export function getThemeSnapshot(): ThemeName {
  if (typeof window === "undefined") return DEFAULT_THEME;
  const stored = window.localStorage.getItem(THEME_STORAGE_KEY);
  return isThemeName(stored) ? stored : DEFAULT_THEME;
}

/** Tema usado durante a renderização no servidor. */
export function getServerThemeSnapshot(): ThemeName {
  return DEFAULT_THEME;
}

/** Salva, aplica no documento e avisa os assinantes. */
export function storeTheme(next: ThemeName): void {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(THEME_STORAGE_KEY, next);
  applyTheme(next);
  for (const listener of listeners) listener();
}
