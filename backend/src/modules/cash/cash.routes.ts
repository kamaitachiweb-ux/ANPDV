import { Router } from "express";
import { prisma } from "../../lib/prisma.js";
import { asyncHandler } from "../../lib/http.js";
import { pagination, parse } from "../../lib/validation.js";
import { conflict, notFound } from "../../lib/errors.js";
import { routeParam } from "../../lib/route-param.js";
import { recordAudit, clientIp } from "../../services/audit.js";
import { requireRole } from "../../middleware/auth.js";
import {
  cashMovementSchema,
  closeCashSchema,
  listCashSessionsQuerySchema,
  openCashSchema,
} from "./cash.schemas.js";
import {
  assertCanOperateSession,
  ensureSangriaAvailable,
  getCashSessionForUser,
  getCashSummary,
  getCurrentCash,
  listCashSessions,
  lockCashSession,
} from "./cash.service.js";

export const cashRouter = Router();

cashRouter.use(requireRole("ADMIN", "GERENTE", "VENDEDOR"));

cashRouter.get(
  "/current",
  asyncHandler(async (req, res) => {
    const auth = req.auth!;
    const current = await getCurrentCash(auth.companyId, auth.userId, prisma);
    res.json({ data: current });
  }),
);

cashRouter.get(
  "/",
  asyncHandler(async (req, res) => {
    const auth = req.auth!;
    const filters = parse(listCashSessionsQuerySchema, req.query);
    const { skip, take, page, pageSize } = pagination(filters.page, filters.pageSize);
    const result = await listCashSessions(prisma, {
      companyId: auth.companyId,
      role: auth.role,
      userId: auth.userId,
      filters: { ...filters, skip, take },
    });
    res.json({ data: result.sessions, meta: { total: result.total, page, pageSize } });
  }),
);

cashRouter.post(
  "/open",
  asyncHandler(async (req, res) => {
    const auth = req.auth!;
    const input = parse(openCashSchema, req.body);

    try {
      const result = await prisma.$transaction(async (tx) => {
        const existing = await tx.cashSession.findFirst({
          where: { companyId: auth.companyId, userId: auth.userId, status: "ABERTO" },
        });
        if (existing) {
          throw conflict(
            "Você já possui um caixa aberto. Feche-o antes de abrir outro.",
            "CAIXA_JA_ABERTO",
          );
        }
        await tx.$queryRaw`SELECT id FROM "User" WHERE id = ${auth.userId} FOR UPDATE`;

        const session = await tx.cashSession.create({
          data: {
            companyId: auth.companyId,
            userId: auth.userId,
            openingAmountCents: input.openingAmountCents,
          },
        });

        await recordAudit(tx, {
          companyId: auth.companyId,
          userId: auth.userId,
          action: "CAIXA_ABERTO",
          entity: "CASH_SESSION",
          entityId: session.id,
          metadata: { openingAmountCents: session.openingAmountCents },
          ip: clientIp(req),
        });

        return getCashSummary(tx, session);
      });

      res.status(201).json({ data: result });
    } catch (error) {
      if ((error as { code?: string })?.code === "P2002") {
        throw conflict("Você já possui um caixa aberto.", "CAIXA_JA_ABERTO");
      }
      throw error;
    }
  }),
);

cashRouter.get(
  "/:id",
  asyncHandler(async (req, res) => {
    const auth = req.auth!;
    const id = routeParam(req.params, "id");
    const detail = await getCashSessionForUser(prisma, {
      id,
      companyId: auth.companyId,
      userId: auth.userId,
      role: auth.role,
    });
    res.json({ data: detail });
  }),
);

cashRouter.post(
  "/:id/movements",
  asyncHandler(async (req, res) => {
    const auth = req.auth!;
    const id = routeParam(req.params, "id");
    const input = parse(cashMovementSchema, req.body);

    const detail = await prisma.$transaction(async (tx) => {
      const session = await lockCashSession(tx, id, auth.companyId);
      assertCanOperateSession(session, auth.userId, auth.role, "movement");

      const current = await getCashSummary(tx, session);
      if (input.type === "SANGRIA") {
        ensureSangriaAvailable(current.totals.expectedCashCents, input.amountCents);
      }

      await tx.cashMovement.create({
        data: {
          companyId: auth.companyId,
          cashSessionId: session.id,
          userId: auth.userId,
          type: input.type,
          amountCents: input.type === "SANGRIA" ? -input.amountCents : input.amountCents,
          reason: input.reason,
        },
      });

      await recordAudit(tx, {
        companyId: auth.companyId,
        userId: auth.userId,
        action: input.type === "SANGRIA" ? "CAIXA_SANGRIA" : "CAIXA_REFORCO",
        entity: "CASH_SESSION",
        entityId: session.id,
        metadata: { amountCents: input.amountCents, reason: input.reason },
        ip: clientIp(req),
      });

      return getCashSummary(tx, session);
    });

    res.status(201).json({ data: detail });
  }),
);

cashRouter.post(
  "/:id/close",
  asyncHandler(async (req, res) => {
    const auth = req.auth!;
    const id = routeParam(req.params, "id");
    const input = parse(closeCashSchema, req.body);

    const detail = await prisma.$transaction(async (tx) => {
      const session = await lockCashSession(tx, id, auth.companyId);
      assertCanOperateSession(session, auth.userId, auth.role, "close");

      const before = await getCashSummary(tx, session);
      const expectedCashCents = before.totals.expectedCashCents;
      const differenceCents = input.countedCashCents - expectedCashCents;
      const closedAt = new Date();
      const closingSnapshot = {
        payments: before.payments,
        totals: {
          ...before.totals,
          expectedCashCents,
          countedCashCents: input.countedCashCents,
          differenceCents,
        },
      };

      await tx.cashSession.update({
        where: { id: session.id },
        data: {
          status: "FECHADO",
          closedAt,
          expectedCashCents,
          countedCashCents: input.countedCashCents,
          differenceCents,
          closingNotes: input.notes ?? null,
          closingSnapshot,
        },
      });

      await recordAudit(tx, {
        companyId: auth.companyId,
        userId: auth.userId,
        action: "CAIXA_FECHADO",
        entity: "CASH_SESSION",
        entityId: session.id,
        metadata: {
          openingAmountCents: session.openingAmountCents,
          expectedCashCents,
          countedCashCents: input.countedCashCents,
          differenceCents,
          salesTotalCents: before.totals.salesTotalCents,
        },
        ip: clientIp(req),
      });

      return getCashSessionForUser(tx, {
        id: session.id,
        companyId: auth.companyId,
        userId: auth.userId,
        role: auth.role,
      });
    });

    res.json({ data: detail });
  }),
);
