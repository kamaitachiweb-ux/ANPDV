-- Status do fiado: EM_ABERTO, PARCIAL, PAGA, ATRASADA e CANCELADA.
-- As renomeações preservam os registros existentes.
ALTER TYPE "ReceivableStatus" RENAME VALUE 'PENDENTE' TO 'EM_ABERTO';
ALTER TYPE "ReceivableStatus" RENAME VALUE 'PAGO' TO 'PAGA';
ALTER TYPE "ReceivableStatus" ADD VALUE 'PARCIAL';

-- Valor já recebido (baixas parciais) e sequencial de recibos.
ALTER TABLE "accounts_receivable" ADD COLUMN "paidCents" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "accounts_receivable" ALTER COLUMN "status" SET DEFAULT 'EM_ABERTO';
ALTER TABLE "Company" ADD COLUMN "receivableSequence" INTEGER NOT NULL DEFAULT 0;

-- Baixas (totais ou parciais) com recibo numerado por empresa.
CREATE TABLE "receivable_payments" (
    "id" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "receivableId" TEXT NOT NULL,
    "cashSessionId" TEXT,
    "userId" TEXT NOT NULL,
    "receiptNumber" INTEGER NOT NULL,
    "amountCents" INTEGER NOT NULL,
    "method" "PaymentMethod" NOT NULL,
    "note" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "receivable_payments_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "receivable_payments_companyId_createdAt_idx" ON "receivable_payments"("companyId", "createdAt");
CREATE INDEX "receivable_payments_receivableId_createdAt_idx" ON "receivable_payments"("receivableId", "createdAt");
CREATE UNIQUE INDEX "receivable_payments_companyId_receiptNumber_key" ON "receivable_payments"("companyId", "receiptNumber");

ALTER TABLE "receivable_payments" ADD CONSTRAINT "receivable_payments_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "receivable_payments" ADD CONSTRAINT "receivable_payments_receivableId_fkey" FOREIGN KEY ("receivableId") REFERENCES "accounts_receivable"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "receivable_payments" ADD CONSTRAINT "receivable_payments_cashSessionId_fkey" FOREIGN KEY ("cashSessionId") REFERENCES "CashSession"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "receivable_payments" ADD CONSTRAINT "receivable_payments_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
