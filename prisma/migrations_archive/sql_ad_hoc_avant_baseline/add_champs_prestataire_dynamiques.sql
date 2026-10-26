-- Champs prestataire dynamiques configurables par service (ex. "âge", "sexe", "niveau d'études"
-- pour un service sans véhicule) — même principe que champs_rapport, appliqué au prestataire.
-- Additif, aucune perte de données, aucun backfill nécessaire.

ALTER TABLE "services" ADD COLUMN "necessite_vehicule" BOOLEAN NOT NULL DEFAULT true;
ALTER TABLE "prestataires" ADD COLUMN "donnees" JSONB;

CREATE TABLE "champs_prestataire" (
    "id_champ_prestataire" TEXT NOT NULL,
    "id_service" TEXT NOT NULL,
    "cle" TEXT NOT NULL,
    "label" TEXT NOT NULL,
    "type_champ" "TypeChampRapport" NOT NULL,
    "unite" TEXT,
    "obligatoire" BOOLEAN NOT NULL DEFAULT false,
    "ordre" INTEGER NOT NULL DEFAULT 0,
    "options" JSONB,
    "actif" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "champs_prestataire_pkey" PRIMARY KEY ("id_champ_prestataire")
);

CREATE UNIQUE INDEX "champs_prestataire_id_service_cle_key" ON "champs_prestataire"("id_service", "cle");

ALTER TABLE "champs_prestataire" ADD CONSTRAINT "champs_prestataire_id_service_fkey"
  FOREIGN KEY ("id_service") REFERENCES "services"("id_service") ON DELETE CASCADE ON UPDATE CASCADE;
