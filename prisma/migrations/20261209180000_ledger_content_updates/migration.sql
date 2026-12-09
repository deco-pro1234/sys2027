-- Ledger content (short origin summary) + append-only status updates
ALTER TABLE "LedgerEntry" ADD COLUMN IF NOT EXISTS "content" TEXT;

CREATE TABLE IF NOT EXISTS "LedgerEntryUpdate" (
    "id" TEXT NOT NULL,
    "ledgerEntryId" TEXT NOT NULL,
    "authorId" TEXT NOT NULL,
    "body" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "LedgerEntryUpdate_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "LedgerEntryUpdate_ledgerEntryId_createdAt_idx" ON "LedgerEntryUpdate"("ledgerEntryId", "createdAt");

DO $$ BEGIN
  ALTER TABLE "LedgerEntryUpdate" ADD CONSTRAINT "LedgerEntryUpdate_ledgerEntryId_fkey"
    FOREIGN KEY ("ledgerEntryId") REFERENCES "LedgerEntry"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  ALTER TABLE "LedgerEntryUpdate" ADD CONSTRAINT "LedgerEntryUpdate_authorId_fkey"
    FOREIGN KEY ("authorId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
