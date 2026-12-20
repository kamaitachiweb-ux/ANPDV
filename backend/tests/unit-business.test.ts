import { describe, expect, it } from "vitest";
import { Prisma } from "../src/generated/prisma/client.js";
import {
  buildSaleTotals,
  discountFor,
  discountLimitForRole,
} from "../src/modules/sales/sales.service.js";
import { serializeDecimals } from "../src/lib/serialize.js";
import { toQuantity, weightedAverageCostCents } from "../src/services/stock.js";
import { startOfDateSaoPaulo, endOfDateSaoPaulo } from "../src/lib/dates.js";

describe("cálculo de descontos e totais", () => {
  const items = [
    {
      productId: "p1",
      productName: "Produto 1",
      quantity: 2,
      unitPriceCents: 1000,
      unitCostCents: 600,
      discountCents: 200,
    },
    {
      productId: "p2",
      productName: "Produto 2",
      quantity: 1,
      unitPriceCents: 500,
      unitCostCents: 200,
      discountCents: 0,
    },
  ];

  it("aplica desconto em valor e percentual com teto no total da linha", () => {
    expect(discountFor(1000, { type: "VALOR", value: 150 })).toBe(150);
    expect(discountFor(1000, { type: "PERCENT", value: 10 })).toBe(100);
    expect(discountFor(1000, { type: "PERCENT", value: 150 })).toBe(1000);
    expect(discountFor(0, { type: "PERCENT", value: 10 })).toBe(0);
  });

  it("calcula subtotal, descontos, total, custo e lucro", () => {
    const totals = buildSaleTotals(items, { type: "PERCENT", value: 10 });
    // subtotal 2500 - 200 itens = 2300; 10% = 230; total 2070
    expect(totals.subtotalCents).toBe(2500);
    expect(totals.itemDiscountCents).toBe(200);
    expect(totals.saleDiscountCents).toBe(230);
    expect(totals.totalCents).toBe(2070);
    expect(totals.costTotalCents).toBe(1400);
    expect(totals.profitCents).toBe(670);
  });

  it("não deixa o total negativo", () => {
    const totals = buildSaleTotals(items, { type: "VALOR", value: 999_999 });
    expect(totals.totalCents).toBe(0);
  });

  it("arredonda o percentual para baixo para não estourar o limite do cargo", () => {
    expect(discountFor(1890, { type: "PERCENT", value: 5 })).toBe(94);
    const totals = buildSaleTotals(
      [
        {
          productId: "p3",
          productName: "Produto 3",
          quantity: 1,
          unitPriceCents: 1890,
          unitCostCents: 1000,
          discountCents: 0,
        },
      ],
      { type: "PERCENT", value: 5 },
    );
    expect(totals.discountCents).toBe(94);
    expect(totals.totalCents).toBe(1796);
    expect(totals.discountCents * 100).toBeLessThanOrEqual(1890 * 5);
  });

  it("resolve o limite de desconto por cargo", () => {
    const company = {
      sellerMaxDiscountPercent: 5,
      managerMaxDiscountPercent: 20,
      adminMaxDiscountPercent: 100,
    };
    expect(discountLimitForRole("VENDEDOR", company)).toBe(5);
    expect(discountLimitForRole("GERENTE", company)).toBe(20);
    expect(discountLimitForRole("ADMIN", company)).toBe(100);
  });
});

describe("limites de data no fuso de São Paulo", () => {
  it("converte o dia local para UTC corretamente", () => {
    const start = startOfDateSaoPaulo("2026-12-02");
    expect(start.toISOString()).toBe("2026-12-02T03:00:00.000Z");
    const end = endOfDateSaoPaulo("2026-12-02");
    expect(end.toISOString()).toBe("2026-12-03T02:59:59.999Z");
  });
});

describe("custo médio ponderado", () => {
  it("calcula a média entre o saldo atual e a entrada", () => {
    expect(
      weightedAverageCostCents({
        currentStock: 10,
        currentCostCents: 500,
        incomingQuantity: 10,
        incomingUnitCostCents: 800,
      }),
    ).toBe(650);
  });

  it("usa o custo da entrada quando o saldo é zero ou negativo", () => {
    expect(
      weightedAverageCostCents({
        currentStock: 0,
        currentCostCents: 500,
        incomingQuantity: 5,
        incomingUnitCostCents: 900,
      }),
    ).toBe(900);
    expect(
      weightedAverageCostCents({
        currentStock: -2,
        currentCostCents: 500,
        incomingQuantity: 5,
        incomingUnitCostCents: 900,
      }),
    ).toBe(900);
  });

  it("mantém o custo quando não há entrada", () => {
    expect(
      weightedAverageCostCents({
        currentStock: 10,
        currentCostCents: 500,
        incomingQuantity: 0,
        incomingUnitCostCents: 800,
      }),
    ).toBe(500);
  });
});

describe("quantidades decimais", () => {
  it("converte Decimal do Prisma para number e preserva datas", () => {
    const payload = {
      stock: new Prisma.Decimal("1.500"),
      nested: { quantity: new Prisma.Decimal("2.250") },
      list: [new Prisma.Decimal("0.125")],
      date: new Date("2026-01-01T00:00:00.000Z"),
    };
    const result = serializeDecimals(payload);
    expect(result.stock).toBe(1.5);
    expect(result.nested.quantity).toBe(2.25);
    expect(result.list[0]).toBe(0.125);
    expect(result.date).toBeInstanceOf(Date);
  });

  it("normaliza number, Decimal e nulo com toQuantity", () => {
    expect(toQuantity(3)).toBe(3);
    expect(toQuantity(new Prisma.Decimal("1.125"))).toBe(1.125);
    expect(toQuantity(null)).toBe(0);
    expect(toQuantity(undefined)).toBe(0);
  });
});
