-- CreateEnum
CREATE TYPE "StoreSearchRequestStatus" AS ENUM ('NEW', 'STUDYING', 'DONE');

-- CreateTable
CREATE TABLE "StoreSearchTerm" (
    "id" TEXT NOT NULL,
    "brandId" TEXT NOT NULL,
    "term" TEXT NOT NULL,
    "count" INTEGER NOT NULL DEFAULT 1,
    "lastAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "StoreSearchTerm_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "StoreSearchRequest" (
    "id" TEXT NOT NULL,
    "brandId" TEXT NOT NULL,
    "term" TEXT NOT NULL,
    "idea" TEXT,
    "email" TEXT,
    "consentAt" TIMESTAMP(3),
    "status" "StoreSearchRequestStatus" NOT NULL DEFAULT 'NEW',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "StoreSearchRequest_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "StoreSearchTerm_brandId_count_idx" ON "StoreSearchTerm"("brandId", "count");

-- CreateIndex
CREATE UNIQUE INDEX "StoreSearchTerm_brandId_term_key" ON "StoreSearchTerm"("brandId", "term");

-- CreateIndex
CREATE INDEX "StoreSearchRequest_brandId_createdAt_idx" ON "StoreSearchRequest"("brandId", "createdAt");

-- CreateIndex
CREATE INDEX "StoreSearchRequest_brandId_term_idx" ON "StoreSearchRequest"("brandId", "term");
