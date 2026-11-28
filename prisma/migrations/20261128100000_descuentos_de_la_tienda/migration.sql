-- Descuentos de la marca para su tienda: %, monto fijo o envío gratis,
-- con límite de usos y fechas (ver discount-service.ts).
CREATE TYPE "StoreDiscountKind" AS ENUM ('PERCENT', 'AMOUNT', 'FREE_SHIPPING');

CREATE TABLE "StoreDiscount" (
    "id" TEXT NOT NULL,
    "brandId" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "kind" "StoreDiscountKind" NOT NULL,
    "percent" DECIMAL(5,2),
    "amountCents" INTEGER,
    "maxUses" INTEGER,
    "startsAt" TIMESTAMP(3),
    "endsAt" TIMESTAMP(3),
    "active" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "StoreDiscount_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "StoreDiscount_brandId_code_key" ON "StoreDiscount"("brandId", "code");

ALTER TABLE "StoreDiscount" ADD CONSTRAINT "StoreDiscount_brandId_fkey" FOREIGN KEY ("brandId") REFERENCES "BrandProfile"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "StoreOrder" ADD COLUMN "storeDiscountId" TEXT;

CREATE INDEX "StoreOrder_storeDiscountId_idx" ON "StoreOrder"("storeDiscountId");

ALTER TABLE "StoreOrder" ADD CONSTRAINT "StoreOrder_storeDiscountId_fkey" FOREIGN KEY ("storeDiscountId") REFERENCES "StoreDiscount"("id") ON DELETE SET NULL ON UPDATE CASCADE;
