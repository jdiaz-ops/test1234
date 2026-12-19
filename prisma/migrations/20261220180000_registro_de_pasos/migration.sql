-- CreateTable
CREATE TABLE "StoreDataStepRun" (
    "stepId" TEXT NOT NULL,
    "result" TEXT NOT NULL,
    "note" TEXT,
    "runs" INTEGER NOT NULL DEFAULT 1,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "StoreDataStepRun_pkey" PRIMARY KEY ("stepId")
);
