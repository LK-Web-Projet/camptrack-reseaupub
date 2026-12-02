-- AlterEnum
ALTER TYPE "StatutAnalyseVideo" ADD VALUE 'ANNULEE';

-- AlterTable
ALTER TABLE "videos" ADD COLUMN     "archivee" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "archivee_le" TIMESTAMP(3);

-- CreateIndex
CREATE INDEX "videos_archivee_idx" ON "videos"("archivee");

