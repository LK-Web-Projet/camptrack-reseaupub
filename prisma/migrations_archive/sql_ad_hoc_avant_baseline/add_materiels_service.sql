-- Matériels à vérifier configurables par service (ex. "Panneau", "Support"), chacun avec son propre
-- montant de pénalité. Additif, aucune perte de données : les vérifications déjà enregistrées
-- (matériel unique "Matériel Publicitaire" codé en dur) gardent id_materiel_service = NULL et
-- continuent de fonctionner via le montant de ConfigurationPaiement, inchangé.
CREATE TABLE "materiels_service" (
    "id_materiel_service" TEXT NOT NULL,
    "id_service" TEXT NOT NULL,
    "nom_materiel" TEXT NOT NULL,
    "montant_penalite" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "ordre" INTEGER NOT NULL DEFAULT 0,
    "actif" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "materiels_service_pkey" PRIMARY KEY ("id_materiel_service")
);

CREATE UNIQUE INDEX "materiels_service_id_service_nom_materiel_key" ON "materiels_service"("id_service", "nom_materiel");

ALTER TABLE "materiels_service" ADD CONSTRAINT "materiels_service_id_service_fkey"
  FOREIGN KEY ("id_service") REFERENCES "services"("id_service") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "materiels_case" ADD COLUMN "id_materiel_service" TEXT;

ALTER TABLE "materiels_case" ADD CONSTRAINT "materiels_case_id_materiel_service_fkey"
  FOREIGN KEY ("id_materiel_service") REFERENCES "materiels_service"("id_materiel_service") ON DELETE SET NULL ON UPDATE CASCADE;
