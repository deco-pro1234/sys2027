-- CreateTable
CREATE TABLE "EntityContact" (
    "id" TEXT NOT NULL,
    "entityId" TEXT NOT NULL,
    "customerId" TEXT NOT NULL,
    "roleLabel" TEXT,
    "note" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "EntityContact_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "EntityContact_customerId_idx" ON "EntityContact"("customerId");

-- CreateIndex
CREATE INDEX "EntityContact_entityId_createdAt_idx" ON "EntityContact"("entityId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "EntityContact_entityId_customerId_key" ON "EntityContact"("entityId", "customerId");

-- AddForeignKey
ALTER TABLE "EntityContact" ADD CONSTRAINT "EntityContact_entityId_fkey" FOREIGN KEY ("entityId") REFERENCES "Entity"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EntityContact" ADD CONSTRAINT "EntityContact_customerId_fkey" FOREIGN KEY ("customerId") REFERENCES "Customer"("id") ON DELETE CASCADE ON UPDATE CASCADE;
