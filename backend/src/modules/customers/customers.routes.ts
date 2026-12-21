import { Router } from "express";
import { prisma } from "../../lib/prisma.js";
import { asyncHandler } from "../../lib/http.js";
import { pagination, parse } from "../../lib/validation.js";
import { badRequest, conflict, notFound } from "../../lib/errors.js";
import { routeParam } from "../../lib/route-param.js";
import { requireRole } from "../../middleware/auth.js";
import { recordAudit, clientIp } from "../../services/audit.js";
import {
  createCustomerSchema,
  listCustomersQuerySchema,
  updateCustomerSchema,
} from "./customers.schemas.js";

export const customersRouter = Router();

customersRouter.use(requireRole("ADMIN", "GERENTE", "VENDEDOR"));

function normalizeDocument(value: string | null | undefined): string | null | undefined {
  if (value === undefined) return undefined;
  if (value === null) return null;
  const digits = value.replace(/\D/g, "");
  if (digits.length === 0) return null;
  if (digits.length !== 11 && digits.length !== 14) {
    throw badRequest("CPF/CNPJ deve ter 11 ou 14 dÃ­gitos.", "DOCUMENTO_INVALIDO");
  }
  return digits;
}

customersRouter.get(
  "/",
  asyncHandler(async (req, res) => {
    const auth = req.auth!;
    const query = parse(listCustomersQuerySchema, req.query);
    const { skip, take, page, pageSize } = pagination(query.page, query.pageSize);

    const where = {
      companyId: auth.companyId,
      ...(query.active === "all" ? {} : { active: query.active === "true" }),
      ...(query.q
        ? {
            OR: [
              { name: { contains: query.q, mode: "insensitive" as const } },
              { document: { contains: query.q.replace(/\D/g, "") } },
              { phone: { contains: query.q, mode: "insensitive" as const } },
            ],
          }
        : {}),
    };

    const [total, customers] = await Promise.all([
      prisma.customer.count({ where }),
      prisma.customer.findMany({
        where,
        orderBy: [{ active: "desc" }, { name: "asc" }],
        skip,
        take,
      }),
    ]);

    const balances =
      customers.length > 0
        ? await prisma.accountReceivable.groupBy({
            by: ["customerId"],
            where: {
              companyId: auth.companyId,
              customerId: { in: customers.map((customer) => customer.id) },
              status: { in: ["EM_ABERTO", "PARCIAL", "ATRASADA"] },
            },
            _sum: { amountCents: true, paidCents: true },
          })
        : [];
    const balanceMap = new Map(
      balances.map((row) => [
        row.customerId,
        Math.max(0, (row._sum.amountCents ?? 0) - (row._sum.paidCents ?? 0)),
      ]),
    );

    res.json({
      data: customers.map((customer) => {
        const openBalanceCents = balanceMap.get(customer.id) ?? 0;
        return {
          ...customer,
          openBalanceCents,
          availableCreditCents:
            customer.creditLimitCents === null
              ? null
              : Math.max(0, customer.creditLimitCents - openBalanceCents),
        };
      }),
      meta: { total, page, pageSize },
    });
  }),
);

customersRouter.post(
  "/",
  asyncHandler(async (req, res) => {
    const auth = req.auth!;
    const input = parse(createCustomerSchema, req.body);
    const document = normalizeDocument(input.document) ?? null;

    if (document) {
      const duplicate = await prisma.customer.findFirst({
        where: { companyId: auth.companyId, document },
      });
      if (duplicate) throw conflict("JÃ¡ existe um cliente com este CPF/CNPJ.", "CLIENTE_DUPLICADO");
    }

    const customer = await prisma.$transaction(async (tx) => {
      const created = await tx.customer.create({
        data: {
          companyId: auth.companyId,
          name: input.name,
          document,
          phone: input.phone ?? null,
          email: input.email || null,
          creditLimitCents: input.creditLimitCents ?? null,
        },
      });
      await recordAudit(tx, {
        companyId: auth.companyId,
        userId: auth.userId,
        action: "CLIENTE_CRIADO",
        entity: "CUSTOMER",
        entityId: created.id,
        metadata: { name: created.name, document: created.document },
        ip: clientIp(req),
      });
      return created;
    });

    res.status(201).json({ data: customer });
  }),
);

