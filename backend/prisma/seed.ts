import bcrypt from "bcryptjs";
import { prisma } from "../src/lib/prisma.js";

/** Data (em UTC) de há N dias, usada para espalhar as vendas de demonstração. */
function daysAgo(days: number): Date {
  return new Date(Date.now() - days * 24 * 60 * 60 * 1000);
}

const products = [
  { name: "Arroz Branco 5kg", sku: "ARR001", barcode: "7891000100010", priceCents: 2890, costCents: 2100, stock: 40, minStock: 10, unit: "UN" },
  { name: "Feijão Carioca 1kg", sku: "FEI001", barcode: "7891000100027", priceCents: 890, costCents: 620, stock: 60, minStock: 15, unit: "UN" },
  { name: "Óleo de Soja 900ml", sku: "OLE001", barcode: "7891000100034", priceCents: 749, costCents: 540, stock: 35, minStock: 10, unit: "UN" },
  { name: "Leite Integral 1L", sku: "LEI001", barcode: "7891000100041", priceCents: 549, costCents: 410, stock: 48, minStock: 12, unit: "UN" },
  { name: "Café Torrado 500g", sku: "CAF001", barcode: "7891000100058", priceCents: 1890, costCents: 1350, stock: 25, minStock: 8, unit: "UN" },
  { name: "Açúcar Refinado 1kg", sku: "ACU001", barcode: "7891000100065", priceCents: 499, costCents: 340, stock: 30, minStock: 10, unit: "UN" },
  { name: "Refrigerante Cola 2L", sku: "REF001", barcode: "7891000100072", priceCents: 999, costCents: 700, stock: 36, minStock: 12, unit: "UN" },
  { name: "Água Mineral 500ml", sku: "AGU001", barcode: "7891000100089", priceCents: 299, costCents: 150, stock: 72, minStock: 24, unit: "UN" },
  { name: "Pão de Forma 500g", sku: "PAO001", barcode: "7891000100096", priceCents: 799, costCents: 560, stock: 18, minStock: 6, unit: "UN" },
  { name: "Banana Prata kg", sku: "BAN001", barcode: "7891000100102", priceCents: 649, costCents: 380, stock: 22, minStock: 8, unit: "KG" },
  { name: "Sabonete Glicerinado", sku: "SAB001", barcode: "7891000100119", priceCents: 349, costCents: 190, stock: 50, minStock: 15, unit: "UN" },
  { name: "Detergente Neutro 500ml", sku: "DET001", barcode: "7891000100126", priceCents: 299, costCents: 180, stock: 44, minStock: 12, unit: "UN" },
  { name: "Chocolate ao Leite 90g", sku: "CHO001", barcode: "7891000100133", priceCents: 649, costCents: 420, stock: 28, minStock: 10, unit: "UN" },
  { name: "Biscoito Recheado 140g", sku: "BIS001", barcode: "7891000100140", priceCents: 399, costCents: 250, stock: 3, minStock: 10, unit: "UN" },
];

