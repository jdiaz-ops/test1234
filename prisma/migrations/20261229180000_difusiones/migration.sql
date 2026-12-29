-- CreateTable
CREATE TABLE "MarketingBroadcast" (
    "id" TEXT NOT NULL,
    "brandId" TEXT NOT NULL,
    "subject" TEXT NOT NULL,
    "preheader" TEXT,
    "title" TEXT NOT NULL,
    "body" TEXT NOT NULL,
    "imageUrl" TEXT,
    "ctaLabel" TEXT NOT NULL,
    "ctaUrl" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'DRAFT',
    "totalRecipients" INTEGER NOT NULL DEFAULT 0,
    "startedAt" TIMESTAMP(3),
    "finishedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "MarketingBroadcast_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "MarketingBroadcast_brandId_createdAt_idx" ON "MarketingBroadcast"("brandId", "createdAt");

-- CreateIndex
CREATE INDEX "MarketingBroadcast_status_idx" ON "MarketingBroadcast"("status");

-- AddForeignKey
ALTER TABLE "MarketingBroadcast" ADD CONSTRAINT "MarketingBroadcast_brandId_fkey" FOREIGN KEY ("brandId") REFERENCES "BrandProfile"("id") ON DELETE CASCADE ON UPDATE CASCADE;
