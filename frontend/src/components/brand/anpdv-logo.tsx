import { cn } from "@/lib/utils";

export function AnpdvMark({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 48 48"
      role="img"
      aria-label="Símbolo ANPDV"
      className={cn("size-10 shrink-0", className)}
    >
      <rect x="2" y="2" width="44" height="44" rx="13" className="fill-emerald-700" />
      <path
        d="M15 34 24 14l9 20"
        fill="none"
        stroke="white"
        strokeWidth="3.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M19.4 26.5h9.2"
        fill="none"
        stroke="white"
        strokeWidth="3.2"
        strokeLinecap="round"
      />
      <circle cx="36.5" cy="13" r="2.8" className="fill-emerald-300" />
    </svg>
  );
}

interface AnpdvLogoProps {
  variant?: "light" | "dark";
  size?: "sm" | "md" | "lg";
  showDeveloper?: boolean;
  className?: string;
}

const markSizes = {
  sm: "size-8",
  md: "size-10",
  lg: "size-12",
} as const;

const titleSizes = {
  sm: "text-sm",
  md: "text-lg",
  lg: "text-2xl",
} as const;

const developerSizes = {
  sm: "text-[9px]",
  md: "text-[10px]",
  lg: "text-xs",
} as const;

export function AnpdvLogo({
  variant = "dark",
  size = "md",
  showDeveloper = true,
  className,
}: AnpdvLogoProps) {
  const onDark = variant === "light";
  return (
    <div className={cn("flex min-w-0 items-center gap-2.5", className)}>
      <AnpdvMark className={markSizes[size]} />
      <div className="min-w-0">
        <p
          className={cn(
            "font-bold leading-none tracking-[-0.035em]",
            titleSizes[size],
            onDark ? "text-white" : "text-foreground",
          )}
        >
          <span className={onDark ? "text-emerald-400" : "text-emerald-700"}>AN</span>
          PDV
        </p>
        {showDeveloper ? (
          <p
            className={cn(
              "mt-1 font-medium leading-none",
              developerSizes[size],
              onDark ? "text-white/45" : "text-muted-foreground",
            )}
          >
            by ANovaStudio
          </p>
        ) : null}
      </div>
    </div>
  );
}
