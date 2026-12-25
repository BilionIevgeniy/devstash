-- CreateTable
CREATE TABLE "CancellationDeclaration" (
    "id" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "reason" TEXT,
    "locale" TEXT NOT NULL,
    "declaredAt" TIMESTAMP(3) NOT NULL,
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "leaseUntil" TIMESTAMP(3),
    "userId" TEXT,
    "subscriptionId" TEXT,
    "effect" TEXT,
    "periodEnd" TIMESTAMP(3),
    "confirmedAt" TIMESTAMP(3),
    "operatorNotifiedAt" TIMESTAMP(3),
    "handedOverAt" TIMESTAMP(3),

    CONSTRAINT "CancellationDeclaration_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "CancellationDeclaration_declaredAt_idx" ON "CancellationDeclaration"("declaredAt");

-- CreateIndex
CREATE INDEX "CancellationDeclaration_subscriptionId_idx" ON "CancellationDeclaration"("subscriptionId");
