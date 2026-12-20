import fs from "node:fs";
import path from "node:path";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../src/generated/prisma/client.js";
import { prisma } from "../src/lib/prisma.js";

/**
 * Restaura um backup lógico gerado por backup-db.ts.
 *
 * Uso:
 *   npm run db:restore -- backups/anpdv-....json --yes
 *   npm run db:restore -- backups/anpdv-....json --yes --target-url="postgresql://..."
 *
 * ATENÇÃO: apaga os dados das tabelas do backup no banco de destino.
 * Para produção, use pg_restore/backup gerenciado.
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

function argValue(name: string): string | undefined {
  const prefix = `--${name}=`;
  return process.argv.find((arg) => arg.startsWith(prefix))?.slice(prefix.length);
}

async function main() {
  const file = process.argv[2];
  const confirmed = process.argv.includes("--yes");
  const targetUrl = argValue("target-url");

  if (!file || !confirmed) {
    console.error(
      "Uso: npm run db:restore -- <arquivo.json> --yes [--target-url=postgresql://...]",
    );
    process.exitCode = 1;
    return;
  }

  const absolute = path.isAbsolute(file) ? file : path.resolve(process.cwd(), file);
  if (!fs.existsSync(absolute)) {
    throw new Error(`Backup não encontrado: ${absolute}`);
  }

  const payload = JSON.parse(fs.readFileSync(absolute, "utf8")) as BackupFile;
  if (payload.format !== "anpdv-backup-v1") {
    throw new Error("Formato de backup não reconhecido.");
  }

  const target = targetUrl
    ? new PrismaClient({ adapter: new PrismaPg({ connectionString: targetUrl }) })
    : prisma;
  const client = target as unknown as Record<
    string,
    {
      deleteMany: () => Promise<{ count: number }>;
      createMany: (args: { data: unknown[] }) => Promise<{ count: number }>;
      count: () => Promise<number>;
    }
  >;

  try {
    console.log("");
    console.log(`Restaurando ${absolute}`);
    console.log(targetUrl ? `Destino: ${targetUrl.replace(/:\/\/[^@]+@/, "://***@")}` : "Destino: banco atual (DATABASE_URL)");
    console.log("");

    for (const table of [...TABLES].reverse()) {
      await client[table.key].deleteMany();
    }

    for (const table of TABLES) {
      const rows = payload.tables[table.model] ?? [];
      for (let index = 0; index < rows.length; index += 500) {
        await client[table.key].createMany({
          data: rows.slice(index, index + 500),
        });
      }
      console.log(`  ${table.model.padEnd(20)} ${String(rows.length).padStart(6)} registro(s)`);
    }

    console.log("");
    console.log("Conferência de contagens:");
    for (const table of TABLES) {
      const expected = payload.tables[table.model]?.length ?? 0;
      const actual = await client[table.key].count();
      const status = actual === expected ? "OK" : `DIVERGENTE (${actual})`;
      console.log(`  ${table.model.padEnd(20)} ${status}`);
      if (actual !== expected) {
        throw new Error(`Contagem divergente em ${table.model}.`);
      }
    }

    console.log("");
    console.log("Restore concluído e conferido.");
  } finally {
    if (targetUrl) await target.$disconnect();
  }
}

main()
  .catch((error) => {
    console.error("Falha no restore:", error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
