-- AlterTable
ALTER TABLE "Product" ALTER COLUMN "stock" SET DATA TYPE DECIMAL(12,3),
ALTER COLUMN "minStock" SET DATA TYPE DECIMAL(12,3);

-- AlterTable
ALTER TABLE "PurchaseItem" ALTER COLUMN "quantity" SET DATA TYPE DECIMAL(12,3);

-- AlterTable
ALTER TABLE "SaleItem" ALTER COLUMN "quantity" SET DATA TYPE DECIMAL(12,3);

-- AlterTable
ALTER TABLE "StockMovement" ALTER COLUMN "quantity" SET DATA TYPE DECIMAL(12,3),
ALTER COLUMN "previousStock" SET DATA TYPE DECIMAL(12,3),
ALTER COLUMN "newStock" SET DATA TYPE DECIMAL(12,3);

-- CreateIndex
CREATE INDEX "AuditLog_companyId_action_createdAt_idx" ON "AuditLog"("companyId", "action", "createdAt");

-- CreateIndex
CREATE INDEX "Product_companyId_active_stock_idx" ON "Product"("companyId", "active", "stock");

-- CreateIndex
CREATE INDEX "Sale_companyId_status_createdAt_idx" ON "Sale"("companyId", "status", "createdAt");

-- CreateIndex
CREATE INDEX "Sale_companyId_userId_createdAt_idx" ON "Sale"("companyId", "userId", "createdAt");

-- CreateIndex
CREATE INDEX "SalePayment_saleId_method_idx" ON "SalePayment"("saleId", "method");

-- CreateIndex
CREATE INDEX "accounts_receivable_companyId_customerId_status_idx" ON "accounts_receivable"("companyId", "customerId", "status");

