-- Ledger payment method (post-save editable) + company option list
ALTER TABLE "LedgerEntry" ADD COLUMN IF NOT EXISTS "paymentMethod" TEXT;
ALTER TABLE "CompanyProfile" ADD COLUMN IF NOT EXISTS "ledgerPaymentMethods" TEXT;
