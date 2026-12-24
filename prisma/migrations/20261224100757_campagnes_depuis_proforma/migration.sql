-- Campagnes envoyées par Proforma à la validation d'une proforma (plan côté Proforma :
-- docs/plan-campagnes-camptrack.md). Rien n'est supprimé : seul le gestionnaire devient facultatif
-- (« DROP NOT NULL »), il est choisi dans CampTrack après l'arrivée de la campagne.

-- CreateEnum
CREATE TYPE "UniteDureeCampagne" AS ENUM ('JOUR', 'SEMAINE', 'MOIS');

-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "NotificationType" ADD VALUE 'CAMPAGNE_A_PLANIFIER';
ALTER TYPE "NotificationType" ADD VALUE 'CAMPAGNE_PROFORMA_MODIFIEE';

-- AlterTable
ALTER TABLE "clients" ADD COLUMN     "id_client_proforma" TEXT;

-- AlterTable
ALTER TABLE "campagnes" ADD COLUMN     "cle_integration" TEXT,
ADD COLUMN     "duree_prevue" INTEGER,
ADD COLUMN     "unite_duree" "UniteDureeCampagne",
ALTER COLUMN "id_gestionnaire" DROP NOT NULL;

-- CreateTable
CREATE TABLE "campagnes_a_planifier" (
    "id_a_planifier" TEXT NOT NULL,
    "cle_integration" TEXT NOT NULL,
    "id_proforma" TEXT NOT NULL,
    "numero_proforma" TEXT,
    "id_client" TEXT NOT NULL,
    "id_service" TEXT NOT NULL,
    "nom_campagne" TEXT NOT NULL,
    "quantite_service" INTEGER,
    "nbr_prestataire" INTEGER,
    "type_campagne" "TypeCampagne",
    "duree_prevue" INTEGER,
    "unite_duree" "UniteDureeCampagne",
    "date_creation" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "campagnes_a_planifier_pkey" PRIMARY KEY ("id_a_planifier")
);

-- CreateIndex
CREATE UNIQUE INDEX "campagnes_a_planifier_cle_integration_key" ON "campagnes_a_planifier"("cle_integration");

-- CreateIndex
CREATE INDEX "campagnes_a_planifier_id_proforma_idx" ON "campagnes_a_planifier"("id_proforma");

-- CreateIndex
CREATE UNIQUE INDEX "clients_id_client_proforma_key" ON "clients"("id_client_proforma");

-- CreateIndex
CREATE UNIQUE INDEX "campagnes_cle_integration_key" ON "campagnes"("cle_integration");

-- AddForeignKey
ALTER TABLE "campagnes_a_planifier" ADD CONSTRAINT "campagnes_a_planifier_id_client_fkey" FOREIGN KEY ("id_client") REFERENCES "clients"("id_client") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "campagnes_a_planifier" ADD CONSTRAINT "campagnes_a_planifier_id_service_fkey" FOREIGN KEY ("id_service") REFERENCES "services"("id_service") ON DELETE RESTRICT ON UPDATE CASCADE;


-- Lieu « À définir » : mis par défaut sur les campagnes venues de Proforma, corrigé au moment de
-- planifier (identifiant fixe, repris dans lib/business/campagnesProforma.ts).
INSERT INTO "lieux" ("id_lieu", "nom", "ville", "created_at")
VALUES ('lieu_a_definir', 'À définir', 'À définir', CURRENT_TIMESTAMP)
ON CONFLICT ("id_lieu") DO NOTHING;
