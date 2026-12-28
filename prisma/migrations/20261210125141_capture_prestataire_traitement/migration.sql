-- AlterTable
ALTER TABLE "photos_capturees" ADD COLUMN     "id_prestataire" TEXT,
ADD COLUMN     "motif_rejet" TEXT,
ADD COLUMN     "resultat" JSONB;

-- AddForeignKey
ALTER TABLE "photos_capturees" ADD CONSTRAINT "photos_capturees_id_prestataire_fkey" FOREIGN KEY ("id_prestataire") REFERENCES "prestataires"("id_prestataire") ON DELETE SET NULL ON UPDATE CASCADE;

