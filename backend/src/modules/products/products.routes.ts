import { Router } from "express";
import { prisma } from "../../lib/prisma.js";
import { asyncHandler } from "../../lib/http.js";
import { pagination, parse } from "../../lib/validation.js";
import { ApiError, badRequest, conflict, notFound } from "../../lib/errors.js";
import { routeParam } from "../../lib/route-param.js";
import { requireRole } from "../../middleware/auth.js";
import { recordAudit, clientIp } from "../../services/audit.js";
import { roundQuantity, toQuantity } from "../../services/stock.js";
import {
  createProductSchema,
  importProductsSchema,
  listProductsQuerySchema,
  lookupProductQuerySchema,
  stockMovementSchema,
  updateProductSchema,
} from "./products.schemas.js";

export const productsRouter = Router();

const writeRoles = requireRole("ADMIN", "GERENTE", "ESTOQUE");

function normalizeBarcode(value: string | null | undefined): string | null | undefined {
  if (value === undefined) return undefined;
  if (value === null) return null;
  const trimmed = value.trim();
  return trimmed.length === 0 ? null : trimmed;
}

productsRouter.get(
  "/",
  asyncHandler(async (req, res) => {
    const auth = req.auth!;
    const query = parse(listProductsQuerySchema, req.query);
    const { skip, take, page, pageSize } = pagination(query.page, query.pageSize);

    const where = {
      companyId: auth.companyId,
      ...(query.active === "all" ? {} : { active: query.active === "true" }),
      ...(query.lowStock === "true"
        ? { stock: { lte: prisma.product.fields.minStock } }
        : {}),
      ...(query.q
        ? {
            OR: [
              { name: { contains: query.q, mode: "insensitive" as const } },
              { sku: { contains: query.q, mode: "insensitive" as const } },
              { barcode: { contains: query.q, mode: "insensitive" as const } },
              { category: { contains: query.q, mode: "insensitive" as const } },
            ],
          }
        : {}),
    };

    const [total, products] = await Promise.all([
      prisma.product.count({ where }),
      prisma.product.findMany({
        where,
        orderBy: [{ active: "desc" }, { name: "asc" }],
        skip,
        take,
      }),
    ]);

    res.json({ data: products, meta: { total, page, pageSize } });
  }),
);

productsRouter.get(
  "/lookup",
  asyncHandler(async (req, res) => {
    const auth = req.auth!;
    const { code } = parse(lookupProductQuerySchema, req.query);

    const product = await prisma.product.findFirst({
      where: {
        companyId: auth.companyId,
        active: true,
        OR: [{ barcode: code }, { sku: { equals: code, mode: "insensitive" } }],
      },
    });

    if (!product) throw notFound("Produto não encontrado para este código.", "PRODUTO_NAO_ENCONTRADO");
    res.json({ data: product });
  }),
);

productsRouter.post(
  "/import",
  writeRoles,
  asyncHandler(async (req, res) => {
    const auth = req.auth!;
    const input = parse(importProductsSchema, req.body);

    const errors: Array<{ row: number; sku: string; message: string }> = [];
    const seenSkus = new Set<string>();
    const seenBarcodes = new Set<string>();

    const normalizedRows = input.rows.map((row, index) => {
      const barcode = normalizeBarcode(row.barcode) ?? null;
      const sku = row.sku.trim();
      return { ...row, sku, barcode, rowNumber: index + 2 };
    });

    for (const row of normalizedRows) {
      const skuKey = row.sku.toLowerCase();
      if (seenSkus.has(skuKey)) {
        errors.push({ row: row.rowNumber, sku: row.sku, message: "SKU repetido na planilha." });
        continue;
      }
      seenSkus.add(skuKey);
      if (row.barcode) {
        const barcodeKey = row.barcode.toLowerCase();
        if (seenBarcodes.has(barcodeKey)) {
          errors.push({
            row: row.rowNumber,
            sku: row.sku,
            message: "Código de barras repetido na planilha.",
          });
          continue;
        }
        seenBarcodes.add(barcodeKey);
      }
    }

    const existing = await prisma.product.findMany({
      where: {
        companyId: auth.companyId,
        OR: [
          { sku: { in: normalizedRows.map((row) => row.sku) } },
          {
            barcode: {
              in: normalizedRows
                .map((row) => row.barcode)
                .filter((value): value is string => Boolean(value)),
            },
          },
        ],
      },
      select: { sku: true, barcode: true },
    });
    const existingSkus = new Set(existing.map((product) => product.sku.toLowerCase()));
    const existingBarcodes = new Set(
      existing
        .map((product) => product.barcode?.toLowerCase())
        .filter((value): value is string => Boolean(value)),
    );

    const validRows = normalizedRows.filter((row) => {
      if (errors.some((error) => error.row === row.rowNumber)) return false;
      if (existingSkus.has(row.sku.toLowerCase())) {
        errors.push({ row: row.rowNumber, sku: row.sku, message: "SKU já cadastrado." });
        return false;
      }
      if (row.barcode && existingBarcodes.has(row.barcode.toLowerCase())) {
        errors.push({
          row: row.rowNumber,
          sku: row.sku,
          message: "Código de barras já cadastrado.",
        });
        return false;
      }
      return true;
    });

    const created = await prisma.$transaction(async (tx) => {
      const result = [];
      for (const row of validRows) {
        const product = await tx.product.create({
          data: {
            companyId: auth.companyId,
            name: row.name,
            sku: row.sku,
            barcode: row.barcode,
            category: row.category ?? null,
            unit: row.unit,
            priceCents: row.priceCents,
            costCents: row.costCents,
            lastCostCents: row.costCents,
            stock: row.stock,
            minStock: row.minStock,
          },
        });

        if (row.stock > 0) {
          await tx.stockMovement.create({
            data: {
              companyId: auth.companyId,
              productId: product.id,
              userId: auth.userId,
              type: "ENTRADA",
              quantity: row.stock,
              previousStock: 0,
              newStock: row.stock,
              unitCostCents: row.costCents,
              totalCostCents: Math.round(row.stock * row.costCents),
              reason: "Importação CSV",
            },
          });
        }
        result.push(product);
      }

      await recordAudit(tx, {
        companyId: auth.companyId,
        userId: auth.userId,
        action: "PRODUTOS_IMPORTADOS",
        entity: "PRODUCT",
        metadata: {
          created: result.length,
          errors: errors.length,
          firstSku: result[0]?.sku ?? null,
        },
        ip: clientIp(req),
      });

      return result;
    });

    res.status(201).json({
      data: { created, errors },
      meta: { created: created.length, errors: errors.length },
    });
  }),
);