async function main() {
  console.log("Semeando dados de demonstração...");

  const company = await prisma.company.upsert({
    where: { slug: "mercado-demo" },
    update: {
      subscriptionStatus: "ACTIVE",
      allowNegativeStock: false,
      sellerMaxDiscountPercent: 5,
      managerMaxDiscountPercent: 20,
      adminMaxDiscountPercent: 100,
    },
    create: {
      name: "Mercado Bom Preço",
      slug: "mercado-demo",
      document: "12.345.678/0001-90",
      email: "contato@mercadobompreco.demo",
      phone: "(11) 99999-0000",
      subscriptionStatus: "ACTIVE",
      allowNegativeStock: false,
      sellerMaxDiscountPercent: 5,
      managerMaxDiscountPercent: 20,
      adminMaxDiscountPercent: 100,
    },
  });

  const users = [
    { name: "Ana Administradora", email: "admin@demo.com", password: "admin123", role: "ADMIN" as const },
    { name: "Geraldo Gerente", email: "gerente@demo.com", password: "gerente123", role: "GERENTE" as const },
    { name: "Vera Vendedora", email: "vendedor@demo.com", password: "vendedor123", role: "VENDEDOR" as const },
    { name: "Marcos Vendedor", email: "marcos@demo.com", password: "marcos123", role: "VENDEDOR" as const },
    { name: "Ester Estoquista", email: "estoque@demo.com", password: "estoque123", role: "ESTOQUE" as const },
  ];

  for (const user of users) {
    const passwordHash = await bcrypt.hash(user.password, 10);
    await prisma.user.upsert({
      where: { companyId_email: { companyId: company.id, email: user.email } },
      update: { name: user.name, role: user.role, active: true, passwordHash },
      create: {
        companyId: company.id,
        name: user.name,
        email: user.email,
        role: user.role,
        passwordHash,
      },
    });
  }

  const categories: Record<string, string> = {
    ARR001: "Mercearia",
    FEI001: "Mercearia",
    OLE001: "Mercearia",
    LEI001: "Frios e laticínios",
    CAF001: "Mercearia",
    ACU001: "Mercearia",
    REF001: "Bebidas",
    AGU001: "Bebidas",
    PAO001: "Padaria",
    BAN001: "Hortifruti",
    SAB001: "Higiene",
    DET001: "Limpeza",
    CHO001: "Doces",
    BIS001: "Doces",
  };

  for (const product of products) {
    await prisma.product.upsert({
      where: { companyId_sku: { companyId: company.id, sku: product.sku } },
      update: {
        name: product.name,
        barcode: product.barcode,
        category: categories[product.sku] ?? "Geral",
        priceCents: product.priceCents,
        costCents: product.costCents,
        lastCostCents: product.costCents,
        minStock: product.minStock,
        unit: product.unit,
        active: true,
      },
      create: {
        companyId: company.id,
        category: categories[product.sku] ?? "Geral",
        lastCostCents: product.costCents,
        ...product,
      },
    });
  }

  const supplier = await prisma.supplier.upsert({
    where: { companyId_document: { companyId: company.id, document: "12345678000190" } },
    update: { name: "Distribuidora Central", active: true },
    create: {
      companyId: company.id,
      name: "Distribuidora Central",
      document: "12345678000190",
      phone: "(11) 3333-4444",
      email: "compras@distribuidoracentral.demo",
      notes: "Fornecedor de demonstração para entrada de notas.",
    },
  });

  const customers = [
    {
      name: "Maria Souza",
      document: "12345678901",
      phone: "(11) 98888-1111",
      creditLimitCents: 20_000,
    },
    {
      name: "João Lima",
      document: "98765432100",
      phone: "(11) 97777-2222",
      creditLimitCents: 50_000,
    },
  ];
  for (const customer of customers) {
    await prisma.customer.upsert({
      where: { companyId_document: { companyId: company.id, document: customer.document } },
      update: { name: customer.name, phone: customer.phone, active: true },
      create: { companyId: company.id, ...customer },
    });
  }

  // ------------------------------------------------------------------
  // Vendas de demonstração dos últimos 7 dias (alimentam o dashboard).
  // ------------------------------------------------------------------
  const salesCount = await prisma.sale.count({ where: { companyId: company.id } });
  if (salesCount === 0) {
    const seller = await prisma.user.findUnique({
      where: { companyId_email: { companyId: company.id, email: "vendedor@demo.com" } },
    });
    const maria = await prisma.customer.findUnique({
      where: { companyId_document: { companyId: company.id, document: "12345678901" } },
    });
    const joao = await prisma.customer.findUnique({
      where: { companyId_document: { companyId: company.id, document: "98765432100" } },
    });

    if (seller) {
      // Reaproveita o caixa já aberto do vendedor (o índice único permite
      // apenas uma sessão aberta por operador).
      const existingSession = await prisma.cashSession.findFirst({
        where: { companyId: company.id, userId: seller.id, status: "ABERTO" },
      });
      const session =
        existingSession ??
        (await prisma.cashSession.create({
          data: {
            companyId: company.id,
            userId: seller.id,
            status: "ABERTO",
            openingAmountCents: 10_000,
            openedAt: daysAgo(7),
          },
        }));

      const productRows = await prisma.product.findMany({
        where: { companyId: company.id },
        select: { id: true, sku: true, name: true, priceCents: true, costCents: true, stock: true },
      });
      const bySku = new Map(productRows.map((product) => [product.sku, product]));

      const plan: Array<{
        daysAgo: number;
        customerId?: string;
        items: Array<{ sku: string; quantity: number }>;
        payments: Array<{ method: "DINHEIRO" | "PIX" | "DEBITO" | "CREDITO" | "VENDA_A_PRAZO"; share: number }>;
        canceled?: boolean;
      }> = [
        {
          daysAgo: 6,
          items: [
            { sku: "ARR001", quantity: 2 },
            { sku: "LEI001", quantity: 1 },
          ],
          payments: [{ method: "DINHEIRO", share: 1 }],
        },
        {
          daysAgo: 5,
          items: [
            { sku: "CAF001", quantity: 1 },
            { sku: "PAO001", quantity: 2 },
          ],
          payments: [
            { method: "PIX", share: 0.6 },
            { method: "DEBITO", share: 0.4 },
          ],
        },
        {
          daysAgo: 4,
          customerId: maria?.id,
          items: [{ sku: "BAN001", quantity: 1.5 }],
          payments: [{ method: "VENDA_A_PRAZO", share: 1 }],
        },
        {
          daysAgo: 3,
          items: [
            { sku: "AGU001", quantity: 6 },
            { sku: "BIS001", quantity: 2 },
          ],
          payments: [{ method: "DINHEIRO", share: 1 }],
        },
        {
          daysAgo: 2,
          customerId: joao?.id,
          items: [
            { sku: "CHO001", quantity: 3 },
            { sku: "REF001", quantity: 2 },
          ],
          payments: [
            { method: "CREDITO", share: 0.5 },
            { method: "PIX", share: 0.5 },
          ],
        },
        {
          daysAgo: 1,
          items: [
            { sku: "FEI001", quantity: 2 },
            { sku: "DET001", quantity: 1 },
            { sku: "SAB001", quantity: 1 },
          ],
          payments: [{ method: "DINHEIRO", share: 1 }],
          canceled: true,
        },
      ];

      let sequence = 0;
      for (const entry of plan) {
        const createdAt = daysAgo(entry.daysAgo);
        const items = entry.items
          .map((item) => {
            const product = bySku.get(item.sku);
            if (!product) return null;
            const totalCents = Math.round(product.priceCents * item.quantity);
            return {
              productId: product.id,
              productName: product.name,
              quantity: item.quantity,
              unitPriceCents: product.priceCents,
              unitCostCents: product.costCents,
              discountCents: 0,
              totalCents,
            };
          })
          .filter((item): item is NonNullable<typeof item> => item !== null);
        if (items.length === 0) continue;

        const subtotalCents = items.reduce((acc, item) => acc + item.totalCents, 0);
        const costTotalCents = items.reduce(
          (acc, item) => acc + Math.round(item.unitCostCents * item.quantity),
          0,
        );
        const totalCents = subtotalCents;
        const profitCents = totalCents - costTotalCents;

        sequence += 1;
        const sale = await prisma.sale.create({
          data: {
            companyId: company.id,
            number: sequence,
            cashSessionId: session.id,
            userId: seller.id,
            customerId: entry.customerId ?? null,
            status: entry.canceled ? "CANCELADA" : "CONCLUIDA",
            subtotalCents,
            discountCents: 0,
            totalCents,
            costTotalCents,
            profitCents,
            changeCents: 0,
            createdAt,
            canceledAt: entry.canceled ? createdAt : null,
            canceledByUserId: entry.canceled ? seller.id : null,
            cancelReason: entry.canceled ? "Cliente desistiu da compra no caixa" : null,
            items: { create: items },
          },
        });

        if (!entry.canceled) {
          let remaining = totalCents;
          for (const [index, payment] of entry.payments.entries()) {
            const amountCents =
              index === entry.payments.length - 1
                ? remaining
                : Math.round(totalCents * payment.share);
            remaining -= amountCents;
            if (amountCents <= 0) continue;
            await prisma.salePayment.create({
              data: {
                saleId: sale.id,
                method: payment.method,
                amountCents,
                receivedCents: payment.method === "DINHEIRO" ? amountCents : null,
                changeCents: 0,
                installments: payment.method === "CREDITO" ? 3 : null,
              },
            });
            if (payment.method === "DINHEIRO") {
              await prisma.cashMovement.create({
                data: {
                  companyId: company.id,
                  cashSessionId: session.id,
                  userId: seller.id,
                  type: "VENDA",
                  amountCents,
                  paymentMethod: "DINHEIRO",
                  saleId: sale.id,
                  reason: `Venda #${String(sale.number).padStart(6, "0")}`,
                  createdAt,
                },
              });
            }
          }

          if (entry.payments.some((payment) => payment.method === "VENDA_A_PRAZO")) {
            await prisma.accountReceivable.create({
              data: {
                companyId: company.id,
                customerId: entry.customerId ?? maria?.id ?? joao?.id ?? "",
                saleId: sale.id,
                amountCents: totalCents,
                paidCents: 0,
                dueDate: new Date(createdAt.getTime() + 15 * 86400000),
                status: "EM_ABERTO",
                installments: 1,
                createdAt,
              },
            });
          }

          for (const item of items) {
            await prisma.stockMovement.create({
              data: {
                companyId: company.id,
                productId: item.productId,
                userId: seller.id,
                type: "VENDA",
                quantity: item.quantity,
                previousStock: item.quantity,
                newStock: 0,
                unitCostCents: item.unitCostCents,
                totalCostCents: Math.round(item.unitCostCents * item.quantity),
                reason: `Venda #${String(sale.number).padStart(6, "0")}`,
                saleId: sale.id,
                createdAt,
              },
            });
            await prisma.product.update({
              where: { id: item.productId },
              data: { stock: { decrement: item.quantity } },
            });
          }
        }

        await prisma.auditLog.create({
          data: {
            companyId: company.id,
            userId: seller.id,
            action: entry.canceled ? "VENDA_CANCELADA" : "VENDA_CONCLUIDA",
            entity: "SALE",
            entityId: sale.id,
            metadata: {
              number: sale.number,
              totalCents,
              reason: entry.canceled ? "Cliente desistiu da compra no caixa" : undefined,
            },
            createdAt,
          },
        });
      }

      await prisma.company.update({
        where: { id: company.id },
        data: { saleSequence: sequence },
      });
    }
  }

  console.log("");
  console.log("Seed concluído.");
  console.log("Empresa: mercado-demo");
  console.log("  admin@demo.com    / admin123     (ADMIN)");
  console.log("  gerente@demo.com  / gerente123   (GERENTE)");
  console.log("  vendedor@demo.com / vendedor123  (VENDEDOR)");
  console.log("  marcos@demo.com   / marcos123    (VENDEDOR)");
  console.log("  estoque@demo.com  / estoque123   (ESTOQUE)");
  console.log(`Fornecedor demo: ${supplier.name}`);
  console.log("Clientes demo: Maria Souza e João Lima (com limite de crédito)");
  console.log("");
  console.log("Obs.: o seed não abre caixa. Abra o caixa no sistema antes de vender.");
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
