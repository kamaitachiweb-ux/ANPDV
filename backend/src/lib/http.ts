import type { NextFunction, Request, RequestHandler, Response } from "express";
import { ZodError } from "zod";
import { ApiError } from "./errors.js";

export function asyncHandler(
  handler: (req: Request, res: Response, next: NextFunction) => Promise<unknown>,
): RequestHandler {
  return (req, res, next) => {
    handler(req, res, next).catch(next);
  };
}

export function errorHandler(
  error: unknown,
  _req: Request,
  res: Response,
  _next: NextFunction,
): void {
  if (error instanceof ApiError) {
    res.status(error.status).json({
      error: { code: error.code, message: error.message, details: error.details ?? undefined },
    });
    return;
  }

  if (error instanceof ZodError) {
    res.status(400).json({
      error: {
        code: "DADOS_INVALIDOS",
        message: "Dados inválidos.",
        details: error.issues.map((issue) => ({
          path: issue.path.join("."),
          message: issue.message,
        })),
      },
    });
    return;
  }

  const prismaCode = (error as { code?: string } | null)?.code;
  if (prismaCode === "P2002") {
    res.status(409).json({
      error: {
        code: "DUPLICADO",
        message: "Já existe um registro com estes dados.",
        details: (error as { meta?: unknown }).meta,
      },
    });
    return;
  }
  if (prismaCode === "P2025") {
    res.status(404).json({
      error: { code: "NAO_ENCONTRADO", message: "Registro não encontrado." },
    });
    return;
  }

  console.error("[erro não tratado]", error);
  res.status(500).json({
    error: {
      code: "ERRO_INTERNO",
      message: "Erro interno do servidor.",
    },
  });
}