productsRouter.get(
  "/:id",
  asyncHandler(async (req, res) => {
    const auth = req.auth!;
    const id = routeParam(req.params, "id");
    const product = await prisma.product.findFirst({
      where: { id, companyId: auth.companyId },
      include: {
        stockMovements: {
          orderBy: { createdAt: "desc" },
          take: 30,
          include: { user: { select: { name: true } } },
        },
      },
    });
    if (!product) throw notFound("Produto não encontrado.");
    res.json({ data: product });
  }),
);

productsRouter.post(
  "/",
  writeRoles,
  asyncHandler(async (req, res) => {
    const auth = req.auth!;
    const input = parse(createProductSchema, req.body);
    const barcode = normalizeBarcode(input.barcode) ?? null;

    const duplicate = await prisma.product.findFirst({
      where: {
        companyId: auth.companyId,
        OR: [{ sku: input.sku }, ...(barcode ? [{ barcode }] : [])],
      },
    });
    if (duplicate) {
      throw conflict(
        duplicate.sku === input.sku
          ? "Já existe um produto com este código interno."
          : "Já existe um produto com este código de barras.",
        "PRODUTO_DUPLICADO",
      );
    }

    const product = await prisma.$transaction(async (tx) => {
      const created = await tx.product.create({
        data: {
          companyId: auth.companyId,
          name: input.name,
          sku: input.sku,
          barcode,
          category: input.category ?? null,
          description: input.description ?? null,
          unit: input.unit,
          priceCents: input.priceCents,
          costCents: input.costCents,
          lastCostCents: input.costCents,
          stock: input.stock,
          minStock: input.minStock,
          active: input.active,
        },
      });

      if (toQuantity(created.stock) > 0) {
        const stockQuantity = toQuantity(created.stock);
        await tx.stockMovement.create({
          data: {
            companyId: auth.companyId,
            productId: created.id,
            userId: auth.userId,
            type: "ENTRADA",
            quantity: stockQuantity,
            previousStock: 0,
            newStock: stockQuantity,
            unitCostCents: created.costCents,
            totalCostCents: Math.round(stockQuantity * created.costCents),
            reason: "Estoque inicial do cadastro",
          },
        });
      }

      await recordAudit(tx, {
        companyId: auth.companyId,
        userId: auth.userId,
        action: "PRODUTO_CRIADO",
        entity: "PRODUCT",
        entityId: created.id,
        metadata: { name: created.name, sku: created.sku, priceCents: created.priceCents },
        ip: clientIp(req),
      });

      return created;
    });

    res.status(201).json({ data: product });
  }),
);

