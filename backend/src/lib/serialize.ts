type DecimalLike = { toNumber(): number };

function isDecimal(value: unknown): value is DecimalLike {
  return (
    typeof value === "object" &&
    value !== null &&
    typeof (value as { toNumber?: unknown }).toNumber === "function" &&
    typeof (value as { toFixed?: unknown }).toFixed === "function"
  );
}

/**
 * Converte Decimal do Prisma para number em toda resposta JSON.
 * A API mantém o contrato numérico com o frontend, sem perder a precisão
 * NUMERIC(12,3) gravada no PostgreSQL.
 */
export function serializeDecimals<T>(value: T): T {
  if (isDecimal(value)) {
    return value.toNumber() as unknown as T;
  }
  if (Array.isArray(value)) {
    return value.map((entry) => serializeDecimals(entry)) as unknown as T;
  }
  if (
    value !== null &&
    typeof value === "object" &&
    !(value instanceof Date) &&
    !Buffer.isBuffer(value)
  ) {
    const result: Record<string, unknown> = {};
    for (const [key, entry] of Object.entries(value)) {
      result[key] = serializeDecimals(entry);
    }
    return result as T;
  }
  return value;
}
