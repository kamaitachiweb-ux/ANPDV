import { afterAll, beforeAll, describe, expect, it } from "vitest";
import request from "supertest";
import type { Express } from "express";
import bcrypt from "bcryptjs";
import { Client } from "pg";
import fs from "node:fs/promises";
import path from "node:path";
import {
  backendRoot,
  clusterInitialized,
  createEmbeddedPostgres,
  isDatabaseUp,
  type EmbeddedDbConfig,
} from "../scripts/pg-utils.js";
import { createApp } from "../src/app.js";
import { prisma } from "../src/lib/prisma.js";
import { toQuantity } from "../src/services/stock.js";
import type EmbeddedPostgres from "embedded-postgres";

const DB_PORT = 55432;
const DB_NAME = "erp_test";
const dbConfig: EmbeddedDbConfig = {
  databaseDir: path.join(backendRoot, ".pgdata-test"),
  port: DB_PORT,
  databaseName: DB_NAME,
  persistent: true,
};

let pg: EmbeddedPostgres | null = null;
let app: Express;

let companyA: { id: string; slug: string };
let companyB: { id: string; slug: string };
let productRice: { id: string; stock: number };
let productBeans: { id: string; stock: number };
let productB: { id: string };

let sellerToken: string;
let managerToken: string;
let adminToken: string;
let companyBToken: string;
let stockToken: string;

let sellerSessionId: string;
let managerSessionId: string;
let cashSaleId: string;
let cashSaleTotal = 0;
let managerSaleId: string;
let purchaseProductId: string;
let purchaseSupplierId: string;
let purchaseId: string;
let blockedCancelPurchaseId: string;

const sellerEmail = "vendedor@teste.com";
const managerEmail = "gerente@teste.com";
const adminEmail = "admin@teste.com";
const stockEmail = "estoque@teste.com";
const password = "senha12345";

async function applyMigrations() {
  const client = new Client({
    host: "127.0.0.1",
    port: DB_PORT,
    user: "postgres",
    password: "postgres",
    database: DB_NAME,
  });
  await client.connect();
  const migrationsRoot = path.join(backendRoot, "prisma", "migrations");
  const dirs = (await fs.readdir(migrationsRoot, { withFileTypes: true }))
    .filter((entry) => entry.isDirectory())
    .map((entry) => entry.name)
    .sort();

  for (const dir of dirs) {
    const sql = await fs.readFile(path.join(migrationsRoot, dir, "migration.sql"), "utf8");
    await client.query(sql);
  }
  await client.end();
}

