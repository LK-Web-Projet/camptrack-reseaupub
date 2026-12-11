-- AlterTable
ALTER TABLE "lieux" ADD COLUMN     "latitude" DOUBLE PRECISION,
ADD COLUMN     "longitude" DOUBLE PRECISION;

-- AlterTable
ALTER TABLE "photos_terrain" ADD COLUMN     "id_lieu" TEXT,
ADD COLUMN     "latitude" DOUBLE PRECISION,
ADD COLUMN     "longitude" DOUBLE PRECISION;

-- CreateIndex
CREATE INDEX "photos_terrain_id_lieu_idx" ON "photos_terrain"("id_lieu");

-- AddForeignKey
ALTER TABLE "photos_terrain" ADD CONSTRAINT "photos_terrain_id_lieu_fkey" FOREIGN KEY ("id_lieu") REFERENCES "lieux"("id_lieu") ON DELETE SET NULL ON UPDATE CASCADE;

