-- Personal note datetime reminders + per-user agenda digest days
ALTER TABLE "User" ADD COLUMN IF NOT EXISTS "personalDigestDays" INTEGER NOT NULL DEFAULT 7;

ALTER TABLE "PersonalNote" ADD COLUMN IF NOT EXISTS "remindBeforeMinutes" INTEGER;
ALTER TABLE "PersonalNote" ADD COLUMN IF NOT EXISTS "remindSentAt" TIMESTAMP(3);
ALTER TABLE "PersonalNote" ADD COLUMN IF NOT EXISTS "dueRemindSentAt" TIMESTAMP(3);

CREATE INDEX IF NOT EXISTS "PersonalNote_remindSentAt_idx" ON "PersonalNote"("remindSentAt");
CREATE INDEX IF NOT EXISTS "PersonalNote_dueRemindSentAt_idx" ON "PersonalNote"("dueRemindSentAt");
