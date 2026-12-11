-- Recurring rules carry currency / FX / fund pool into posted LedgerEntry
ALTER TABLE "LedgerRecurringRule" ADD COLUMN IF NOT EXISTS "currency" TEXT NOT NULL DEFAULT 'HKD';
ALTER TABLE "LedgerRecurringRule" ADD COLUMN IF NOT EXISTS "fxRate" DOUBLE PRECISION;
ALTER TABLE "LedgerRecurringRule" ADD COLUMN IF NOT EXISTS "fundPool" TEXT;

UPDATE "LedgerRecurringRule" SET "fxRate" = 1 WHERE "fxRate" IS NULL;
