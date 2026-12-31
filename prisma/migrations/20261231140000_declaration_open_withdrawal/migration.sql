-- AlterTable
ALTER TABLE "CancellationDeclaration" ADD COLUMN     "customerId" TEXT,
ADD COLUMN     "remindedAt" TIMESTAMP(3),
ADD COLUMN     "settleBy" TIMESTAMP(3);
