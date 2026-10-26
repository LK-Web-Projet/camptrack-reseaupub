-- Nouveaux types de fichier de campagne (Rapport, Facture, Brief campagne, Autre) + libellé libre
-- pour le type "Autre". Additif pur : valeurs d'enum ajoutées (les anciennes RAPPORT_JOURNALIER /
-- RAPPORT_FINAL / PIGE restent valides pour les fichiers existants) et colonne nullable.
-- Idempotent : peut être rejoué sans effet.
ALTER TYPE "TypeFichier" ADD VALUE IF NOT EXISTS 'RAPPORT';
ALTER TYPE "TypeFichier" ADD VALUE IF NOT EXISTS 'FACTURE';
ALTER TYPE "TypeFichier" ADD VALUE IF NOT EXISTS 'BRIEF_CAMPAGNE';
ALTER TYPE "TypeFichier" ADD VALUE IF NOT EXISTS 'AUTRE';

ALTER TABLE "fichiers_campagne" ADD COLUMN IF NOT EXISTS "type_autre" TEXT;
