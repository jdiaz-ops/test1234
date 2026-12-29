-- CreateTable
CREATE TABLE "MarketingTemplate" (
    "id" TEXT NOT NULL,
    "brandId" TEXT NOT NULL,
    "flowKey" TEXT NOT NULL,
    "subject" TEXT,
    "preheader" TEXT,
    "title" TEXT,
    "intro" TEXT,
    "cta" TEXT,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "MarketingTemplate_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "MarketingTemplate_brandId_flowKey_key" ON "MarketingTemplate"("brandId", "flowKey");

-- AddForeignKey
ALTER TABLE "MarketingTemplate" ADD CONSTRAINT "MarketingTemplate_brandId_fkey" FOREIGN KEY ("brandId") REFERENCES "BrandProfile"("id") ON DELETE CASCADE ON UPDATE CASCADE;
