-- Suscritos a correos: desde cuándo y por dónde llegaron (ver StoreCustomer).
ALTER TABLE "StoreCustomer" ADD COLUMN "subscribedAt" TIMESTAMP(3),
ADD COLUMN "subscribeSource" TEXT;

-- Los que ya estaban suscritos: su origen se deduce de cómo nacieron.
UPDATE "StoreCustomer" SET "subscribedAt" = "createdAt", "subscribeSource" = CASE WHEN "importedAt" IS NOT NULL THEN 'importado' ELSE 'checkout' END WHERE "emailSubscribed" = true;
