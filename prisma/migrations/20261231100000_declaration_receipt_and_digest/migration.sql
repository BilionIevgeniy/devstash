-- AlterTable
ALTER TABLE "CancellationDeclaration" ADD COLUMN     "forDigest" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "receiptSkippedAt" TIMESTAMP(3);
