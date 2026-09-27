-- Rattache les itinéraires/arrêts des rapports journaliers à la table Lieu, et ajoute une catégorie
-- (type) aux lieux (ex. "CARREFOUR"). Additif pur, aucune perte de données : nouvelles colonnes
-- nullables + nouvelle table, aucune colonne existante retirée ni rendue plus stricte.
ALTER TABLE "lieux" ADD COLUMN IF NOT EXISTS "type" TEXT;

ALTER TABLE "rapport_journalier_arrets" ADD COLUMN IF NOT EXISTS "id_lieu" TEXT;
CREATE INDEX IF NOT EXISTS "idx_rapport_journalier_arrets_id_lieu" ON "rapport_journalier_arrets"("id_lieu");
ALTER TABLE "rapport_journalier_arrets" ADD CONSTRAINT "rapport_journalier_arrets_id_lieu_fkey"
  FOREIGN KEY ("id_lieu") REFERENCES "lieux"("id_lieu") ON DELETE SET NULL ON UPDATE CASCADE;

CREATE TABLE "rapport_journalier_itineraire_lieux" (
    "id_itineraire_lieu" TEXT NOT NULL,
    "id_rapport_journalier" TEXT NOT NULL,
    "id_lieu" TEXT NOT NULL,
    "ordre" INTEGER NOT NULL,
    CONSTRAINT "rapport_journalier_itineraire_lieux_pkey" PRIMARY KEY ("id_itineraire_lieu")
);

CREATE INDEX "idx_rjil_rapport_ordre" ON "rapport_journalier_itineraire_lieux"("id_rapport_journalier", "ordre");

ALTER TABLE "rapport_journalier_itineraire_lieux" ADD CONSTRAINT "rjil_id_rapport_journalier_fkey"
  FOREIGN KEY ("id_rapport_journalier") REFERENCES "rapports_journaliers"("id_rapport_journalier") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "rapport_journalier_itineraire_lieux" ADD CONSTRAINT "rjil_id_lieu_fkey"
  FOREIGN KEY ("id_lieu") REFERENCES "lieux"("id_lieu") ON DELETE RESTRICT ON UPDATE CASCADE;