customersRouter.get(
  "/stats",
  asyncHandler(async (req, res) => {
    const auth = req.auth!;
    const [totalActive, withCreditLimit, openAggregate, overdueCount] = await Promise.all([
      prisma.customer.count({ where: { companyId: auth.companyId, active: true } }),
      prisma.customer.count({
        where: { companyId: auth.companyId, active: true, creditLimitCents: { not: null } },
      }),
      prisma.accountReceivable.aggregate({
        where: {
          companyId: auth.companyId,
          status: { in: ["EM_ABERTO", "PARCIAL", "ATRASADA"] },
        },
        _sum: { amountCents: true, paidCents: true },
      }),
      prisma.accountReceivable.count({
        where: { companyId: auth.companyId, status: "ATRASADA" },
      }),
    ]);

    res.json({
      data: {
        totalActive,
        withCreditLimit,
        openBalanceCents: Math.max(
          0,
          (openAggregate._sum.amountCents ?? 0) - (openAggregate._sum.paidCents ?? 0),
        ),
        overdueCount,
      },
    });
  }),
);

customersRouter.get(
  "/:id",
  asyncHandler(async (req, res) => {
    const auth = req.auth!;
    const id = routeParam(req.params, "id");

    const customer = await prisma.customer.findFirst({
      where: { id, companyId: auth.companyId },
      include: {
        sales: {
          orderBy: { createdAt: "desc" },
          take: 20,
          select: {
            id: true,
            number: true,
            status: true,
            totalCents: true,
            createdAt: true,
            payments: { select: { method: true, amountCents: true } },
          },
        },
        receivables: {
          orderBy: { dueDate: "desc" },
          take: 20,
          select: {
            id: true,
            amountCents: true,
            paidCents: true,
            dueDate: true,
            status: true,
            paidAt: true,
            canceledAt: true,
            paymentMethod: true,
            installments: true,
            sale: {
              select: { id: true, number: true, totalCents: true, createdAt: true },
            },
            payments: {
              orderBy: { createdAt: "asc" },
              select: {
                id: true,
                receiptNumber: true,
                amountCents: true,
                method: true,
                note: true,
                createdAt: true,
                user: { select: { id: true, name: true } },
              },
            },
          },
        },
      },
    });
    if (!customer) throw notFound("Cliente nÃ£o encontrado.");

    const [salesAggregate, openAggregate] = await Promise.all([
      prisma.sale.aggregate({
        where: {
          companyId: auth.companyId,
          customerId: customer.id,
          status: "CONCLUIDA",
        },
        _count: { _all: true },
        _sum: { totalCents: true },
        _max: { createdAt: true },
      }),
      prisma.accountReceivable.aggregate({
        where: {
          companyId: auth.companyId,
          customerId: customer.id,
          status: { in: ["EM_ABERTO", "PARCIAL", "ATRASADA"] },
        },
        _sum: { amountCents: true, paidCents: true },
      }),
    ]);

    const openBalanceCents = Math.max(
      0,
      (openAggregate._sum.amountCents ?? 0) - (openAggregate._sum.paidCents ?? 0),
    );
    res.json({
      data: {
        ...customer,
        openBalanceCents,
        availableCreditCents:
          customer.creditLimitCents === null
            ? null
            : Math.max(0, customer.creditLimitCents - openBalanceCents),
        stats: {
          salesCount: salesAggregate._count._all,
          totalPurchasedCents: salesAggregate._sum.totalCents ?? 0,
          lastPurchaseAt: salesAggregate._max.createdAt,
          openBalanceCents,
        },
      },
    });
  }),
);

customersRouter.patch(
  "/:id",
  asyncHandler(async (req, res) => {
    const auth = req.auth!;
    const id = routeParam(req.params, "id");
    const input = parse(updateCustomerSchema, req.body);
    const target = await prisma.customer.findFirst({
      where: { id, companyId: auth.companyId },
    });
    if (!target) throw notFound("Cliente nÃ£o encontrado.");

    const document = normalizeDocument(input.document);
    if (document) {
      const duplicate = await prisma.customer.findFirst({
        where: { companyId: auth.companyId, document, id: { not: target.id } },
      });
      if (duplicate) throw conflict("JÃ¡ existe um cliente com este CPF/CNPJ.", "CLIENTE_DUPLICADO");
    }

    const customer = await prisma.$transaction(async (tx) => {
      const updated = await tx.customer.update({
        where: { id: target.id },
        data: {
          ...(input.name !== undefined ? { name: input.name } : {}),
          ...(document !== undefined ? { document } : {}),
          ...(input.phone !== undefined ? { phone: input.phone } : {}),
          ...(input.email !== undefined ? { email: input.email || null } : {}),
          ...(input.creditLimitCents !== undefined
            ? { creditLimitCents: input.creditLimitCents }
            : {}),
          ...(input.active !== undefined ? { active: input.active } : {}),
        },
      });
      await recordAudit(tx, {
        companyId: auth.companyId,
        userId: auth.userId,
        action: "CLIENTE_ATUALIZADO",
        entity: "CUSTOMER",
        entityId: updated.id,
        metadata: { name: updated.name, creditLimitCents: updated.creditLimitCents },
        ip: clientIp(req),
      });
      return updated;
    });

    res.json({ data: customer });
  }),
);