async function waitForDatabase(timeoutMs = 30_000) {
  const started = Date.now();
  while (Date.now() - started < timeoutMs) {
    if (await isDatabaseUp(DB_PORT)) return;
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
  throw new Error(`PostgreSQL de teste não ficou pronto na porta ${DB_PORT}.`);
}

async function resetDatabase() {
  const admin = new Client({
    host: "127.0.0.1",
    port: DB_PORT,
    user: "postgres",
    password: "postgres",
    database: "postgres",
  });
  await admin.connect();
  await admin.query(`DROP DATABASE IF EXISTS "${DB_NAME}" WITH (FORCE)`);
  await admin.query(`CREATE DATABASE "${DB_NAME}"`);
  await admin.end();
  await applyMigrations();
}

async function login(companySlug: string, email: string) {
  const response = await request(app)
    .post("/api/auth/login")
    .send({ companySlug, email, password });
  expect(response.status, JSON.stringify(response.body)).toBe(200);
  return response.body.data.accessToken as string;
}

function bearer(token: string) {
  return { Authorization: `Bearer ${token}` };
}

beforeAll(async () => {
  if (!(await isDatabaseUp(DB_PORT))) {
    pg = createEmbeddedPostgres(dbConfig);
    if (!clusterInitialized(dbConfig)) await pg.initialise();
    await pg.start();
  }
  await waitForDatabase();
  await resetDatabase();

  const passwordHash = await bcrypt.hash(password, 10);

  const createdA = await prisma.company.create({
    data: {
      name: "Empresa Teste A",
      slug: "empresa-teste",
      subscriptionStatus: "ACTIVE",
      allowNegativeStock: false,
      sellerMaxDiscountPercent: 5,
      managerMaxDiscountPercent: 20,
      adminMaxDiscountPercent: 100,
    },
  });
  companyA = { id: createdA.id, slug: createdA.slug };

  await prisma.user.createMany({
    data: [
      { companyId: companyA.id, name: "Admin Teste", email: adminEmail, passwordHash, role: "ADMIN" },
      { companyId: companyA.id, name: "Gerente Teste", email: managerEmail, passwordHash, role: "GERENTE" },
      { companyId: companyA.id, name: "Vendedor Teste", email: sellerEmail, passwordHash, role: "VENDEDOR" },
      { companyId: companyA.id, name: "Estoquista Teste", email: stockEmail, passwordHash, role: "ESTOQUE" },
    ],
  });

  const rice = await prisma.product.create({
    data: {
      companyId: companyA.id,
      name: "Arroz Teste",
      sku: "T-ARROZ",
      barcode: "1111111111111",
      priceCents: 1000,
      costCents: 600,
      stock: 10,
      minStock: 2,
    },
  });
  const beans = await prisma.product.create({
    data: {
      companyId: companyA.id,
      name: "Feijão Teste",
      sku: "T-FEIJAO",
      barcode: "2222222222222",
      priceCents: 500,
      costCents: 200,
      stock: 5,
      minStock: 1,
    },
  });
  productRice = { id: rice.id, stock: toQuantity(rice.stock) };
  productBeans = { id: beans.id, stock: toQuantity(beans.stock) };

  const purchaseProduct = await prisma.product.create({
    data: {
      companyId: companyA.id,
      name: "Produto de Compra",
      sku: "T-COMPRA",
      barcode: "3333333333333",
      priceCents: 1200,
      costCents: 500,
      lastCostCents: 500,
      stock: 10,
      minStock: 2,
    },
  });
  purchaseProductId = purchaseProduct.id;

  const createdB = await prisma.company.create({
    data: { name: "Empresa Teste B", slug: "empresa-b", subscriptionStatus: "ACTIVE" },
  });
  companyB = { id: createdB.id, slug: createdB.slug };
  await prisma.user.create({
    data: {
      companyId: companyB.id,
      name: "Admin B",
      email: "admin@empresa-b.com",
      passwordHash,
      role: "ADMIN",
    },
  });
  const otherProduct = await prisma.product.create({
    data: {
      companyId: companyB.id,
      name: "Produto da B",
      sku: "B-001",
      barcode: "9999999999999",
      priceCents: 777,
      costCents: 300,
      stock: 5,
    },
  });
  productB = { id: otherProduct.id };

  app = createApp();
  sellerToken = await login(companyA.slug, sellerEmail);
  managerToken = await login(companyA.slug, managerEmail);
  adminToken = await login(companyA.slug, adminEmail);
  stockToken = await login(companyA.slug, stockEmail);
  companyBToken = await login(companyB.slug, "admin@empresa-b.com");
});

afterAll(async () => {
  await prisma.$disconnect().catch(() => undefined);
  if (pg) {
    await Promise.race([
      pg.stop().catch(() => undefined),
      new Promise((resolve) => setTimeout(resolve, 10_000)),
    ]);
  }
});

describe("PDV, caixa e permissões (integração)", () => {
  it("autentica, renova token e isola empresas", async () => {
    const wrong = await request(app)
      .post("/api/auth/login")
      .send({ companySlug: companyA.slug, email: sellerEmail, password: "errada" });
    expect(wrong.status).toBe(401);

    const me = await request(app).get("/api/auth/me").set(bearer(sellerToken));
    expect(me.status).toBe(200);
    expect(me.body.data.user.role).toBe("VENDEDOR");
    expect(me.body.data.company.slug).toBe(companyA.slug);

    const noToken = await request(app).get("/api/products");
    expect(noToken.status).toBe(401);

    const agent = request.agent(app);
    const loginResponse = await agent
      .post("/api/auth/login")
      .send({ companySlug: companyA.slug, email: sellerEmail, password });
    expect(loginResponse.status).toBe(200);
    const refreshResponse = await agent.post("/api/auth/refresh").send({});
    expect(refreshResponse.status).toBe(200);
    expect(refreshResponse.body.data.accessToken).toBeTruthy();

    const crossTenant = await request(app)
      .get(`/api/products/${productB.id}`)
      .set(bearer(sellerToken));
    expect(crossTenant.status).toBe(404);

    const ownLookup = await request(app)
      .get("/api/products/lookup")
      .query({ code: "9999999999999" })
      .set(bearer(companyBToken));
    expect(ownLookup.status).toBe(200);

    const crossLookup = await request(app)
      .get("/api/products/lookup")
      .query({ code: "9999999999999" })
      .set(bearer(sellerToken));
    expect(crossLookup.status).toBe(404);
  });

  it("bloqueia venda sem caixa aberto", async () => {
    const response = await request(app)
      .post("/api/sales")
      .set(bearer(sellerToken))
      .send({
        items: [{ productId: productRice.id, quantity: 1 }],
        payments: [{ method: "DINHEIRO", amountCents: 1000, receivedCents: 1000 }],
      });
    expect(response.status).toBe(409);
    expect(response.body.error.code).toBe("CAIXA_NAO_ABERTO");
    expect(await prisma.sale.count({ where: { companyId: companyA.id } })).toBe(0);
  });

  it("abre um único caixa por operador", async () => {
    const opened = await request(app)
      .post("/api/cash-sessions/open")
      .set(bearer(sellerToken))
      .send({ openingAmountCents: 10_000 });
    expect(opened.status).toBe(201);
    sellerSessionId = opened.body.data.session.id;
    expect(opened.body.data.session.status).toBe("ABERTO");
    expect(opened.body.data.totals.expectedCashCents).toBe(10_000);

    const duplicated = await request(app)
      .post("/api/cash-sessions/open")
      .set(bearer(sellerToken))
      .send({ openingAmountCents: 5_000 });
    expect(duplicated.status).toBe(409);
    expect(duplicated.body.error.code).toBe("CAIXA_JA_ABERTO");

    const managerOpened = await request(app)
      .post("/api/cash-sessions/open")
      .set(bearer(managerToken))
      .send({ openingAmountCents: 5_000 });
    expect(managerOpened.status).toBe(201);
    managerSessionId = managerOpened.body.data.session.id;
  });

  it("registra reforço e sangria com limite do dinheiro em caixa", async () => {
    const reforco = await request(app)
      .post(`/api/cash-sessions/${sellerSessionId}/movements`)
      .set(bearer(sellerToken))
      .send({ type: "REFORCO", amountCents: 5_000, reason: "Troco adicional" });
    expect(reforco.status).toBe(201);
    expect(reforco.body.data.totals.expectedCashCents).toBe(15_000);
    expect(reforco.body.data.totals.reforcosCents).toBe(5_000);

    const sangria = await request(app)
      .post(`/api/cash-sessions/${sellerSessionId}/movements`)
      .set(bearer(sellerToken))
      .send({ type: "SANGRIA", amountCents: 1_000, reason: "Depósito parcial" });
    expect(sangria.status).toBe(201);
    expect(sangria.body.data.totals.expectedCashCents).toBe(14_000);
    expect(sangria.body.data.totals.sangriasCents).toBe(1_000);

    const above = await request(app)
      .post(`/api/cash-sessions/${sellerSessionId}/movements`)
      .set(bearer(sellerToken))
      .send({ type: "SANGRIA", amountCents: 20_000, reason: "Valor indevido" });
    expect(above.status).toBe(409);
    expect(above.body.error.code).toBe("SANGRIA_INSUFICIENTE");
  });

  it("vende em dinheiro, calcula troco e baixa o estoque", async () => {
    const response = await request(app)
      .post("/api/sales")
      .set(bearer(sellerToken))
      .send({
        items: [{ productId: productRice.id, quantity: 2 }],
        payments: [{ method: "DINHEIRO", amountCents: 2_000, receivedCents: 5_000 }],
      });

    expect(response.status, JSON.stringify(response.body)).toBe(201);
    cashSaleId = response.body.data.id;
    cashSaleTotal = response.body.data.totalCents;
    expect(cashSaleTotal).toBe(2_000);
    expect(response.body.data.changeCents).toBe(3_000);
    expect(response.body.data.number).toBe(1);
    expect(response.body.data.items[0].unitCostCents).toBe(600);
    expect(response.body.data.company.name).toBe("Empresa Teste A");

    const product = await prisma.product.findUniqueOrThrow({ where: { id: productRice.id } });
    expect(toQuantity(product.stock)).toBe(8);

    const cashMovement = await prisma.cashMovement.findFirst({
      where: { saleId: cashSaleId, type: "VENDA" },
    });
    expect(cashMovement?.amountCents).toBe(2_000);

    const current = await request(app)
      .get("/api/cash-sessions/current")
      .set(bearer(sellerToken));
    expect(current.status).toBe(200);
    expect(current.body.data.totals.expectedCashCents).toBe(16_000);
    expect(current.body.data.payments.DINHEIRO).toBe(2_000);
    expect(current.body.data.totals.salesCount).toBe(1);
  });

  it("aplica limite de desconto por cargo", async () => {
    const sellerAttempt = await request(app)
      .post("/api/sales")
      .set(bearer(sellerToken))
      .send({
        items: [{ productId: productBeans.id, quantity: 1 }],
        discount: { type: "PERCENT", value: 10 },
        payments: [{ method: "DINHEIRO", amountCents: 450, receivedCents: 450 }],
      });
    expect(sellerAttempt.status).toBe(403);
    expect(sellerAttempt.body.error.code).toBe("LIMITE_DESCONTO");

    const beans = await prisma.product.findUniqueOrThrow({ where: { id: productBeans.id } });
    expect(toQuantity(beans.stock)).toBe(5);

    const managerAttempt = await request(app)
      .post("/api/sales")
      .set(bearer(managerToken))
      .send({
        items: [{ productId: productRice.id, quantity: 1 }],
        discount: { type: "PERCENT", value: 10 },
        payments: [{ method: "PIX", amountCents: 900 }],
      });
    expect(managerAttempt.status, JSON.stringify(managerAttempt.body)).toBe(201);
    managerSaleId = managerAttempt.body.data.id;
    expect(managerAttempt.body.data.totalCents).toBe(900);

    const rice = await prisma.product.findUniqueOrThrow({ where: { id: productRice.id } });
    expect(toQuantity(rice.stock)).toBe(7);

    const managerCash = await request(app)
      .get("/api/cash-sessions/current")
      .set(bearer(managerToken));
    expect(managerCash.body.data.payments.PIX).toBe(900);
    expect(managerCash.body.data.totals.expectedCashCents).toBe(5_000);
  });

  it("mantém a transação atômica em pagamento divergente e estoque insuficiente", async () => {
    const beforeCompany = await prisma.company.findUniqueOrThrow({ where: { id: companyA.id } });
    const beforeSales = await prisma.sale.count({ where: { companyId: companyA.id } });

    const divergent = await request(app)
      .post("/api/sales")
      .set(bearer(sellerToken))
      .send({
        items: [{ productId: productBeans.id, quantity: 1 }],
        payments: [{ method: "DINHEIRO", amountCents: 400, receivedCents: 400 }],
      });
    expect(divergent.status).toBe(400);
    expect(divergent.body.error.code).toBe("PAGAMENTO_INSUFICIENTE");

    const oversell = await request(app)
      .post("/api/sales")
      .set(bearer(sellerToken))
      .send({
        items: [{ productId: productBeans.id, quantity: 999 }],
        payments: [{ method: "PIX", amountCents: 499_500 }],
      });
    expect(oversell.status).toBe(409);
    expect(oversell.body.error.code).toBe("ESTOQUE_INSUFICIENTE");

    const afterCompany = await prisma.company.findUniqueOrThrow({ where: { id: companyA.id } });
    const beans = await prisma.product.findUniqueOrThrow({ where: { id: productBeans.id } });
    expect(afterCompany.saleSequence).toBe(beforeCompany.saleSequence);
    expect(toQuantity(beans.stock)).toBe(5);
    expect(await prisma.sale.count({ where: { companyId: companyA.id } })).toBe(beforeSales);
    expect(
      await prisma.cashMovement.count({ where: { companyId: companyA.id, type: "VENDA" } }),
    ).toBe(1);
  });

  it("é idempotente com clientRequestId", async () => {
    const payload = {
      items: [{ productId: productBeans.id, quantity: 1 }],
      payments: [{ method: "PIX", amountCents: 500 }],
      clientRequestId: "idem-teste-0001",
    };

    const first = await request(app)
      .post("/api/sales")
      .set(bearer(sellerToken))
      .send(payload);
    expect(first.status, JSON.stringify(first.body)).toBe(201);

    const second = await request(app)
      .post("/api/sales")
      .set(bearer(sellerToken))
      .send(payload);
    expect(second.status).toBe(200);
    expect(second.body.meta.idempotent).toBe(true);
    expect(second.body.data.id).toBe(first.body.data.id);

    const beans = await prisma.product.findUniqueOrThrow({ where: { id: productBeans.id } });
    expect(toQuantity(beans.stock)).toBe(4);
    expect(
      await prisma.sale.count({
        where: { companyId: companyA.id, clientRequestId: "idem-teste-0001" },
      }),
    ).toBe(1);
  });

  it("fecha o caixa com resumo, diferença e somente leitura", async () => {
    const current = await request(app)
      .get("/api/cash-sessions/current")
      .set(bearer(sellerToken));
    expect(current.body.data.totals.expectedCashCents).toBe(16_000);

    const closed = await request(app)
      .post(`/api/cash-sessions/${sellerSessionId}/close`)
      .set(bearer(sellerToken))
      .send({ countedCashCents: 15_900, notes: "Faltou R$ 1,00" });

    expect(closed.status, JSON.stringify(closed.body)).toBe(200);
    expect(closed.body.data.session.status).toBe("FECHADO");
    expect(closed.body.data.session.differenceCents).toBe(-100);
    expect(closed.body.data.totals.expectedCashCents).toBe(16_000);
    expect(closed.body.data.totals.countedCashCents).toBe(15_900);
    expect(closed.body.data.payments.DINHEIRO).toBe(2_000);
    expect(closed.body.data.payments.PIX).toBe(500);
    expect(closed.body.data.totals.salesCount).toBe(2);

    const movement = await request(app)
      .post(`/api/cash-sessions/${sellerSessionId}/movements`)
      .set(bearer(sellerToken))
      .send({ type: "REFORCO", amountCents: 1000, reason: "Teste" });
    expect(movement.status).toBe(409);
    expect(movement.body.error.code).toBe("CAIXA_FECHADO");

    const saleAfterClose = await request(app)
      .post("/api/sales")
      .set(bearer(sellerToken))
      .send({
        items: [{ productId: productBeans.id, quantity: 1 }],
        payments: [{ method: "DINHEIRO", amountCents: 500, receivedCents: 500 }],
      });
    expect(saleAfterClose.status).toBe(409);

    const closeAgain = await request(app)
      .post(`/api/cash-sessions/${sellerSessionId}/close`)
      .set(bearer(sellerToken))
      .send({ countedCashCents: 16_000 });
    expect(closeAgain.status).toBe(409);
  });

  it("cancela venda com estorno de estoque e caixa, apenas para gestores", async () => {
    const sellerAttempt = await request(app)
      .post(`/api/sales/${cashSaleId}/cancel`)
      .set(bearer(sellerToken))
      .send({ reason: "Tentativa do vendedor" });
    expect(sellerAttempt.status).toBe(403);

    const canceled = await request(app)
      .post(`/api/sales/${cashSaleId}/cancel`)
      .set(bearer(managerToken))
      .send({ reason: "Cliente desistiu da compra" });

    expect(canceled.status, JSON.stringify(canceled.body)).toBe(200);
    expect(canceled.body.data.status).toBe("CANCELADA");
    expect(canceled.body.data.cancelReason).toBe("Cliente desistiu da compra");

    const rice = await prisma.product.findUniqueOrThrow({ where: { id: productRice.id } });
    expect(toQuantity(rice.stock)).toBe(9);

    const refund = await prisma.cashMovement.findFirst({
      where: { saleId: cashSaleId, type: "ESTORNO_VENDA" },
    });
    expect(refund?.amountCents).toBe(-2_000);
    expect(refund?.cashSessionId).toBe(managerSessionId);

    const managerCash = await request(app)
      .get("/api/cash-sessions/current")
      .set(bearer(managerToken));
    expect(managerCash.body.data.totals.expectedCashCents).toBe(3_000);
    expect(managerCash.body.data.totals.estornosCents).toBe(2_000);

    const doubleCancel = await request(app)
      .post(`/api/sales/${cashSaleId}/cancel`)
      .set(bearer(managerToken))
      .send({ reason: "Repetido por engano" });
    expect(doubleCancel.status).toBe(409);

    const closedDetail = await request(app)
      .get(`/api/cash-sessions/${sellerSessionId}`)
      .set(bearer(sellerToken));
    expect(closedDetail.body.data.session.status).toBe("FECHADO");
    expect(closedDetail.body.data.totals.expectedCashCents).toBe(16_000);
    expect(closedDetail.body.data.payments.DINHEIRO).toBe(2_000);
  });

  it("exige motivo completo no cancelamento e audita o descarte da venda", async () => {
    const shortReason = await request(app)
      .post(`/api/sales/${cashSaleId}/cancel`)
      .set(bearer(managerToken))
      .send({ reason: "curto" });
    expect(shortReason.status).toBe(400);

    const discard = await request(app)
      .post("/api/sales/discard")
      .set(bearer(sellerToken))
      .send({
        reason: "Cliente desistiu antes de pagar",
        itemCount: 2,
        totalCents: 1_500,
      });
    expect(discard.status, JSON.stringify(discard.body)).toBe(201);

    const audit = await prisma.auditLog.findFirst({
      where: { companyId: companyA.id, action: "VENDA_DESCARTADA" },
      orderBy: { createdAt: "desc" },
    });
    expect(audit).not.toBeNull();
    expect(audit?.metadata).toMatchObject({
      reason: "Cliente desistiu antes de pagar",
      itemCount: 2,
      totalCents: 1_500,
    });

    const shortDiscard = await request(app)
      .post("/api/sales/discard")
      .set(bearer(sellerToken))
      .send({ reason: "oi", itemCount: 0, totalCents: 0 });
    expect(shortDiscard.status).toBe(400);
  });

  it("restringe o histórico do caixa por cargo", async () => {
    const sellerHistory = await request(app)
      .get("/api/cash-sessions")
      .set(bearer(sellerToken));
    expect(sellerHistory.status).toBe(200);
    expect(sellerHistory.body.data).toHaveLength(1);
    expect(sellerHistory.body.data[0].userId).not.toBe(undefined);

    const managerHistory = await request(app)
      .get("/api/cash-sessions")
      .set(bearer(managerToken));
    expect(managerHistory.status).toBe(200);
    expect(managerHistory.body.data.length).toBeGreaterThanOrEqual(2);

    const adminHistory = await request(app)
      .get("/api/cash-sessions")
      .query({ status: "FECHADO" })
      .set(bearer(adminToken));
    expect(adminHistory.status).toBe(200);
    expect(adminHistory.body.data.every((s: { status: string }) => s.status === "FECHADO")).toBe(
      true,
    );

    const sellerSales = await request(app).get("/api/sales").set(bearer(sellerToken));
    expect(sellerSales.body.data).toHaveLength(2);

    const managerSales = await request(app).get("/api/sales").set(bearer(managerToken));
    expect(managerSales.body.data.length).toBeGreaterThanOrEqual(3);

    const crossSale = await request(app)
      .get(`/api/sales/${cashSaleId}`)
      .set(bearer(companyBToken));
    expect(crossSale.status).toBe(404);
  });

  it("fecha o caixa do gerente com estorno refletido", async () => {
    const closed = await request(app)
      .post(`/api/cash-sessions/${managerSessionId}/close`)
      .set(bearer(managerToken))
      .send({ countedCashCents: 3_000 });

    expect(closed.status, JSON.stringify(closed.body)).toBe(200);
    expect(closed.body.data.session.differenceCents).toBe(0);
    expect(closed.body.data.totals.expectedCashCents).toBe(3_000);
    expect(closed.body.data.totals.estornosCents).toBe(2_000);
    expect(closed.body.data.payments.PIX).toBe(900);
    expect(closed.body.data.totals.salesCount).toBe(1);
  });

  it("registra auditoria das ações críticas", async () => {
    const [sales, cancels, closes, openings, sangrias] = await Promise.all([
      prisma.auditLog.count({ where: { companyId: companyA.id, action: "VENDA_CONCLUIDA" } }),
      prisma.auditLog.count({ where: { companyId: companyA.id, action: "VENDA_CANCELADA" } }),
      prisma.auditLog.count({ where: { companyId: companyA.id, action: "CAIXA_FECHADO" } }),
      prisma.auditLog.count({ where: { companyId: companyA.id, action: "CAIXA_ABERTO" } }),
      prisma.auditLog.count({ where: { companyId: companyA.id, action: "CAIXA_SANGRIA" } }),
    ]);
    expect(sales).toBe(3);
    expect(cancels).toBe(1);
    expect(closes).toBe(2);
    expect(openings).toBe(2);
    expect(sangrias).toBe(1);
    expect(managerSaleId).toBeTruthy();
  });
});

describe("Compras, fornecedores e movimentações de estoque", () => {
  it("permite que ESTOQUE gerencie fornecedores, mas bloqueia venda/caixa", async () => {
    const created = await request(app)
      .post("/api/suppliers")
      .set(bearer(stockToken))
      .send({
        name: "Fornecedor Teste",
        document: "12.345.678/0001-99",
        phone: "(11) 3333-0000",
        email: "fornecedor@teste.com",
        notes: "Fornecedor criado no teste",
      });
    expect(created.status, JSON.stringify(created.body)).toBe(201);
    purchaseSupplierId = created.body.data.id;
    expect(created.body.data.document).toBe("12345678000199");

    const sellerRead = await request(app)
      .get("/api/suppliers")
      .set(bearer(sellerToken));
    expect(sellerRead.status).toBe(200);

    const sell = await request(app)
      .post("/api/sales")
      .set(bearer(stockToken))
      .send({
        items: [{ productId: productBeans.id, quantity: 1 }],
        payments: [{ method: "DINHEIRO", amountCents: 500, receivedCents: 500 }],
      });
    expect(sell.status).toBe(403);

    const openCash = await request(app)
      .post("/api/cash-sessions/open")
      .set(bearer(stockToken))
      .send({ openingAmountCents: 1000 });
    expect(openCash.status).toBe(403);

    const productCreated = await request(app)
      .post("/api/products")
      .set(bearer(stockToken))
      .send({
        name: "Produto Criado pelo Estoque",
        sku: "EST-CRIADO",
        priceCents: 900,
        costCents: 300,
        stock: 2,
        minStock: 0,
      });
    expect(productCreated.status, JSON.stringify(productCreated.body)).toBe(201);
    const initialMovement = await prisma.stockMovement.findFirst({
      where: { productId: productCreated.body.data.id, type: "ENTRADA" },
    });
    expect(initialMovement?.unitCostCents).toBe(300);
    expect(initialMovement?.totalCostCents).toBe(600);
  });

  it("confirma nota, dá entrada no estoque e recalcula o custo médio", async () => {
    const payload = {
      supplierId: purchaseSupplierId,
      number: "NF-1001",
      serie: "1",
      issueDate: "2026-12-01T12:00:00.000Z",
      dueDate: "2026-12-20T12:00:00.000Z",
      freightCents: 500,
      discountCents: 300,
      notes: "Compra de teste",
      items: [
        { productId: purchaseProductId, quantity: 10, unitCostCents: 800 },
      ],
    };

    const created = await request(app)
      .post("/api/purchases")
      .set(bearer(stockToken))
      .send(payload);
    expect(created.status, JSON.stringify(created.body)).toBe(201);
    purchaseId = created.body.data.id;
    expect(created.body.data.status).toBe("RASCUNHO");
    expect(created.body.data.totalCents).toBe(8_200);
    expect(created.body.data.items[0].totalCents).toBe(8_000);

    const confirmed = await request(app)
      .post(`/api/purchases/${purchaseId}/confirm`)
      .set(bearer(stockToken));
    expect(confirmed.status, JSON.stringify(confirmed.body)).toBe(200);
    expect(confirmed.body.data.status).toBe("CONFIRMADA");

    const product = await prisma.product.findUniqueOrThrow({ where: { id: purchaseProductId } });
    expect(toQuantity(product.stock)).toBe(20);
    expect(product.costCents).toBe(650);
    expect(product.lastCostCents).toBe(800);

    const movement = await prisma.stockMovement.findFirst({
      where: { purchaseId, type: "ENTRADA" },
    });
    expect(toQuantity(movement?.quantity)).toBe(10);
    expect(movement?.unitCostCents).toBe(800);
    expect(movement?.totalCostCents).toBe(8_000);
    expect(movement?.userId).toBe(
      (await prisma.user.findUniqueOrThrow({ where: { companyId_email: { companyId: companyA.id, email: stockEmail } } })).id,
    );
  });

  it("impede nota duplicada por fornecedor, número e série", async () => {
    const duplicate = await request(app)
      .post("/api/purchases")
      .set(bearer(stockToken))
      .send({
        supplierId: purchaseSupplierId,
        number: "NF-1001",
        serie: "1",
        issueDate: "2026-12-01T12:00:00.000Z",
        items: [{ productId: purchaseProductId, quantity: 1, unitCostCents: 800 }],
      });
    expect(duplicate.status).toBe(409);
    expect(duplicate.body.error.code).toBe("NOTA_DUPLICADA");
  });

  it("rascunho não altera estoque e pode ser excluído", async () => {
    const created = await request(app)
      .post("/api/purchases")
      .set(bearer(stockToken))
      .send({
        supplierId: purchaseSupplierId,
        number: "NF-1002",
        serie: "1",
        issueDate: "2026-12-02T12:00:00.000Z",
        items: [{ productId: purchaseProductId, quantity: 5, unitCostCents: 700 }],
      });
    expect(created.status, JSON.stringify(created.body)).toBe(201);

    const updated = await request(app)
      .put(`/api/purchases/${created.body.data.id}`)
      .set(bearer(stockToken))
      .send({
        supplierId: purchaseSupplierId,
        number: "NF-1002",
        serie: "1",
        issueDate: "2026-12-02T12:00:00.000Z",
        freightCents: 100,
        discountCents: 50,
        items: [{ productId: purchaseProductId, quantity: 3, unitCostCents: 650 }],
      });
    expect(updated.status, JSON.stringify(updated.body)).toBe(200);
    expect(updated.body.data.totalCents).toBe(2_000);
    expect(updated.body.data.items[0].quantity).toBe(3);
    expect(updated.body.data.status).toBe("RASCUNHO");

    const productBefore = await prisma.product.findUniqueOrThrow({
      where: { id: purchaseProductId },
    });
    expect(toQuantity(productBefore.stock)).toBe(20);

    const removed = await request(app)
      .delete(`/api/purchases/${created.body.data.id}`)
      .set(bearer(stockToken));
    expect(removed.status).toBe(204);

    const productAfter = await prisma.product.findUniqueOrThrow({
      where: { id: purchaseProductId },
    });
    expect(toQuantity(productAfter.stock)).toBe(20);
  });

  it("somente gestores cancelam nota; estorno devolve estoque", async () => {
    const forbidden = await request(app)
      .post(`/api/purchases/${purchaseId}/cancel`)
      .set(bearer(stockToken))
      .send({ reason: "Tentativa do estoquista" });
    expect(forbidden.status).toBe(403);

    const canceled = await request(app)
      .post(`/api/purchases/${purchaseId}/cancel`)
      .set(bearer(managerToken))
      .send({ reason: "Nota lançada em duplicidade" });
    expect(canceled.status, JSON.stringify(canceled.body)).toBe(200);
    expect(canceled.body.data.status).toBe("CANCELADA");
    expect(canceled.body.data.paymentStatus).toBe("CANCELADO");

    const product = await prisma.product.findUniqueOrThrow({ where: { id: purchaseProductId } });
    expect(toQuantity(product.stock)).toBe(10);
    expect(product.costCents).toBe(650);

    const movement = await prisma.stockMovement.findFirst({
      where: { purchaseId, type: "ESTORNO_COMPRA" },
    });
    expect(toQuantity(movement?.quantity)).toBe(10);
    expect(movement?.unitCostCents).toBe(800);
    expect(toQuantity(movement?.newStock)).toBe(10);

    const again = await request(app)
      .post(`/api/purchases/${purchaseId}/cancel`)
      .set(bearer(managerToken))
      .send({ reason: "Repetido" });
    expect(again.status).toBe(409);
  });

  it("bloqueia cancelamento que deixaria estoque negativo e controla pagamento", async () => {
    const created = await request(app)
      .post("/api/purchases")
      .set(bearer(stockToken))
      .send({
        supplierId: purchaseSupplierId,
        number: "NF-1003",
        serie: "1",
        issueDate: "2026-12-02T12:00:00.000Z",
        items: [{ productId: purchaseProductId, quantity: 5, unitCostCents: 700 }],
      });
    expect(created.status).toBe(201);
    blockedCancelPurchaseId = created.body.data.id;

    const confirmed = await request(app)
      .post(`/api/purchases/${blockedCancelPurchaseId}/confirm`)
      .set(bearer(stockToken));
    expect(confirmed.status).toBe(200);

    const exit = await request(app)
      .post("/api/stock/exits")
      .set(bearer(stockToken))
      .send({ productId: purchaseProductId, quantity: 12, reason: "Perda em teste" });
    expect(exit.status, JSON.stringify(exit.body)).toBe(201);

    const product = await prisma.product.findUniqueOrThrow({ where: { id: purchaseProductId } });
    expect(toQuantity(product.stock)).toBe(3);

    const cancelBlocked = await request(app)
      .post(`/api/purchases/${blockedCancelPurchaseId}/cancel`)
      .set(bearer(managerToken))
      .send({ reason: "Tentativa de cancelar com estoque baixo" });
    expect(cancelBlocked.status).toBe(409);
    expect(cancelBlocked.body.error.code).toBe("ESTOQUE_INSUFICIENTE_ESTORNO");

    const paid = await request(app)
      .patch(`/api/purchases/${blockedCancelPurchaseId}/payment`)
      .set(bearer(managerToken))
      .send({ paid: true });
    expect(paid.status).toBe(200);
    expect(paid.body.data.paymentStatus).toBe("PAGO");
    expect(paid.body.data.paidAt).toBeTruthy();

    const reopened = await request(app)
      .patch(`/api/purchases/${blockedCancelPurchaseId}/payment`)
      .set(bearer(managerToken))
      .send({ paid: false });
    expect(reopened.status).toBe(200);
    expect(reopened.body.data.paymentStatus).toBe("PENDENTE");
  });

  it("registra entrada avulsa, baixa manual e ajuste de inventário", async () => {
    const entry = await request(app)
      .post("/api/stock/entries")
      .set(bearer(stockToken))
      .send({
        productId: purchaseProductId,
        quantity: 2,
        unitCostCents: 900,
        reason: "Entrada avulsa de teste",
      });
    expect(entry.status, JSON.stringify(entry.body)).toBe(201);
    expect(entry.body.data.product.stock).toBe(5);
    expect(entry.body.data.movement.type).toBe("ENTRADA_AVULSA");
    expect(entry.body.data.movement.unitCostCents).toBe(900);

    const exit = await request(app)
      .post("/api/stock/exits")
      .set(bearer(stockToken))
      .send({
        productId: purchaseProductId,
        quantity: 1,
        reason: "Quebra: produto danificado",
      });
    expect(exit.status).toBe(201);
    expect(exit.body.data.product.stock).toBe(4);

    const inventory = await request(app)
      .post("/api/stock/inventory")
      .set(bearer(stockToken))
      .send({
        productId: purchaseProductId,
        countedStock: 3,
        reason: "Inventário mensal",
      });
    expect(inventory.status).toBe(201);
    expect(inventory.body.data.changed).toBe(true);
    expect(inventory.body.data.movement.type).toBe("AJUSTE");
    expect(inventory.body.data.movement.quantity).toBe(-1);
    expect(inventory.body.data.product.stock).toBe(3);

    const history = await request(app)
      .get("/api/stock/movements")
      .query({ type: "AJUSTE", productId: purchaseProductId })
      .set(bearer(sellerToken));
    expect(history.status).toBe(200);
    expect(history.body.data.length).toBeGreaterThan(0);
    expect(history.body.data[0].unitCostCents).toBeGreaterThan(0);
  });

  it("importa produtos por linhas CSV com relatório de erros", async () => {
    const imported = await request(app)
      .post("/api/products/import")
      .set(bearer(stockToken))
      .send({
        rows: [
          {
            name: "Produto Importado",
            sku: "IMP001",
            barcode: "4444444444444",
            priceCents: 1500,
            costCents: 600,
            stock: 5,
            minStock: 1,
          },
          {
            name: "Produto Repetido",
            sku: "IMP001",
            priceCents: 1000,
            costCents: 500,
            stock: 1,
          },
          {
            name: "Produto Já Existente",
            sku: "T-COMPRA",
            priceCents: 1000,
            costCents: 500,
            stock: 1,
          },
        ],
      });

    expect(imported.status, JSON.stringify(imported.body)).toBe(201);
    expect(imported.body.data.created).toHaveLength(1);
    expect(imported.body.data.errors).toHaveLength(2);
    expect(imported.body.data.errors[0].message).toContain("repetido");
    expect(imported.body.data.errors[1].message).toContain("já cadastrado");

    const product = await prisma.product.findUniqueOrThrow({
      where: { companyId_sku: { companyId: companyA.id, sku: "IMP001" } },
    });
    expect(toQuantity(product.stock)).toBe(5);
    expect(product.costCents).toBe(600);
    expect(product.lastCostCents).toBe(600);

    const movement = await prisma.stockMovement.findFirst({
      where: { companyId: companyA.id, productId: product.id, type: "ENTRADA" },
    });
    expect(movement?.unitCostCents).toBe(600);
    expect(movement?.totalCostCents).toBe(3_000);
  });

  it("isola fornecedores e notas entre empresas", async () => {
    const supplier = await request(app)
      .get(`/api/suppliers/${purchaseSupplierId}`)
      .set(bearer(companyBToken));
    expect(supplier.status).toBe(404);

    const purchase = await request(app)
      .get(`/api/purchases/${blockedCancelPurchaseId}`)
      .set(bearer(companyBToken));
    expect(purchase.status).toBe(404);

    const confirm = await request(app)
      .post(`/api/purchases/${blockedCancelPurchaseId}/confirm`)
      .set(bearer(companyBToken));
    expect(confirm.status).toBe(404);
  });

  it("registra auditoria de compras e estoque", async () => {
    const [created, confirmed, canceled, entries, exits, inventories, imports] =
      await Promise.all([
        prisma.auditLog.count({ where: { companyId: companyA.id, action: "NOTA_CRIADA" } }),
        prisma.auditLog.count({ where: { companyId: companyA.id, action: "NOTA_CONFIRMADA" } }),
        prisma.auditLog.count({ where: { companyId: companyA.id, action: "NOTA_CANCELADA" } }),
        prisma.auditLog.count({ where: { companyId: companyA.id, action: "ENTRADA_AVULSA" } }),
        prisma.auditLog.count({ where: { companyId: companyA.id, action: "BAIXA_ESTOQUE" } }),
        prisma.auditLog.count({ where: { companyId: companyA.id, action: "INVENTARIO_AJUSTADO" } }),
        prisma.auditLog.count({ where: { companyId: companyA.id, action: "PRODUTOS_IMPORTADOS" } }),
      ]);
    expect(created).toBeGreaterThanOrEqual(3);
    expect(confirmed).toBeGreaterThanOrEqual(2);
    expect(canceled).toBe(1);
    expect(entries).toBe(1);
    expect(exits).toBe(2);
    expect(inventories).toBe(1);
    expect(imports).toBe(1);
  });

  it("edita, inativa e reativa fornecedor sem apagar notas", async () => {
    const updated = await request(app)
      .patch(`/api/suppliers/${purchaseSupplierId}`)
      .set(bearer(stockToken))
      .send({ name: "Fornecedor Teste Editado", phone: "(11) 98888-7777" });
    expect(updated.status).toBe(200);
    expect(updated.body.data.name).toBe("Fornecedor Teste Editado");

    const inactivated = await request(app)
      .delete(`/api/suppliers/${purchaseSupplierId}`)
      .set(bearer(stockToken));
    expect(inactivated.status).toBe(200);
    expect(inactivated.body.data.active).toBe(false);

    const detail = await request(app)
      .get(`/api/suppliers/${purchaseSupplierId}`)
      .set(bearer(adminToken));
    expect(detail.status).toBe(200);
    expect(detail.body.data.active).toBe(false);
    expect(detail.body.data._count.purchases).toBeGreaterThanOrEqual(1);

    const reactivated = await request(app)
      .patch(`/api/suppliers/${purchaseSupplierId}`)
      .set(bearer(stockToken))
      .send({ active: true });
    expect(reactivated.status).toBe(200);
    expect(reactivated.body.data.active).toBe(true);
  });
});

describe("PDV: troco, pagamento dividido, fiado e fechamento", () => {
  const posProductSku = "POS-FRAC";
  let posProductId: string;
  let financeCustomerId: string;
  let fiadoReceivableId: string;
  let fiadoSaleId: string;
  let financeSessionId: string;

  beforeAll(async () => {
    const product = await prisma.product.create({
      data: {
        companyId: companyA.id,
        name: "Produto Fracionado",
        sku: posProductSku,
        barcode: "7777777777777",
        category: "Hortifruti",
        priceCents: 1200,
        costCents: 500,
        lastCostCents: 500,
        stock: 100,
        minStock: 5,
      },
    });
    posProductId = product.id;

    const customer = await request(app)
      .post("/api/customers")
      .set(bearer(sellerToken))
      .send({
        name: "Cliente Fiado Teste",
        document: "111.222.333-44",
        phone: "(11) 95555-4444",
        creditLimitCents: 5_000,
      });
    expect(customer.status, JSON.stringify(customer.body)).toBe(201);
    financeCustomerId = customer.body.data.id;

    const opened = await request(app)
      .post("/api/cash-sessions/open")
      .set(bearer(sellerToken))
      .send({ openingAmountCents: 10_000 });
    expect(opened.status, JSON.stringify(opened.body)).toBe(201);
    financeSessionId = opened.body.data.session.id;
  });

  it("aceita quantidade decimal e pagamento dividido com troco em dinheiro", async () => {
    const sale = await request(app)
      .post("/api/sales")
      .set(bearer(sellerToken))
      .send({
        items: [{ productId: posProductId, quantity: 1.5 }],
        payments: [
          { method: "DINHEIRO", amountCents: 500, receivedCents: 1_000 },
          { method: "PIX", amountCents: 600, identification: "PIX-TESTE-123" },
          { method: "CREDITO", amountCents: 700, installments: 3, identification: "1234" },
        ],
      });

    expect(sale.status, JSON.stringify(sale.body)).toBe(201);
    expect(sale.body.data.totalCents).toBe(1_800);
    expect(sale.body.data.changeCents).toBe(500);

    const cash = sale.body.data.payments.find((payment: { method: string }) => payment.method === "DINHEIRO");
    expect(cash.amountCents).toBe(500);
    expect(cash.receivedCents).toBe(1_000);
    expect(cash.changeCents).toBe(500);

    const credit = sale.body.data.payments.find((payment: { method: string }) => payment.method === "CREDITO");
    expect(credit.installments).toBe(3);
    expect(credit.identification).toBe("1234");

    const product = await prisma.product.findUniqueOrThrow({ where: { id: posProductId } });
    expect(toQuantity(product.stock)).toBeCloseTo(98.5, 3);

    const current = await request(app)
      .get("/api/cash-sessions/current")
      .set(bearer(sellerToken));
    expect(current.body.data.totals.expectedCashCents).toBe(10_500);
    expect(current.body.data.payments.CREDITO).toBe(700);
  });

  it("cria venda a prazo, respeita limite de crédito e gera conta a receber", async () => {
    const sale = await request(app)
      .post("/api/sales")
      .set(bearer(sellerToken))
      .send({
        items: [{ productId: posProductId, quantity: 2 }],
        customerId: financeCustomerId,
        receivableDueDate: "2026-12-30T12:00:00.000Z",
        payments: [
          {
            method: "VENDA_A_PRAZO",
            amountCents: 2_400,
            installments: 2,
          },
        ],
      });

    expect(sale.status, JSON.stringify(sale.body)).toBe(201);
    fiadoSaleId = sale.body.data.id;
    fiadoReceivableId = sale.body.data.receivable.id;
    expect(sale.body.data.receivable.amountCents).toBe(2_400);
    expect(sale.body.data.receivable.status).toBe("EM_ABERTO");
    expect(sale.body.data.receivable.installments).toBe(2);

    const current = await request(app)
      .get("/api/cash-sessions/current")
      .set(bearer(sellerToken));
    expect(current.body.data.totals.expectedCashCents).toBe(10_500);
    expect(current.body.data.payments.VENDA_A_PRAZO).toBe(2_400);

    const overLimit = await request(app)
      .post("/api/sales")
      .set(bearer(sellerToken))
      .send({
        items: [{ productId: posProductId, quantity: 2.5 }],
        customerId: financeCustomerId,
        receivableDueDate: "2026-12-30T12:00:00.000Z",
        payments: [{ method: "VENDA_A_PRAZO", amountCents: 3_000 }],
      });
    expect(overLimit.status).toBe(409);
    expect(overLimit.body.error.code).toBe("CREDITO_EXCEDIDO");

    const openList = await request(app)
      .get("/api/receivables")
      .query({ status: "open" })
      .set(bearer(sellerToken));
    expect(openList.status).toBe(200);
    expect(openList.body.data.some((row: { id: string }) => row.id === fiadoReceivableId)).toBe(true);

    const product = await prisma.product.findUniqueOrThrow({ where: { id: posProductId } });
    expect(toQuantity(product.stock)).toBeCloseTo(96.5, 3);
  });

  it("cancela venda a prazo estornando o fiado sem apagar o registro", async () => {
    const sale = await request(app)
      .post("/api/sales")
      .set(bearer(sellerToken))
      .send({
        items: [{ productId: posProductId, quantity: 1 }],
        customerId: financeCustomerId,
        receivableDueDate: "2026-12-30T12:00:00.000Z",
        payments: [{ method: "VENDA_A_PRAZO", amountCents: 1_200 }],
      });
    expect(sale.status, JSON.stringify(sale.body)).toBe(201);
    const receivableId = sale.body.data.receivable.id;
    const saleId = sale.body.data.id;

    const stockBefore = toQuantity(
      (await prisma.product.findUniqueOrThrow({ where: { id: posProductId } })).stock,
    );

    const shortReason = await request(app)
      .post(`/api/sales/${saleId}/cancel`)
      .set(bearer(managerToken))
      .send({ reason: "curto" });
    expect(shortReason.status).toBe(400);

    const sellerCancel = await request(app)
      .post(`/api/sales/${saleId}/cancel`)
      .set(bearer(sellerToken))
      .send({ reason: "Tentativa do vendedor no caixa" });
    expect(sellerCancel.status).toBe(403);

    const cancel = await request(app)
      .post(`/api/sales/${saleId}/cancel`)
      .set(bearer(managerToken))
      .send({ reason: "Cliente desistiu da compra no caixa" });
    expect(cancel.status, JSON.stringify(cancel.body)).toBe(200);
    expect(cancel.body.data.status).toBe("CANCELADA");
    expect(cancel.body.data.cancelReason).toBe("Cliente desistiu da compra no caixa");
    expect(cancel.body.data.canceledBy.name).toBeTruthy();
    expect(cancel.body.data.canceledAt).not.toBeNull();

    // O fiado é estornado (CANCELADA), nunca apagado.
    const receivable = await prisma.accountReceivable.findUniqueOrThrow({
      where: { id: receivableId },
    });
    expect(receivable.status).toBe("CANCELADA");
    expect(receivable.canceledAt).not.toBeNull();

    const stockAfter = toQuantity(
      (await prisma.product.findUniqueOrThrow({ where: { id: posProductId } })).stock,
    );
    expect(stockAfter).toBeCloseTo(stockBefore + 1, 3);

    const open = await request(app)
      .get("/api/receivables")
      .query({ status: "open" })
      .set(bearer(sellerToken));
    expect(open.body.data.some((row: { id: string }) => row.id === receivableId)).toBe(false);

    const all = await request(app)
      .get("/api/receivables")
      .query({ status: "all" })
      .set(bearer(sellerToken));
    const cancelledRow = all.body.data.find((row: { id: string }) => row.id === receivableId);
    expect(cancelledRow).toBeTruthy();
    expect(cancelledRow.status).toBe("CANCELADA");

    const audit = await prisma.auditLog.findFirst({
      where: { companyId: companyA.id, action: "VENDA_CANCELADA", entityId: saleId },
      orderBy: { createdAt: "desc" },
    });
    expect(audit).not.toBeNull();
    expect(audit?.metadata).toMatchObject({
      receivableCancelled: true,
      receivableStatus: "CANCELADA",
    });
  });

  it("recebe fiado em dinheiro no caixa e não permite cancelar venda já recebida", async () => {
    const received = await request(app)
      .post(`/api/receivables/${fiadoReceivableId}/receive`)
      .set(bearer(sellerToken))
      .send({ amountCents: 2_400, paymentMethod: "DINHEIRO" });
    expect(received.status, JSON.stringify(received.body)).toBe(200);
    expect(received.body.data.paymentMethod).toBe("DINHEIRO");
    expect(received.body.data.remainingCents).toBe(0);
    expect(received.body.data.status).toBe("PAGA");
    expect(received.body.data.receiptNumber).toBeGreaterThan(0);

    const current = await request(app)
      .get("/api/cash-sessions/current")
      .set(bearer(sellerToken));
    expect(current.body.data.totals.expectedCashCents).toBe(12_900);
    const receipt = current.body.data.movements.find(
      (movement: { type: string }) => movement.type === "RECEBIMENTO_FIADO",
    );
    expect(receipt.amountCents).toBe(2_400);
    expect(receipt.paymentMethod).toBe("DINHEIRO");

    const paid = await prisma.accountReceivable.findUniqueOrThrow({
      where: { id: fiadoReceivableId },
    });
    expect(paid.status).toBe("PAGA");
    expect(paid.paidCents).toBe(2_400);

    const cancelPaid = await request(app)
      .post(`/api/sales/${fiadoSaleId}/cancel`)
      .set(bearer(managerToken))
      .send({ reason: "Tentativa após receber fiado" });
    expect(cancelPaid.status).toBe(409);
    expect(cancelPaid.body.error.code).toBe("FIADO_JA_RECEBIDO");
  });

  it("fecha o caixa somando cada forma de pagamento e o dinheiro líquido", async () => {
    const closed = await request(app)
      .post(`/api/cash-sessions/${financeSessionId}/close`)
      .set(bearer(sellerToken))
      .send({ countedCashCents: 12_900 });

    expect(closed.status, JSON.stringify(closed.body)).toBe(200);
    expect(closed.body.data.totals.expectedCashCents).toBe(12_900);
    expect(closed.body.data.totals.differenceCents).toBe(0);
    expect(closed.body.data.payments.DINHEIRO).toBe(500);
    expect(closed.body.data.payments.PIX).toBe(600);
    expect(closed.body.data.payments.CREDITO).toBe(700);
    expect(closed.body.data.payments.VENDA_A_PRAZO).toBe(2_400);
  });

  it("aceita recebimento parcial, gera recibo e soma o saldo do cliente", async () => {
    // Novo caixa para o recebimento (o anterior foi fechado no teste anterior).
    const opened = await request(app)
      .post("/api/cash-sessions/open")
      .set(bearer(sellerToken))
      .send({ openingAmountCents: 0 });
    expect(opened.status, JSON.stringify(opened.body)).toBe(201);

    const sale = await request(app)
      .post("/api/sales")
      .set(bearer(sellerToken))
      .send({
        items: [{ productId: posProductId, quantity: 2 }],
        customerId: financeCustomerId,
        receivableDueDate: "2026-12-30T12:00:00.000Z",
        payments: [{ method: "VENDA_A_PRAZO", amountCents: 2_400 }],
      });
    expect(sale.status, JSON.stringify(sale.body)).toBe(201);
    const receivableId = sale.body.data.receivable.id;

    const overpay = await request(app)
      .post(`/api/receivables/${receivableId}/receive`)
      .set(bearer(sellerToken))
      .send({ amountCents: 2_500, paymentMethod: "DINHEIRO" });
    expect(overpay.status).toBe(400);
    expect(overpay.body.error.code).toBe("VALOR_ACIMA_DO_SALDO");

    const partial = await request(app)
      .post(`/api/receivables/${receivableId}/receive`)
      .set(bearer(sellerToken))
      .send({ amountCents: 1_000, paymentMethod: "PIX", note: "Primeira parcela" });
    expect(partial.status, JSON.stringify(partial.body)).toBe(200);
    expect(partial.body.data.status).toBe("PARCIAL");
    expect(partial.body.data.remainingCents).toBe(1_400);
    const receiptNumber = partial.body.data.receiptNumber;

    const afterPartial = await prisma.accountReceivable.findUniqueOrThrow({
      where: { id: receivableId },
    });
    expect(afterPartial.status).toBe("PARCIAL");
    expect(afterPartial.paidCents).toBe(1_000);

    const payments = await prisma.receivablePayment.findMany({
      where: { receivableId },
    });
    expect(payments).toHaveLength(1);
    expect(payments[0].amountCents).toBe(1_000);
    expect(payments[0].method).toBe("PIX");
    expect(payments[0].note).toBe("Primeira parcela");

    const receipt = await request(app)
      .get(`/api/receivables/receipts/${receiptNumber}`)
      .set(bearer(sellerToken));
    expect(receipt.status, JSON.stringify(receipt.body)).toBe(200);
    expect(receipt.body.data.amountCents).toBe(1_000);
    expect(receipt.body.data.receivable.id).toBe(receivableId);

    const crossReceipt = await request(app)
      .get(`/api/receivables/receipts/${receiptNumber}`)
      .set(bearer(companyBToken));
    expect(crossReceipt.status).toBe(404);

    // Resumo por cliente: saldo devedor e contas em aberto.
    const debts = await request(app)
      .get("/api/receivables/customers")
      .set(bearer(sellerToken));
    expect(debts.status).toBe(200);
    const row = debts.body.data.find(
      (item: { customer: { id: string } }) => item.customer.id === financeCustomerId,
    );
    expect(row).toBeTruthy();
    expect(row.debtCents).toBeGreaterThan(0);
    expect(row.openCount).toBeGreaterThanOrEqual(1);
    expect(debts.body.meta.totals.debtCents).toBeGreaterThan(0);

    // Quita o restante.
    const settle = await request(app)
      .post(`/api/receivables/${receivableId}/receive`)
      .set(bearer(sellerToken))
      .send({ amountCents: 1_400, paymentMethod: "DINHEIRO" });
    expect(settle.status, JSON.stringify(settle.body)).toBe(200);
    expect(settle.body.data.status).toBe("PAGA");
    expect(settle.body.data.remainingCents).toBe(0);
  });

  it("filtra o histórico por forma de pagamento e devolve os totais do período", async () => {
    const all = await request(app)
      .get("/api/sales")
      .query({ from: "2026-01-01", to: "2026-12-31" })
      .set(bearer(managerToken));
    expect(all.status, JSON.stringify(all.body)).toBe(200);
    expect(all.body.meta.totals.salesCount).toBeGreaterThanOrEqual(1);
    expect(all.body.meta.totals.revenueCents).toBeGreaterThan(0);
    expect(all.body.meta.totals.averageTicketCents).toBeGreaterThan(0);
    expect(all.body.meta.totals.profitCents).toBeGreaterThan(0);

    const cash = await request(app)
      .get("/api/sales")
      .query({ paymentMethod: "DINHEIRO" })
      .set(bearer(managerToken));
    expect(cash.status).toBe(200);
    expect(cash.body.data.length).toBeGreaterThanOrEqual(1);
    expect(
      cash.body.data.every((sale: { payments: Array<{ method: string }> }) =>
        sale.payments.some((payment) => payment.method === "DINHEIRO"),
      ),
    ).toBe(true);

    const pix = await request(app)
      .get("/api/sales")
      .query({ paymentMethod: "PIX" })
      .set(bearer(managerToken));
    expect(pix.status).toBe(200);
    expect(pix.body.meta.total).toBeGreaterThanOrEqual(1);
    expect(
      pix.body.data.every((sale: { payments: Array<{ method: string }> }) =>
        sale.payments.some((payment) => payment.method === "PIX"),
      ),
    ).toBe(true);

    const other = await request(app)
      .get("/api/sales")
      .set(bearer(companyBToken));
    expect(other.status).toBe(200);
    expect(other.body.meta.total).toBe(0);
  });

  it("monta o painel com agregados reais e isola por empresa", async () => {
    const overview = await request(app)
      .get("/api/dashboard/overview")
      .query({ period: "30d" })
      .set(bearer(managerToken));
    expect(overview.status, JSON.stringify(overview.body)).toBe(200);

    const data = overview.body.data;
    expect(data.kpis.salesCount).toBeGreaterThanOrEqual(1);
    expect(data.kpis.revenueCents).toBeGreaterThan(0);
    expect(data.kpis.averageTicketCents).toBeGreaterThan(0);
    expect(data.series).toHaveLength(30);
    expect(data.series.some((point: { salesCount: number }) => point.salesCount > 0)).toBe(true);
    expect(data.paymentMethods.length).toBeGreaterThan(0);
    expect(data.sellers.length).toBeGreaterThan(0);
    expect(data.topProducts.length).toBeGreaterThan(0);
    expect(data.categories.length).toBeGreaterThan(0);
    expect(data.finance.months).toHaveLength(6);
    expect(data.projection.days).toHaveLength(30);
    expect(data.alerts.length).toBeGreaterThan(0);
    expect(data.activities.length).toBeGreaterThan(0);

    const today = await request(app)
      .get("/api/dashboard/overview")
      .query({ period: "today" })
      .set(bearer(managerToken));
    expect(today.status).toBe(200);
    expect(today.body.data.series).toHaveLength(1);
    expect(today.body.data.kpis.salesCount).toBeLessThanOrEqual(data.kpis.salesCount);

    const invalid = await request(app)
      .get("/api/dashboard/overview")
      .query({ period: "custom" })
      .set(bearer(managerToken));
    expect(invalid.status).toBe(400);

    const other = await request(app)
      .get("/api/dashboard/overview")
      .set(bearer(companyBToken));
    expect(other.status).toBe(200);
    expect(other.body.data.kpis.salesCount).toBe(0);
    expect(other.body.data.kpis.revenueCents).toBe(0);
  });

  it("expõe histórico e estatísticas do cliente com isolamento por empresa", async () => {    const detail = await request(app)
      .get(`/api/customers/${financeCustomerId}`)
      .set(bearer(sellerToken));
    expect(detail.status, JSON.stringify(detail.body)).toBe(200);
    expect(detail.body.data.name).toBe("Cliente Fiado Teste");
    expect(detail.body.data.stats.salesCount).toBeGreaterThanOrEqual(1);
    expect(detail.body.data.sales.length).toBeGreaterThanOrEqual(1);
    expect(detail.body.data.receivables.length).toBeGreaterThanOrEqual(1);
    expect(detail.body.data.openBalanceCents).toBe(0);

    const stats = await request(app)
      .get("/api/customers/stats")
      .set(bearer(sellerToken));
    expect(stats.status).toBe(200);
    expect(stats.body.data.totalActive).toBeGreaterThanOrEqual(1);

    const crossCompany = await request(app)
      .get(`/api/customers/${financeCustomerId}`)
      .set(bearer(companyBToken));
    expect(crossCompany.status).toBe(404);
  });
});

describe("Resumo de estoque", () => {
  it("agrega o estoque da empresa sem misturar outras empresas", async () => {
    const own = await request(app)
      .get("/api/stock/overview")
      .set(bearer(managerToken));
    expect(own.status, JSON.stringify(own.body)).toBe(200);
    expect(own.body.data.productCount).toBeGreaterThanOrEqual(2);
    expect(own.body.data.costValueCents).toBeGreaterThan(0);
    expect(own.body.data.retailValueCents).toBeGreaterThanOrEqual(
      own.body.data.costValueCents,
    );
    expect(own.body.data.potentialMarginCents).toBe(
      own.body.data.retailValueCents - own.body.data.costValueCents,
    );
    expect(typeof own.body.data.marginPercent).toBe("number");
    expect(Array.isArray(own.body.data.lowStock)).toBe(true);
    expect(own.body.data.movementsToday.total).toBeGreaterThanOrEqual(0);

    const other = await request(app)
      .get("/api/stock/overview")
      .set(bearer(companyBToken));
    expect(other.status, JSON.stringify(other.body)).toBe(200);
    expect(other.body.data.productCount).toBe(1);
    expect(other.body.data.costValueCents).toBe(1_500);
    expect(other.body.data.retailValueCents).toBe(3_885);
  });
});
