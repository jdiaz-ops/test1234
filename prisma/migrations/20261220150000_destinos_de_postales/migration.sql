-- CreateTable
CREATE TABLE "ProductDestination" (
    "id" TEXT NOT NULL,
    "brandId" TEXT NOT NULL,
    "productId" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "kind" TEXT NOT NULL DEFAULT 'ciudad',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ProductDestination_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "ProductDestination_brandId_slug_idx" ON "ProductDestination"("brandId", "slug");

-- CreateIndex
CREATE UNIQUE INDEX "ProductDestination_productId_slug_key" ON "ProductDestination"("productId", "slug");

-- AddForeignKey
ALTER TABLE "ProductDestination" ADD CONSTRAINT "ProductDestination_productId_fkey" FOREIGN KEY ("productId") REFERENCES "Product"("id") ON DELETE CASCADE ON UPDATE CASCADE;
