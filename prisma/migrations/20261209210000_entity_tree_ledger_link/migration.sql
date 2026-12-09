-- Entity tree (L1–L3) + direct ledger/receivable/recurring entityId links
ALTER TABLE "Entity" ADD COLUMN IF NOT EXISTS "depth" INTEGER NOT NULL DEFAULT 1;
ALTER TABLE "Entity" ADD COLUMN IF NOT EXISTS "parentId" TEXT;

DO $$ BEGIN
  ALTER TABLE "Entity" ADD CONSTRAINT "Entity_parentId_fkey"
    FOREIGN KEY ("parentId") REFERENCES "Entity"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

CREATE INDEX IF NOT EXISTS "Entity_parentId_depth_idx" ON "Entity"("parentId", "depth");
CREATE INDEX IF NOT EXISTS "Entity_depth_status_idx" ON "Entity"("depth", "status");

ALTER TABLE "LedgerEntry" ADD COLUMN IF NOT EXISTS "entityId" TEXT;
DO $$ BEGIN
  ALTER TABLE "LedgerEntry" ADD CONSTRAINT "LedgerEntry_entityId_fkey"
    FOREIGN KEY ("entityId") REFERENCES "Entity"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
CREATE INDEX IF NOT EXISTS "LedgerEntry_entityId_date_idx" ON "LedgerEntry"("entityId", "date");

ALTER TABLE "LedgerRecurringRule" ADD COLUMN IF NOT EXISTS "entityId" TEXT;
DO $$ BEGIN
  ALTER TABLE "LedgerRecurringRule" ADD CONSTRAINT "LedgerRecurringRule_entityId_fkey"
    FOREIGN KEY ("entityId") REFERENCES "Entity"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
CREATE INDEX IF NOT EXISTS "LedgerRecurringRule_entityId_idx" ON "LedgerRecurringRule"("entityId");

ALTER TABLE "Receivable" ADD COLUMN IF NOT EXISTS "entityId" TEXT;
DO $$ BEGIN
  ALTER TABLE "Receivable" ADD CONSTRAINT "Receivable_entityId_fkey"
    FOREIGN KEY ("entityId") REFERENCES "Entity"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
CREATE INDEX IF NOT EXISTS "Receivable_entityId_idx" ON "Receivable"("entityId");

-- Existing entities are roots
UPDATE "Entity" SET "depth" = 1 WHERE "parentId" IS NULL;
