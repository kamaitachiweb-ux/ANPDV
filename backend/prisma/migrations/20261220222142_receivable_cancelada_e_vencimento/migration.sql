-- Renomeia o status de atraso e adiciona o status de cancelamento do fiado.
-- O fiado cancelado continua no banco: o registro nunca é apagado.
ALTER TYPE "ReceivableStatus" RENAME VALUE 'ATRASADO' TO 'ATRASADA';
ALTER TYPE "ReceivableStatus" ADD VALUE 'CANCELADA';

-- Data do cancelamento por estorno da venda.
ALTER TABLE "accounts_receivable" ADD COLUMN "canceledAt" TIMESTAMP(3);
