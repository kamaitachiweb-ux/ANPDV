-- Índice para o agregador de contas a pagar (pendentes por vencimento).
CREATE INDEX "Purchase_companyId_paymentStatus_dueDate_idx" ON "Purchase"("companyId", "paymentStatus", "dueDate");
