"use client";

import Link from "next/link";
import { ArrowRight, Check, type LucideIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";

interface EmptyModuleProps {
  icon: LucideIcon;
  stage: string;
  title: string;
  description: string;
  features: string[];
  actionLabel: string;
  actionHref: string;
}

/**
 * Estado honesto para módulos que ainda serão implementados.
 * Não mostra dados fictícios: informa a etapa e o que vai existir.
 */
export function EmptyModule({
  icon: Icon,
  stage,
  title,
  description,
  features,
  actionLabel,
  actionHref,
}: EmptyModuleProps) {
  return (
    <Card>
      <CardContent className="flex flex-col items-center px-5 py-14 text-center">
        <span className="flex size-12 items-center justify-center rounded-2xl bg-muted text-muted-foreground">
          <Icon className="size-6" />
        </span>
        <span className="chip-zinc mt-4 rounded-full px-2.5 py-0.5 text-[11px] font-semibold">
          {stage}
        </span>
        <h2 className="mt-3 text-lg font-bold">{title}</h2>
        <p className="mt-1 max-w-xl text-sm text-muted-foreground">{description}</p>

        <ul className="mt-6 grid w-full max-w-2xl gap-2 text-left sm:grid-cols-2">
          {features.map((feature) => (
            <li
              key={feature}
              className="flex items-start gap-2 rounded-xl border border-border bg-muted/30 px-3 py-2 text-xs text-muted-foreground"
            >
              <Check className="mt-0.5 size-3.5 shrink-0 text-emerald-600" />
              {feature}
            </li>
          ))}
        </ul>

        <Button asChild className="mt-6">
          <Link href={actionHref}>
            {actionLabel} <ArrowRight className="size-4" />
          </Link>
        </Button>
      </CardContent>
    </Card>
  );
}
