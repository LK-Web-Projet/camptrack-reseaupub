-- Supprimer la contrainte d'unicité pour permettre plusieurs paiements par affectation (prestataire-campagne)
ALTER TABLE "paiements_prestataire" DROP CONSTRAINT IF EXISTS "paiements_prestataire_id_campagne_id_prestataire_key";
DROP INDEX IF EXISTS "paiements_prestataire_id_campagne_id_prestataire_key";
