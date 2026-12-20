-- AlterTable
ALTER TABLE "CashSession" ADD COLUMN     "closingSnapshot" JSONB;

-- Garante no máximo um caixa aberto por operador (índice parcial do PostgreSQL).
CREATE UNIQUE INDEX IF NOT EXISTS "CashSession_one_open_per_user"
  ON "CashSession" ("companyId", "userId")
  WHERE "status" = 'ABERTO';
