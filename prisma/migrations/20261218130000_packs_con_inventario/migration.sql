-- Packs y kits cuyo inventario sale del de sus productos (ver ProductBundleItem).
CREATE TABLE "ProductBundleItem" (
    "id" TEXT NOT NULL,
    "bundleProductId" TEXT NOT NULL,
    "bundleVariantId" TEXT,
    "componentProductId" TEXT NOT NULL,
    "componentVariantId" TEXT,
    "quantity" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ProductBundleItem_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "ProductBundleItem_unique" ON "ProductBundleItem"("bundleProductId", "bundleVariantId", "componentProductId", "componentVariantId");

CREATE INDEX "ProductBundleItem_componentProductId_idx" ON "ProductBundleItem"("componentProductId");

ALTER TABLE "ProductBundleItem" ADD CONSTRAINT "ProductBundleItem_bundleProductId_fkey" FOREIGN KEY ("bundleProductId") REFERENCES "Product"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "ProductBundleItem" ADD CONSTRAINT "ProductBundleItem_componentProductId_fkey" FOREIGN KEY ("componentProductId") REFERENCES "Product"("id") ON DELETE CASCADE ON UPDATE CASCADE;
