-- Mot configurable utilisé dans le nom d'une campagne renouvelée (ex. "Renouvellement", "Jours").
-- Colonne nullable sans valeur par défaut — additive, aucune perte de données, aucun backfill requis
-- (le repli "Renouvellement" pour les services non configurés se fait côté code).
ALTER TABLE "services" ADD COLUMN "mot_renouvellement" TEXT;
