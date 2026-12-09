-- Recurring ledger rules + due occurrences (confirm before posting to Ledger)
CREATE TYPE "RecurringIntervalUnit" AS ENUM ('DAY', 'WEEK', 'MONTH', 'YEAR');
CREATE TYPE "RecurringOccurrenceStatus" AS ENUM ('DUE', 'POSTED', 'SKIPPED', 'SNOOZED');

CREATE TABLE "LedgerRecurringRule" (
    "id" TEXT NOT NULL,
    "type" "LedgerType" NOT NULL,
    "category" TEXT NOT NULL,
    "content" TEXT,
    "note" TEXT,
    "amount" DOUBLE PRECISION NOT NULL,
    "projectId" TEXT,
    "isPayable" BOOLEAN NOT NULL DEFAULT false,
    "paymentMethod" TEXT,
    "intervalUnit" "RecurringIntervalUnit" NOT NULL,
    "intervalCount" INTEGER NOT NULL DEFAULT 1,
    "startDate" TIMESTAMP(3) NOT NULL,
    "endDate" TIMESTAMP(3),
    "remindDaysBefore" INTEGER NOT NULL DEFAULT 0,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "nextDueDate" TIMESTAMP(3) NOT NULL,
    "createdById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "LedgerRecurringRule_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "LedgerRecurringOccurrence" (
    "id" TEXT NOT NULL,
    "ruleId" TEXT NOT NULL,
    "dueDate" TIMESTAMP(3) NOT NULL,
    "amount" DOUBLE PRECISION NOT NULL,
    "status" "RecurringOccurrenceStatus" NOT NULL DEFAULT 'DUE',
    "ledgerEntryId" TEXT,
    "skippedReason" TEXT,
    "snoozedUntil" TIMESTAMP(3),
    "postedAt" TIMESTAMP(3),
    "postedById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "LedgerRecurringOccurrence_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "LedgerRecurringRule_active_nextDueDate_idx" ON "LedgerRecurringRule"("active", "nextDueDate");
CREATE INDEX "LedgerRecurringRule_projectId_idx" ON "LedgerRecurringRule"("projectId");
CREATE INDEX "LedgerRecurringRule_type_active_idx" ON "LedgerRecurringRule"("type", "active");

CREATE UNIQUE INDEX "LedgerRecurringOccurrence_ledgerEntryId_key" ON "LedgerRecurringOccurrence"("ledgerEntryId");
CREATE UNIQUE INDEX "LedgerRecurringOccurrence_ruleId_dueDate_key" ON "LedgerRecurringOccurrence"("ruleId", "dueDate");
CREATE INDEX "LedgerRecurringOccurrence_status_dueDate_idx" ON "LedgerRecurringOccurrence"("status", "dueDate");
CREATE INDEX "LedgerRecurringOccurrence_ruleId_status_idx" ON "LedgerRecurringOccurrence"("ruleId", "status");

ALTER TABLE "LedgerRecurringRule" ADD CONSTRAINT "LedgerRecurringRule_projectId_fkey"
  FOREIGN KEY ("projectId") REFERENCES "Project"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "LedgerRecurringRule" ADD CONSTRAINT "LedgerRecurringRule_createdById_fkey"
  FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "LedgerRecurringOccurrence" ADD CONSTRAINT "LedgerRecurringOccurrence_ruleId_fkey"
  FOREIGN KEY ("ruleId") REFERENCES "LedgerRecurringRule"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "LedgerRecurringOccurrence" ADD CONSTRAINT "LedgerRecurringOccurrence_ledgerEntryId_fkey"
  FOREIGN KEY ("ledgerEntryId") REFERENCES "LedgerEntry"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "LedgerRecurringOccurrence" ADD CONSTRAINT "LedgerRecurringOccurrence_postedById_fkey"
  FOREIGN KEY ("postedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
