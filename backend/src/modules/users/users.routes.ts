import { Router } from "express";
import bcrypt from "bcryptjs";
import { prisma } from "../../lib/prisma.js";
import { asyncHandler } from "../../lib/http.js";
import { pagination, parse } from "../../lib/validation.js";
import { badRequest, conflict, notFound } from "../../lib/errors.js";
import { routeParam } from "../../lib/route-param.js";
import { publicUser, requireRole } from "../../middleware/auth.js";
import { recordAudit, clientIp } from "../../services/audit.js";
import { createUserSchema, listUsersQuerySchema, updateUserSchema } from "./users.schemas.js";

export const usersRouter = Router();

usersRouter.get(
  "/options",
  asyncHandler(async (req, res) => {
    const auth = req.auth!;
    const users = await prisma.user.findMany({
      where: { companyId: auth.companyId, active: true },
      orderBy: { name: "asc" },
      select: { id: true, name: true, role: true },
    });
    res.json({ data: users });
  }),
);

usersRouter.get(
  "/",
  requireRole("ADMIN", "GERENTE"),
  asyncHandler(async (req, res) => {
    const auth = req.auth!;
    const query = parse(listUsersQuerySchema, req.query);
    const { skip, take, page, pageSize } = pagination(query.page, query.pageSize);

    const where = {
      companyId: auth.companyId,
      ...(query.role ? { role: query.role } : {}),
      ...(query.active === "all" ? {} : { active: query.active === "true" }),
      ...(query.q
        ? {
            OR: [
              { name: { contains: query.q, mode: "insensitive" as const } },
              { email: { contains: query.q, mode: "insensitive" as const } },
            ],
          }
        : {}),
    };

    const [total, users] = await Promise.all([
      prisma.user.count({ where }),
      prisma.user.findMany({
        where,
        orderBy: [{ active: "desc" }, { name: "asc" }],
        skip,
        take,
        select: {
          id: true,
          name: true,
          email: true,
          role: true,
          companyId: true,
          active: true,
          createdAt: true,
        },
      }),
    ]);

    res.json({ data: users, meta: { total, page, pageSize } });
  }),
);

usersRouter.post(
  "/",
  requireRole("ADMIN"),
  asyncHandler(async (req, res) => {
    const auth = req.auth!;
    const input = parse(createUserSchema, req.body);

    const existing = await prisma.user.findUnique({
      where: { companyId_email: { companyId: auth.companyId, email: input.email } },
    });
    if (existing) throw conflict("Já existe um usuário com este e-mail.", "EMAIL_EM_USO");

    const passwordHash = await bcrypt.hash(input.password, 10);

    const user = await prisma.$transaction(async (tx) => {
      const created = await tx.user.create({
        data: {
          companyId: auth.companyId,
          name: input.name,
          email: input.email,
          passwordHash,
          role: input.role,
        },
      });
      await recordAudit(tx, {
        companyId: auth.companyId,
        userId: auth.userId,
        action: "USUARIO_CRIADO",
        entity: "USER",
        entityId: created.id,
        metadata: { name: created.name, email: created.email, role: created.role },
        ip: clientIp(req),
      });
      return created;
    });

    res.status(201).json({ data: publicUser(user) });
  }),
);

usersRouter.patch(
  "/:id",
  requireRole("ADMIN"),
  asyncHandler(async (req, res) => {
    const auth = req.auth!;
    const id = routeParam(req.params, "id");
    const input = parse(updateUserSchema, req.body);
    const target = await prisma.user.findFirst({
      where: { id, companyId: auth.companyId },
    });
    if (!target) throw notFound("Usuário não encontrado.");

    if (target.id === auth.userId && input.active === false) {
      throw badRequest("Você não pode desativar o próprio usuário.", "ACAO_INVALIDA");
    }
    if (target.id === auth.userId && input.role && input.role !== target.role) {
      throw badRequest("Você não pode alterar o próprio cargo.", "ACAO_INVALIDA");
    }

    const removingAdmin =
      target.role === "ADMIN" &&
      ((input.role && input.role !== "ADMIN") || input.active === false);
    if (removingAdmin) {
      const activeAdmins = await prisma.user.count({
        where: { companyId: auth.companyId, role: "ADMIN", active: true },
      });
      if (activeAdmins <= 1) {
        throw badRequest(
          "A empresa precisa ter ao menos um administrador ativo.",
          "ULTIMO_ADMIN",
        );
      }
    }

    const passwordHash = input.password ? await bcrypt.hash(input.password, 10) : undefined;

    const user = await prisma.$transaction(async (tx) => {
      const updated = await tx.user.update({
        where: { id: target.id },
        data: {
          ...(input.name ? { name: input.name } : {}),
          ...(input.role ? { role: input.role } : {}),
          ...(input.active === undefined ? {} : { active: input.active }),
          ...(passwordHash ? { passwordHash } : {}),
        },
      });
      if (input.active === false || passwordHash) {
        await tx.refreshToken.updateMany({
          where: { userId: target.id, revokedAt: null },
          data: { revokedAt: new Date() },
        });
      }
      await recordAudit(tx, {
        companyId: auth.companyId,
        userId: auth.userId,
        action: "USUARIO_ATUALIZADO",
        entity: "USER",
        entityId: updated.id,
        metadata: {
          name: updated.name,
          role: updated.role,
          active: updated.active,
          senhaRedefinida: Boolean(passwordHash),
        },
        ip: clientIp(req),
      });
      return updated;
    });

    res.json({ data: publicUser(user) });
  }),
);
