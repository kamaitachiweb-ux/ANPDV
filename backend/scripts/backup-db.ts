import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { prisma } from "../src/lib/prisma.js";

const backendRoot = path.resolve(fileURLToPath(new URL("..", import.meta.url)));
const backupDir = path.join(backendRoot, "backups");

/**
 * Backup lógico do banco de demonstração/desenvolvimento.
 * Para produção, use pg_dump ou o backup automático do PostgreSQL gerenciado.
 */
const TABLES = [
  { key: "company", model: "Company" },
  { key: "user", model: "User" },
  { key: "refreshToken", model: "RefreshToken" },
  { key: "customer", model: "Customer" },
  { key: "supplier", model: "Supplier" },
  { key: "product", model: "Product" },
  { key: "cashSession", model: "CashSession" },
  { key: "sale", model: "Sale" },
  { key: "saleItem", model: "SaleItem" },
  { key: "salePayment", model: "SalePayment" },
  { key: "purchase", model: "Purchase" },
  { key: "purchaseItem", model: "PurchaseItem" },
  { key: "accountReceivable", model: "AccountReceivable" },
  { key: "stockMovement", model: "StockMovement" },
  { key: "cashMovement", model: "CashMovement" },
  { key: "auditLog", model: "AuditLog" },
] as const;

type BackupFile = {
  format: "anpdv-backup-v1";
  createdAt: string;
  source: string;
  tables: Record<string, unknown[]>;
};

function safeSource(): string {
  const url = process.env.DATABASE_URL ?? "";
  return url.replace(/:\/\/[^@]+@/, "://***@");
}

async function main() {
  fs.mkdirSync(backupDir, { recursive: true });
  const client = prisma as unknown as Record<
    string,
    { findMany: () => Promise<unknown[]> }
  >;

  const tables: Record<string, unknown[]> = {};
  const counts: Array<{ model: string; rows: number }> = [];

  for (const table of TABLES) {
    const rows = await client[table.key].findMany();
    tables[table.model] = rows;
    counts.push({ model: table.model, rows: rows.length });
  }

  const stamp = new Date().toISOString().replace(/[:.]/g, "-");
  const file = path.join(backupDir, `anpdv-${stamp}.json`);
  const payload: BackupFile = {
    format: "anpdv-backup-v1",
    createdAt: new Date().toISOString(),
    source: safeSource(),
    tables,
  };

  fs.writeFileSync(file, JSON.stringify(payload, null, 2), "utf8");
  const sizeKb = Math.round(fs.statSync(file).size / 1024);

  console.log("");
  console.log("Backup concluído.");
  console.log(`Arquivo: ${file}`);
  console.log(`Tamanho: ${sizeKb} KB`);
  console.log(`Origem:  ${payload.source}`);
  console.log("");
  for (const row of counts) {
    console.log(`  ${row.model.padEnd(20)} ${String(row.rows).padStart(6)} registro(s)`);
  }
  console.log("");
}

main()
  .catch((error) => {
    console.error("Falha no backup:", error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
