-- CreateEnum
CREATE TYPE "EntityTaskStatus" AS ENUM ('OPEN', 'DONE');

-- CreateEnum
CREATE TYPE "EntityContractStatus" AS ENUM ('DRAFT', 'ACTIVE', 'EXPIRED', 'TERMINATED');

-- CreateEnum
CREATE TYPE "EntityMemberRole" AS ENUM ('VIEW', 'EDIT');

-- AlterTable
ALTER TABLE "Attachment" ADD COLUMN "entityContractId" TEXT;

-- CreateTable
CREATE TABLE "EntityTask" (
    "id" TEXT NOT NULL,
    "entityId" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "content" TEXT,
    "dueAt" TIMESTAMP(3),
    "status" "EntityTaskStatus" NOT NULL DEFAULT 'OPEN',
    "assigneeId" TEXT,
    "completedAt" TIMESTAMP(3),
    "createdById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "EntityTask_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "EntityContract" (
    "id" TEXT NOT NULL,
    "entityId" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "counterparty" TEXT,
    "startAt" TIMESTAMP(3),
    "endAt" TIMESTAMP(3),
    "status" "EntityContractStatus" NOT NULL DEFAULT 'DRAFT',
    "note" TEXT,
    "createdById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "EntityContract_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "EntityMember" (
    "id" TEXT NOT NULL,
    "entityId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "role" "EntityMemberRole" NOT NULL DEFAULT 'VIEW',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "EntityMember_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "EntityTask_entityId_status_dueAt_idx" ON "EntityTask"("entityId", "status", "dueAt");

-- CreateIndex
CREATE INDEX "EntityTask_dueAt_status_idx" ON "EntityTask"("dueAt", "status");

-- CreateIndex
CREATE INDEX "EntityTask_assigneeId_idx" ON "EntityTask"("assigneeId");

-- CreateIndex
CREATE INDEX "EntityContract_entityId_status_endAt_idx" ON "EntityContract"("entityId", "status", "endAt");

-- CreateIndex
CREATE INDEX "EntityMember_userId_idx" ON "EntityMember"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "EntityMember_entityId_userId_key" ON "EntityMember"("entityId", "userId");

-- CreateIndex
CREATE INDEX "Attachment_entityContractId_idx" ON "Attachment"("entityContractId");

-- AddForeignKey
ALTER TABLE "Attachment" ADD CONSTRAINT "Attachment_entityContractId_fkey" FOREIGN KEY ("entityContractId") REFERENCES "EntityContract"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EntityTask" ADD CONSTRAINT "EntityTask_entityId_fkey" FOREIGN KEY ("entityId") REFERENCES "Entity"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EntityTask" ADD CONSTRAINT "EntityTask_assigneeId_fkey" FOREIGN KEY ("assigneeId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EntityTask" ADD CONSTRAINT "EntityTask_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EntityContract" ADD CONSTRAINT "EntityContract_entityId_fkey" FOREIGN KEY ("entityId") REFERENCES "Entity"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EntityContract" ADD CONSTRAINT "EntityContract_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EntityMember" ADD CONSTRAINT "EntityMember_entityId_fkey" FOREIGN KEY ("entityId") REFERENCES "Entity"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EntityMember" ADD CONSTRAINT "EntityMember_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
