import type { NextFunction, Request, RequestHandler, Response } from "express";
import jwt from "jsonwebtoken";
import { env } from "../config/env.js";
import { prisma } from "../lib/prisma.js";
import { asyncHandler } from "../lib/http.js";
import { forbidden, paymentRequired, unauthorized } from "../lib/errors.js";
import type { Role } from "../generated/prisma/client.js";

interface AccessPayload {
  sub: string;
  companyId: string;
  role: Role;
  type: "access";
}

export function signAccessToken(input: { userId: string; companyId: string; role: Role }): string {
  const payload: AccessPayload = {
    sub: input.userId,
    companyId: input.companyId,
    role: input.role,
    type: "access",
  };
  return jwt.sign(payload, env.JWT_ACCESS_SECRET, {
    expiresIn: env.ACCESS_TOKEN_TTL as jwt.SignOptions["expiresIn"],
  });
}

export function verifyAccessToken(token: string): AccessPayload {
  const decoded = jwt.verify(token, env.JWT_ACCESS_SECRET);
  if (
    typeof decoded !== "object" ||
    decoded === null ||
    (decoded as AccessPayload).type !== "access" ||
    typeof (decoded as AccessPayload).sub !== "string"
  ) {
    throw unauthorized("Token inválido.");
  }
  return decoded as AccessPayload;
}

/**
 * Autentica o JWT e recarrega usuário/empresa do banco.
 * Isso garante que usuário desativado, empresa suspensa ou troca de cargo
 * tenham efeito imediato, sem confiar em dados do frontend.
 */
export const requireAuth: RequestHandler = asyncHandler(async (req, _res, next) => {
  const header = req.headers.authorization;
  if (!header?.startsWith("Bearer ")) throw unauthorized();

  const token = header.slice("Bearer ".length).trim();
  let payload: AccessPayload;
  try {
    payload = verifyAccessToken(token);
  } catch {
    throw unauthorized("Sessão expirada. Faça login novamente.", "TOKEN_INVALIDO");
  }

  const user = await prisma.user.findFirst({
    where: { id: payload.sub, companyId: payload.companyId, active: true },
    select: {
      id: true,
      name: true,
      email: true,
      role: true,
      companyId: true,
      active: true,
      company: true,
    },
  });

  if (!user) throw unauthorized("Usuário não encontrado ou inativo.");

  const { company, ...safeUser } = user;
  req.auth = {
    userId: safeUser.id,
    companyId: company.id,
    role: safeUser.role,
    user: safeUser,
    company,
  };
  next();
});

/** Bloqueia escrita/leitura de módulos quando a assinatura está inválida. */
export const requireActiveSubscription: RequestHandler = (req, _res, next) => {
  if (!req.auth) throw unauthorized();
  const { company } = req.auth;
  const now = new Date();

  const active =
    company.subscriptionStatus === "ACTIVE" ||
    (company.subscriptionStatus === "TRIAL" &&
      company.trialEndsAt !== null &&
      company.trialEndsAt.getTime() > now.getTime());

  if (!active) {
    throw paymentRequired(
      `Assinatura ${company.subscriptionStatus.toLowerCase()}. Regularize para continuar.`,
    );
  }
  next();
};

export function requireRole(...roles: Role[]): RequestHandler {
  return (req: Request, _res: Response, next: NextFunction) => {
    if (!req.auth) throw unauthorized();
    if (!roles.includes(req.auth.role)) {
      throw forbidden("Seu perfil não permite esta operação.");
    }
    next();
  };
}

export function publicUser(user: {
  id: string;
  name: string;
  email: string;
  role: Role;
  companyId: string;
  active?: boolean;
}) {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.role,
    companyId: user.companyId,
    active: user.active ?? true,
  };
}

export function publicCompany(company: {
  id: string;
  name: string;
  slug: string;
  subscriptionStatus: string;
  trialEndsAt: Date | null;
  allowNegativeStock: boolean;
  sellerMaxDiscountPercent: number;
  managerMaxDiscountPercent: number;
  adminMaxDiscountPercent: number;
}) {
  const subscriptionActive =
    company.subscriptionStatus === "ACTIVE" ||
    (company.subscriptionStatus === "TRIAL" &&
      company.trialEndsAt !== null &&
      company.trialEndsAt.getTime() > Date.now());

  return {
    id: company.id,
    name: company.name,
    slug: company.slug,
    subscriptionStatus: company.subscriptionStatus,
    subscriptionActive,
    trialEndsAt: company.trialEndsAt,
    allowNegativeStock: company.allowNegativeStock,
    sellerMaxDiscountPercent: company.sellerMaxDiscountPercent,
    managerMaxDiscountPercent: company.managerMaxDiscountPercent,
    adminMaxDiscountPercent: company.adminMaxDiscountPercent,
  };
}
