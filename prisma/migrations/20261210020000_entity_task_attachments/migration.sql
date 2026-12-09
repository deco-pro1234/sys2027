-- AlterTable
ALTER TABLE "Attachment" ADD COLUMN "entityTaskId" TEXT;

-- CreateIndex
CREATE INDEX "Attachment_entityTaskId_idx" ON "Attachment"("entityTaskId");

-- AddForeignKey
ALTER TABLE "Attachment" ADD CONSTRAINT "Attachment_entityTaskId_fkey" FOREIGN KEY ("entityTaskId") REFERENCES "EntityTask"("id") ON DELETE CASCADE ON UPDATE CASCADE;
