-- Pasos de contenido de tienda que se aplican solos al publicar (ver StoreDataStep).
CREATE TABLE "StoreDataStep" (
    "id" TEXT NOT NULL,
    "appliedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "StoreDataStep_pkey" PRIMARY KEY ("id")
);
