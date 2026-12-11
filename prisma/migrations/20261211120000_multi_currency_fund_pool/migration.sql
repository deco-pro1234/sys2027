-- Multi-currency (single ledger) + fund pool (cash source, distinct from payment method)

ALTER TABLE "CompanyProfile" ADD COLUMN IF NOT EXISTS "ledgerFundPools" TEXT;
ALTER TABLE "CompanyProfile" ADD COLUMN IF NOT EXISTS "baseCurrency" TEXT NOT NULL DEFAULT 'HKD';
ALTER TABLE "CompanyProfile" ADD COLUMN IF NOT EXISTS "ledgerAllowedCurrencies" TEXT;

ALTER TABLE "LedgerEntry" ADD COLUMN IF NOT EXISTS "currency" TEXT NOT NULL DEFAULT 'HKD';
ALTER TABLE "LedgerEntry" ADD COLUMN IF NOT EXISTS "amountBase" DOUBLE PRECISION;
ALTER TABLE "LedgerEntry" ADD COLUMN IF NOT EXISTS "fxRate" DOUBLE PRECISION;
ALTER TABLE "LedgerEntry" ADD COLUMN IF NOT EXISTS "fundPool" TEXT;

ALTER TABLE "PersonalLedgerEntry" ADD COLUMN IF NOT EXISTS "currency" TEXT NOT NULL DEFAULT 'HKD';
ALTER TABLE "PersonalLedgerEntry" ADD COLUMN IF NOT EXISTS "amountBase" DOUBLE PRECISION;
ALTER TABLE "PersonalLedgerEntry" ADD COLUMN IF NOT EXISTS "fxRate" DOUBLE PRECISION;
ALTER TABLE "PersonalLedgerEntry" ADD COLUMN IF NOT EXISTS "fundPool" TEXT;

CREATE INDEX IF NOT EXISTS "LedgerEntry_currency_date_idx" ON "LedgerEntry"("currency", "date");
CREATE INDEX IF NOT EXISTS "PersonalLedgerEntry_userId_currency_date_idx" ON "PersonalLedgerEntry"("userId", "currency", "date");

-- Backfill base amounts for existing rows (treat as HKD @ 1)
UPDATE "LedgerEntry" SET "amountBase" = "amount", "fxRate" = 1 WHERE "amountBase" IS NULL;
UPDATE "PersonalLedgerEntry" SET "amountBase" = "amount", "fxRate" = 1 WHERE "amountBase" IS NULL;
