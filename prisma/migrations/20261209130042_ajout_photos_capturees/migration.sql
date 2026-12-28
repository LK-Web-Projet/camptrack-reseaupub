-- CreateEnum
CREATE TYPE "TypeCapture" AS ENUM ('PHOTO_TERRAIN', 'AFFICHE_PRESTATAIRE', 'VERIFICATION_MATERIEL', 'ARRET_RAPPORT', 'INCIDENT', 'AUTRE');

-- CreateEnum
CREATE TYPE "StatutCapture" AS ENUM ('EN_ATTENTE', 'A_VERIFIER', 'TRAITEE', 'REJETEE');

-- CreateTable
CREATE TABLE "photos_capturees" (
    "id_capture" TEXT NOT NULL,
    "id_campagne" TEXT NOT NULL,
    "id_auteur" TEXT NOT NULL,
    "type" "TypeCapture" NOT NULL,
    "url" TEXT NOT NULL,
    "date_prise" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "latitude" DOUBLE PRECISION,
    "longitude" DOUBLE PRECISION,
    "precision_gps" DOUBLE PRECISION,
    "commentaire" TEXT,
    "statut" "StatutCapture" NOT NULL DEFAULT 'EN_ATTENTE',
    "proposition" JSONB,
    "confiance" DOUBLE PRECISION,
    "id_traiteur" TEXT,
    "traitee_le" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "photos_capturees_pkey" PRIMARY KEY ("id_capture")
);

-- CreateIndex
CREATE INDEX "photos_capturees_statut_created_at_idx" ON "photos_capturees"("statut", "created_at");

-- CreateIndex
CREATE INDEX "photos_capturees_id_campagne_idx" ON "photos_capturees"("id_campagne");

-- CreateIndex
CREATE INDEX "photos_capturees_id_auteur_idx" ON "photos_capturees"("id_auteur");

-- AddForeignKey
ALTER TABLE "photos_capturees" ADD CONSTRAINT "photos_capturees_id_campagne_fkey" FOREIGN KEY ("id_campagne") REFERENCES "campagnes"("id_campagne") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "photos_capturees" ADD CONSTRAINT "photos_capturees_id_auteur_fkey" FOREIGN KEY ("id_auteur") REFERENCES "users"("id_user") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "photos_capturees" ADD CONSTRAINT "photos_capturees_id_traiteur_fkey" FOREIGN KEY ("id_traiteur") REFERENCES "users"("id_user") ON DELETE SET NULL ON UPDATE CASCADE;

