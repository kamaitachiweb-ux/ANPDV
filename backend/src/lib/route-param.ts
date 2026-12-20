import { badRequest } from "./errors.js";

/**
 * O Express 5 tipa params como string | string[]. Rotas usam apenas params simples.
 */
export function routeParam(
  params: Record<string, string | string[] | undefined>,
  key: string,
): string {
  const value = params[key];
  if (typeof value !== "string" || value.length === 0) {
    throw badRequest(`Parâmetro "${key}" inválido.`);
  }
  return value;
}
