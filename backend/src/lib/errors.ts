export class ApiError extends Error {
  readonly status: number;
  readonly code: string;
  readonly details?: unknown;

  constructor(status: number, code: string, message: string, details?: unknown) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

export function assert(
  condition: unknown,
  status: number,
  code: string,
  message: string,
): asserts condition {
  if (!condition) throw new ApiError(status, code, message);
}

export const badRequest = (message: string, code = "REQUISICAO_INVALIDA", details?: unknown) =>
  new ApiError(400, code, message, details);

export const unauthorized = (message = "Não autenticado", code = "NAO_AUTENTICADO") =>
  new ApiError(401, code, message);

export const forbidden = (message = "Sem permissão para esta ação", code = "SEM_PERMISSAO") =>
  new ApiError(403, code, message);

export const notFound = (message = "Registro não encontrado", code = "NAO_ENCONTRADO") =>
  new ApiError(404, code, message);

export const conflict = (message: string, code = "CONFLITO", details?: unknown) =>
  new ApiError(409, code, message, details);

export const paymentRequired = (
  message = "Assinatura inativa. Regularize para continuar usando o sistema.",
) => new ApiError(402, "ASSINATURA_INATIVA", message);
