-- CreateTable
CREATE TABLE "StoreInterest" (
    "id" TEXT NOT NULL,
    "brandId" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "key" TEXT NOT NULL,
    "label" TEXT NOT NULL,
    "count" INTEGER NOT NULL DEFAULT 1,
    "lastSeenAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "StoreInterest_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "MarketingSend" (
    "id" TEXT NOT NULL,
    "brandId" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "flowKey" TEXT NOT NULL,
    "dedupeKey" TEXT NOT NULL,
    "status" TEXT NOT NULL,
    "error" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "MarketingSend_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "StoreMarketingSetting" (
    "id" TEXT NOT NULL,
    "brandId" TEXT NOT NULL,
    "enabled" BOOLEAN NOT NULL DEFAULT false,
    "welcome" BOOLEAN NOT NULL DEFAULT true,
    "abandonedCart" BOOLEAN NOT NULL DEFAULT true,
    "browse" BOOLEAN NOT NULL DEFAULT true,
    "postPurchase" BOOLEAN NOT NULL DEFAULT true,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "StoreMarketingSetting_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "StoreInterest_brandId_lastSeenAt_idx" ON "StoreInterest"("brandId", "lastSeenAt");

-- CreateIndex
CREATE UNIQUE INDEX "StoreInterest_brandId_email_kind_key_key" ON "StoreInterest"("brandId", "email", "kind", "key");

-- CreateIndex
CREATE INDEX "MarketingSend_brandId_email_createdAt_idx" ON "MarketingSend"("brandId", "email", "createdAt");

-- CreateIndex
CREATE INDEX "MarketingSend_brandId_flowKey_createdAt_idx" ON "MarketingSend"("brandId", "flowKey", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "MarketingSend_brandId_email_dedupeKey_key" ON "MarketingSend"("brandId", "email", "dedupeKey");

-- CreateIndex
CREATE UNIQUE INDEX "StoreMarketingSetting_brandId_key" ON "StoreMarketingSetting"("brandId");

-- AddForeignKey
ALTER TABLE "StoreInterest" ADD CONSTRAINT "StoreInterest_brandId_fkey" FOREIGN KEY ("brandId") REFERENCES "BrandProfile"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MarketingSend" ADD CONSTRAINT "MarketingSend_brandId_fkey" FOREIGN KEY ("brandId") REFERENCES "BrandProfile"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StoreMarketingSetting" ADD CONSTRAINT "StoreMarketingSetting_brandId_fkey" FOREIGN KEY ("brandId") REFERENCES "BrandProfile"("id") ON DELETE CASCADE ON UPDATE CASCADE;
