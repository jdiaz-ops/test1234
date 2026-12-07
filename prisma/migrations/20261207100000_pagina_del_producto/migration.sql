-- Opciones de la página del producto: "Qué incluye", cuenta regresiva y
-- descripción con letra grande (ver Product).
ALTER TABLE "Product" ADD COLUMN "includesTitle" TEXT,
ADD COLUMN "includesItems" TEXT[] DEFAULT ARRAY[]::TEXT[],
ADD COLUMN "countdownEndsAt" TIMESTAMP(3),
ADD COLUMN "countdownText" TEXT,
ADD COLUMN "largeDescription" BOOLEAN NOT NULL DEFAULT false;
