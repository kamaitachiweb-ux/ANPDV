"use client";

import { Contrast, Moon, Sun } from "lucide-react";
import { useTheme } from "@/components/theme-provider";
import { THEMES, type ThemeName } from "@/lib/theme";
import { cn } from "@/lib/utils";

const icons: Record<ThemeName, typeof Sun> = {
  claro: Sun,
  escuro: Moon,
  "alto-contraste": Contrast,
};

export function ThemeSwitcher({ className }: { className?: string }) {
  const { theme, setTheme } = useTheme();

  return (
    <div
      role="group"
      aria-label="Tema da interface"
      className={cn(
        "flex items-center gap-1 rounded-xl border border-border bg-muted/40 p-1",
        className,
      )}
    >
      {THEMES.map((option) => {
        const Icon = icons[option.value];
        const active = theme === option.value;
        return (
          <button
            key={option.value}
            type="button"
            onClick={() => setTheme(option.value)}
            aria-pressed={active}
            title={`${option.label} — ${option.description}`}
            className={cn(
              "flex size-8 items-center justify-center rounded-lg transition",
              active
                ? "bg-primary text-primary-foreground shadow-sm"
                : "text-muted-foreground hover:bg-muted hover:text-foreground",
            )}
          >
            <Icon className="size-4" />
            <span className="sr-only">{option.label}</span>
          </button>
        );
      })}
    </div>
  );
}