productsRouter.patch(
  "/:id",
  writeRoles,
  asyncHandler(async (req, res) => {
    const auth = req.auth!;
    const id = routeParam(req.params, "id");
    const input = parse(updateProductSchema, req.body);
    const target = await prisma.product.findFirst({
      where: { id, companyId: auth.companyId },
    });
    if (!target) throw notFound("Produto não encontrado.");

    const barcode = normalizeBarcode(input.barcode);

    const product = await prisma.$transaction(async (tx) => {
      const updated = await tx.product.update({
        where: { id: target.id },
        data: {
          ...(input.name !== undefined ? { name: input.name } : {}),
          ...(input.sku !== undefined ? { sku: input.sku } : {}),
          ...(barcode !== undefined ? { barcode } : {}),
          ...(input.category !== undefined ? { category: input.category } : {}),
          ...(input.description !== undefined ? { description: input.description } : {}),
          ...(input.unit !== undefined ? { unit: input.unit } : {}),
          ...(input.priceCents !== undefined ? { priceCents: input.priceCents } : {}),
          ...(input.costCents !== undefined
            ? { costCents: input.costCents, lastCostCents: input.costCents }
            : {}),
          ...(input.minStock !== undefined ? { minStock: input.minStock } : {}),
          ...(input.active !== undefined ? { active: input.active } : {}),
        },
      });
      await recordAudit(tx, {
        companyId: auth.companyId,
        userId: auth.userId,
        action: "PRODUTO_ATUALIZADO",
        entity: "PRODUCT",
        entityId: updated.id,
        metadata: { ...input, before: { priceCents: target.priceCents, costCents: target.costCents } },
        ip: clientIp(req),
      });
      return updated;
    });

    res.json({ data: product });
  }),
);

productsRouter.post(
  "/:id/stock",
  writeRoles,
  asyncHandler(async (req, res) => {
    const auth = req.auth!;
    const id = routeParam(req.params, "id");
    const input = parse(stockMovementSchema, req.body);

    if (input.type === "AJUSTE" && input.quantity < 0) {
      throw badRequest("O estoque ajustado não pode ser negativo.");
    }

    const result = await prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM "Product" WHERE id = ${id} AND "companyId" = ${auth.companyId} FOR UPDATE`;
      const product = await tx.product.findFirst({
        where: { id, companyId: auth.companyId },
      });
      if (!product) throw notFound("Produto não encontrado.");

      const previousStock = toQuantity(product.stock);
      let newStock = previousStock;
      let movementQuantity = input.quantity;

      if (input.type === "ENTRADA") {
        if (input.quantity <= 0) throw badRequest("Quantidade deve ser maior que zero.");
        newStock = roundQuantity(previousStock + input.quantity);
      } else if (input.type === "SAIDA") {
        if (input.quantity <= 0) throw badRequest("Quantidade deve ser maior que zero.");
        newStock = roundQuantity(previousStock - input.quantity);
        movementQuantity = input.quantity;
        if (newStock < 0 && !auth.company.allowNegativeStock) {
          throw new ApiError(
            409,
            "ESTOQUE_INSUFICIENTE",
            `Estoque insuficiente. Disponível: ${previousStock}.`,
          );
        }
      } else {
        newStock = roundQuantity(input.quantity);
        movementQuantity = roundQuantity(newStock - previousStock);
      }

      const updated = await tx.product.update({
        where: { id: product.id },
        data: { stock: newStock },
      });

      await tx.stockMovement.create({
        data: {
          companyId: auth.companyId,
          productId: product.id,
          userId: auth.userId,
          type: input.type,
          quantity: movementQuantity,
          previousStock,
          newStock,
          unitCostCents: product.costCents,
          totalCostCents: Math.round(Math.abs(movementQuantity) * product.costCents),
          reason: input.reason,
        },
      });

      await recordAudit(tx, {
        companyId: auth.companyId,
        userId: auth.userId,
        action: "ESTOQUE_AJUSTADO",
        entity: "PRODUCT",
        entityId: product.id,
        metadata: {
          type: input.type,
          quantity: movementQuantity,
          previousStock,
          newStock,
          reason: input.reason,
        },
        ip: clientIp(req),
      });

      return updated;
    });

    res.json({ data: result });
  }),
);

productsRouter.delete(
  "/:id",
  writeRoles,
  asyncHandler(async (req, res) => {
    const auth = req.auth!;
    const id = routeParam(req.params, "id");
    const target = await prisma.product.findFirst({
      where: { id, companyId: auth.companyId },
    });
    if (!target) throw notFound("Produto não encontrado.");

    const product = await prisma.$transaction(async (tx) => {
      const updated = await tx.product.update({
        where: { id: target.id },
        data: { active: false },
      });
      await recordAudit(tx, {
        companyId: auth.companyId,
        userId: auth.userId,
        action: "PRODUTO_DESATIVADO",
        entity: "PRODUCT",
        entityId: target.id,
        metadata: { name: target.name },
        ip: clientIp(req),
      });
      return updated;
    });

    res.json({ data: product });
  }),
);
