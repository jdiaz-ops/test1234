-- Fotos propias de cada variante (ver ProductVariant.images).
ALTER TABLE "ProductVariant" ADD COLUMN "images" TEXT[] DEFAULT ARRAY[]::TEXT[];
