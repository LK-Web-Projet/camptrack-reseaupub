-- Ajoute le niveau de gravité (BAS / MOYEN / GRAVE) sur les incidents déclarés.
-- Colonne NOT NULL avec valeur par défaut MOYEN pour les incidents existants — additive, aucune
-- perte de données, pas besoin de backfill manuel.
CREATE TYPE "GraviteIncident" AS ENUM ('BAS', 'MOYEN', 'GRAVE');

ALTER TABLE "incidents"
  ADD COLUMN "gravite" "GraviteIncident" NOT NULL DEFAULT 'MOYEN';
