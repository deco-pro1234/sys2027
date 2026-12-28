-- Entity as AR/AP settlement counterpart; partial payable payments.
ALTER TABLE "LedgerEntry" ADD COLUMN IF NOT EXISTS "payablePaidAmount" DOUBLE PRECISION NOT NULL DEFAULT 0;

UPDATE "LedgerEntry"
SET "payablePaidAmount" = "amount"
WHERE "payablePaidAt" IS NOT NULL AND "payablePaidAmount" = 0;

ALTER TABLE "PaymentBatch" ADD COLUMN IF NOT EXISTS "payerEntityId" TEXT;

CREATE INDEX IF NOT EXISTS "PaymentBatch_payerEntityId_idx" ON "PaymentBatch"("payerEntityId");

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'PaymentBatch_payerEntityId_fkey'
  ) THEN
    ALTER TABLE "PaymentBatch"
      ADD CONSTRAINT "PaymentBatch_payerEntityId_fkey"
      FOREIGN KEY ("payerEntityId") REFERENCES "Entity"("id")
      ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
END $$;
