-- Cuenta regresiva en la página de una colección (ver BrandCollection).
ALTER TABLE "BrandCollection" ADD COLUMN "countdownEndsAt" TIMESTAMP(3),
ADD COLUMN "countdownText" TEXT;
