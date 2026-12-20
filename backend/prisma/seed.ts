import bcrypt from "bcryptjs";
import { prisma } from "../src/lib/prisma.js";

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
