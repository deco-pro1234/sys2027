-- AlterTable
ALTER TABLE "QuoteLine" ADD COLUMN "workDate" TIMESTAMP(3);
ALTER TABLE "QuoteLine" ADD COLUMN "location" TEXT;

-- CreateIndex
CREATE INDEX "QuoteLine_workDate_idx" ON "QuoteLine"("workDate");
