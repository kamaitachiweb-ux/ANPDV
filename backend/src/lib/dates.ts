/**
 * O Brasil não observa horário de verão desde 2019.
 * Trabalhamos com o fuso America/Sao_Paulo (UTC-3) para os relatórios.
 */
export const SAO_PAULO_OFFSET_MINUTES = -180;

export function startOfTodaySaoPaulo(now = new Date()): Date {
  const shifted = new Date(now.getTime() + SAO_PAULO_OFFSET_MINUTES * 60_000);
  return new Date(
    Date.UTC(
      shifted.getUTCFullYear(),
      shifted.getUTCMonth(),
      shifted.getUTCDate(),
      0,
      0,
      0,
      0,
    ) - SAO_PAULO_OFFSET_MINUTES * 60_000,
  );
}

export function endOfTodaySaoPaulo(now = new Date()): Date {
  const start = startOfTodaySaoPaulo(now);
  return new Date(start.getTime() + 24 * 60 * 60_000 - 1);
}

/** Converte "YYYY-MM-DD" no início do dia em São Paulo. */
export function startOfDateSaoPaulo(date: string): Date {
  const [year, month, day] = date.split("-").map(Number);
  return new Date(
    Date.UTC(year, (month ?? 1) - 1, day ?? 1, 0, 0, 0, 0) -
      SAO_PAULO_OFFSET_MINUTES * 60_000,
  );
}

/** Converte "YYYY-MM-DD" no fim do dia em São Paulo. */
export function endOfDateSaoPaulo(date: string): Date {
  return new Date(startOfDateSaoPaulo(date).getTime() + 24 * 60 * 60_000 - 1);
}

export function formatDateTimeSaoPaulo(date: Date): string {
  return new Intl.DateTimeFormat("pt-BR", {
    timeZone: "America/Sao_Paulo",
    dateStyle: "short",
    timeStyle: "short",
  }).format(date);
}
