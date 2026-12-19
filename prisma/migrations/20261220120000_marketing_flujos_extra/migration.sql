-- AlterTable
ALTER TABLE "StoreMarketingSetting" ADD COLUMN     "repurchase" BOOLEAN NOT NULL DEFAULT true,
ADD COLUMN     "reviewRequest" BOOLEAN NOT NULL DEFAULT true,
ADD COLUMN     "wholesale" BOOLEAN NOT NULL DEFAULT true;
