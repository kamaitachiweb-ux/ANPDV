import { Router } from "express";
import { prisma } from "../../lib/prisma.js";
import { asyncHandler } from "../../lib/http.js";
import { pagination, parse } from "../../lib/validation.js";
import { badRequest, conflict, notFound } from "../../lib/errors.js";
import { routeParam } from "../../lib/route-param.js";
import { requireRole } from "../../middleware/auth.js";
import { recordAudit, clientIp } from "../../services/audit.js";
import {
  createSupplierSchema,
  listSuppliersQuerySchema,
  updateSupplierSchema,
} from "./suppliers.schemas.js";

export const suppliersRouter = Router();

const writeRoles = requireRole("ADMIN", "GERENTE", "ESTOQUE");

function normalizeDocument(value: string | null | undefined): string | null | undefined {
  if (value === undefined) return undefined;
  if (value === null) return null;
  const digits = value.replace(/\D/g, "");
  if (digits.length === 0) return null;
  if (digits.length !== 11 && digits.length !== 14) {
    throw badRequest("CNPJ/CPF deve ter 11 ou 14 dígitos.", "DOCUMENTO_INVALIDO");
  }
  return digits;
}

function supplierData(input: {
  name?: string;
  document?: string | null;
  phone?: string | null;
  email?: string | null;
  notes?: string | null;
  active?: boolean;
}) {
  return {
    ...(input.name !== undefined ? { name: input.name } : {}),
    ...(input.document !== undefined ? { document: input.document } : {}),
    ...(input.phone !== undefined ? { phone: input.phone } : {}),
    ...(input.email !== undefined ? { email: input.email || null } : {}),
    ...(input.notes !== undefined ? { notes: input.notes } : {}),
    ...(input.active !== undefined ? { active: input.active } : {}),
  };
}

suppliersRouter.get(
  "/",
  asyncHandler(async (req, res) => {
    const auth = req.auth!;
    const query = parse(listSuppliersQuerySchema, req.query);
    const { skip, take, page, pageSize } = pagination(query.page, query.pageSize);

    const where = {
      companyId: auth.companyId,
      ...(query.active === "all" ? {} : { active: query.active === "true" }),
      ...(query.q
        ? {
            OR: [
              { name: { contains: query.q, mode: "insensitive" as const } },
              { document: { contains: query.q.replace(/\D/g, "") } },
              { email: { contains: query.q, mode: "insensitive" as const } },
            ],
          }
        : {}),
    };

    const [total, suppliers] = await Promise.all([
      prisma.supplier.count({ where }),
      prisma.supplier.findMany({
        where,
        orderBy: [{ active: "desc" }, { name: "asc" }],
        skip,
        take,
        include: { _count: { select: { purchases: true } } },
      }),
    ]);

    res.json({ data: suppliers, meta: { total, page, pageSize } });
  }),
);

suppliersRouter.get(
  "/:id",
  asyncHandler(async (req, res) => {
    const auth = req.auth!;
    const id = routeParam(req.params, "id");
    const supplier = await prisma.supplier.findFirst({
      where: { id, companyId: auth.companyId },
      include: { _count: { select: { purchases: true } } },
    });
    if (!supplier) throw notFound("Fornecedor não encontrado.");
    res.json({ data: supplier });
  }),
);

suppliersRouter.post(
  "/",
  writeRoles,
  asyncHandler(async (req, res) => {
    const auth = req.auth!;
    const input = parse(createSupplierSchema, req.body);
    const document = normalizeDocument(input.document) ?? null;

    if (document) {
      const duplicate = await prisma.supplier.findFirst({
        where: { companyId: auth.companyId, document },
      });
      if (duplicate) {
        throw conflict("Já existe um fornecedor com este CNPJ/CPF.", "FORNECEDOR_DUPLICADO");
      }
    }

    const supplier = await prisma.$transaction(async (tx) => {
      const created = await tx.supplier.create({
        data: {
          companyId: auth.companyId,
          name: input.name,
          document,
          phone: input.phone ?? null,
          email: input.email || null,
          notes: input.notes ?? null,
        },
      });
      await recordAudit(tx, {
        companyId: auth.companyId,
        userId: auth.userId,
        action: "FORNECEDOR_CRIADO",
        entity: "SUPPLIER",
        entityId: created.id,
        metadata: { name: created.name, document: created.document },
        ip: clientIp(req),
      });
      return created;
    });

    res.status(201).json({ data: supplier });
  }),
);

suppliersRouter.patch(
  "/:id",
  writeRoles,
  asyncHandler(async (req, res) => {
    const auth = req.auth!;
    const id = routeParam(req.params, "id");
    const input = parse(updateSupplierSchema, req.body);
    const target = await prisma.supplier.findFirst({
      where: { id, companyId: auth.companyId },
    });
    if (!target) throw notFound("Fornecedor não encontrado.");

    const document = normalizeDocument(input.document);

    if (document) {
      const duplicate = await prisma.supplier.findFirst({
        where: { companyId: auth.companyId, document, id: { not: target.id } },
      });
      if (duplicate) {
        throw conflict("Já existe um fornecedor com este CNPJ/CPF.", "FORNECEDOR_DUPLICADO");
      }
    }

    const supplier = await prisma.$transaction(async (tx) => {
      const updated = await tx.supplier.update({
        where: { id: target.id },
        data: supplierData({ ...input, document }),
      });
      await recordAudit(tx, {
        companyId: auth.companyId,
        userId: auth.userId,
        action: "FORNECEDOR_ATUALIZADO",
        entity: "SUPPLIER",
        entityId: updated.id,
        metadata: { ...input, document },
        ip: clientIp(req),
      });
      return updated;
    });

    res.json({ data: supplier });
  }),
);

suppliersRouter.delete(
  "/:id",
  writeRoles,
  asyncHandler(async (req, res) => {
    const auth = req.auth!;
    const id = routeParam(req.params, "id");
    const target = await prisma.supplier.findFirst({
      where: { id, companyId: auth.companyId },
      include: { _count: { select: { purchases: true } } },
    });
    if (!target) throw notFound("Fornecedor não encontrado.");

    const supplier = await prisma.$transaction(async (tx) => {
      const updated = await tx.supplier.update({
        where: { id: target.id },
        data: { active: false },
      });
      await recordAudit(tx, {
        companyId: auth.companyId,
        userId: auth.userId,
        action: "FORNECEDOR_INATIVADO",
        entity: "SUPPLIER",
        entityId: target.id,
        metadata: { name: target.name, purchases: target._count.purchases },
        ip: clientIp(req),
      });
      return updated;
    });

    res.json({ data: supplier });
  }),
);
