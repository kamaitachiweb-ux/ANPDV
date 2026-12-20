import bcrypt from "bcryptjs";
import { createHash, randomBytes } from "node:crypto";
import type { Request } from "express";
import { env } from "../../config/env.js";
import { prisma } from "../../lib/prisma.js";
import { conflict, unauthorized } from "../../lib/errors.js";
import { publicCompany, publicUser, signAccessToken } from "../../middleware/auth.js";
import { recordAudit, clientIp } from "../../services/audit.js";
import type { Role } from "../../generated/prisma/client.js";
import type { LoginInput, RegisterInput } from "./auth.schemas.js";

const refreshDays = () => env.REFRESH_TOKEN_TTL_DAYS * 24 * 60 * 60 * 1000;

function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

async function createRefreshToken(
  tx: Parameters<Parameters<typeof prisma.$transaction>[0]>[0],
  userId: string,
  companyId: string,
  req: Request,
): Promise<string> {
  const token = randomBytes(48).toString("base64url");
  await tx.refreshToken.create({
    data: {
      userId,
      companyId,
      tokenHash: hashToken(token),
      expiresAt: new Date(Date.now() + refreshDays()),
      userAgent: req.headers["user-agent"]?.slice(0, 300) ?? null,
      ip: clientIp(req),
    },
  });
  return token;
}

function authPayload(user: {
  id: string;
  name: string;
  email: string;
  role: Role;
  companyId: string;
  active: boolean;
  company: {
    id: string;
    name: string;
    slug: string;
    subscriptionStatus: string;
    trialEndsAt: Date | null;
    allowNegativeStock: boolean;
    sellerMaxDiscountPercent: number;
    managerMaxDiscountPercent: number;
    adminMaxDiscountPercent: number;
  };
}) {
  return {
    accessToken: signAccessToken({
      userId: user.id,
      companyId: user.companyId,
      role: user.role,
    }),
    user: publicUser(user),
    company: publicCompany(user.company),
  };
}

export async function login(input: LoginInput, req: Request) {
  const company = await prisma.company.findUnique({ where: { slug: input.companySlug } });
  if (!company) throw unauthorized("Empresa ou credenciais inválidas.", "CREDENCIAIS_INVALIDAS");

  const user = await prisma.user.findUnique({
    where: { companyId_email: { companyId: company.id, email: input.email } },
    include: { company: true },
  });

  if (!user || !user.active) {
    throw unauthorized("Empresa ou credenciais inválidas.", "CREDENCIAIS_INVALIDAS");
  }

  const passwordOk = await bcrypt.compare(input.password, user.passwordHash);
  if (!passwordOk) {
    throw unauthorized("Empresa ou credenciais inválidas.", "CREDENCIAIS_INVALIDAS");
  }

  const refreshToken = await prisma.$transaction(async (tx) => {
    const token = await createRefreshToken(tx, user.id, company.id, req);
    await recordAudit(tx, {
      companyId: company.id,
      userId: user.id,
      action: "LOGIN",
      entity: "USER",
      entityId: user.id,
      ip: clientIp(req),
    });
    return token;
  });

  return { ...authPayload(user), refreshToken };
}

export async function refresh(rawToken: string, req: Request) {
  const record = await prisma.refreshToken.findUnique({
    where: { tokenHash: hashToken(rawToken) },
    include: {
      user: { include: { company: true } },
    },
  });

  if (!record || record.revokedAt || record.expiresAt.getTime() <= Date.now()) {
    throw unauthorized("Sessão expirada. Faça login novamente.", "REFRESH_INVALIDO");
  }
  if (!record.user.active) {
    throw unauthorized("Usuário inativo.", "USUARIO_INATIVO");
  }

  const newToken = await prisma.$transaction(async (tx) => {
    await tx.refreshToken.update({
      where: { id: record.id },
      data: { revokedAt: new Date() },
    });
    return createRefreshToken(tx, record.user.id, record.companyId, req);
  });

  return {
    ...authPayload(record.user),
    refreshToken: newToken,
  };
}

export async function logout(rawToken: string | undefined) {
  if (!rawToken) return;
  await prisma.refreshToken.updateMany({
    where: { tokenHash: hashToken(rawToken), revokedAt: null },
    data: { revokedAt: new Date() },
  });
}

export async function register(input: RegisterInput, req: Request) {
  const existingCompany = await prisma.company.findUnique({ where: { slug: input.companySlug } });
  if (existingCompany) {
    throw conflict("Já existe uma empresa com este código.", "EMPRESA_EXISTENTE");
  }

  const passwordHash = await bcrypt.hash(input.password, 10);

  const created = await prisma.$transaction(async (tx) => {
    const company = await tx.company.create({
      data: {
        name: input.companyName,
        slug: input.companySlug,
        subscriptionStatus: "TRIAL",
        trialEndsAt: new Date(Date.now() + 14 * 24 * 60 * 60 * 1000),
      },
    });
    const user = await tx.user.create({
      data: {
        companyId: company.id,
        name: input.adminName,
        email: input.email,
        passwordHash,
        role: "ADMIN",
      },
      include: { company: true },
    });
    await recordAudit(tx, {
      companyId: company.id,
      userId: user.id,
      action: "EMPRESA_CRIADA",
      entity: "COMPANY",
      entityId: company.id,
      metadata: { name: company.name, slug: company.slug },
      ip: clientIp(req),
    });
    return user;
  });

  const refreshToken = await prisma.$transaction((tx) =>
    createRefreshToken(tx, created.id, created.companyId, req),
  );

  return { ...authPayload(created), refreshToken };
}

export function refreshCookieOptions() {
  const production = env.NODE_ENV === "production";
  return {
    httpOnly: true,
    secure: production,
    sameSite: production ? ("none" as const) : ("lax" as const),
    path: "/api/auth",
    maxAge: refreshDays(),
  };
}
