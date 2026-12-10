-- Contacts / personal modules + storefront (additive only)

ALTER TABLE "User" ADD COLUMN IF NOT EXISTS "canUsePersonal" BOOLEAN NOT NULL DEFAULT false;

ALTER TABLE "CompanyProfile" ADD COLUMN IF NOT EXISTS "hideUnpurchasedModules" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "CompanyProfile" ADD COLUMN IF NOT EXISTS "moduleSalesMessage" TEXT;
ALTER TABLE "CompanyProfile" ADD COLUMN IF NOT EXISTS "personalSeatLimit" INTEGER;

CREATE TABLE IF NOT EXISTS "PersonalNote" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "body" TEXT,
    "dueAt" TIMESTAMP(3),
    "completedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "PersonalNote_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "PersonalLedgerEntry" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "type" "LedgerType" NOT NULL,
    "amount" DOUBLE PRECISION NOT NULL,
    "category" TEXT,
    "note" TEXT,
    "date" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "PersonalLedgerEntry_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "PersonalNote_userId_dueAt_idx" ON "PersonalNote"("userId", "dueAt");
CREATE INDEX IF NOT EXISTS "PersonalNote_userId_createdAt_idx" ON "PersonalNote"("userId", "createdAt");
CREATE INDEX IF NOT EXISTS "PersonalLedgerEntry_userId_date_idx" ON "PersonalLedgerEntry"("userId", "date");

DO $$ BEGIN
  ALTER TABLE "PersonalNote" ADD CONSTRAINT "PersonalNote_userId_fkey"
    FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  ALTER TABLE "PersonalLedgerEntry" ADD CONSTRAINT "PersonalLedgerEntry_userId_fkey"
    FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
