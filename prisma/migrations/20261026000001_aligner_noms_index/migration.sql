-- Les anciens scripts .sql ad hoc avaient donné des noms personnalisés à ces index et clés étrangères
-- sur la base de prod (VPS) ; Prisma attend ses propres noms. Renommage seul : aucune donnée, aucune
-- structure modifiée. Sans effet sur une base qui a déjà les noms Prisma (Supabase, base neuve) :
-- chaque renommage n'a lieu que si l'ancien nom existe.

-- Index
ALTER INDEX IF EXISTS "idx_analyses_video_statut_created" RENAME TO "analyses_video_statut_created_at_idx";
ALTER INDEX IF EXISTS "idx_analyses_video_video" RENAME TO "analyses_video_id_video_idx";
ALTER INDEX IF EXISTS "idx_comptages_video_classe_periode" RENAME TO "comptages_video_classe_periode_debut_idx";
ALTER INDEX IF EXISTS "idx_pce_campagne_prestataire" RENAME TO "prestataire_campagne_equipements_id_campagne_id_prestataire_idx";
ALTER INDEX IF EXISTS "idx_rapport_journalier_arrets_id_lieu" RENAME TO "rapport_journalier_arrets_id_lieu_idx";
ALTER INDEX IF EXISTS "idx_rjil_rapport_ordre" RENAME TO "rapport_journalier_itineraire_lieux_id_rapport_journalier_o_idx";
ALTER INDEX IF EXISTS "idx_statistiques_video_analyse" RENAME TO "statistiques_video_id_analyse_periode_debut_idx";
ALTER INDEX IF EXISTS "idx_videos_arret" RENAME TO "videos_id_arret_idx";
ALTER INDEX IF EXISTS "idx_videos_campagne" RENAME TO "videos_id_campagne_idx";
ALTER INDEX IF EXISTS "idx_videos_lieu" RENAME TO "videos_id_lieu_idx";
ALTER INDEX IF EXISTS "idx_videos_rapport" RENAME TO "videos_id_rapport_journalier_idx";
ALTER INDEX IF EXISTS "idx_videos_statut" RENAME TO "videos_statut_analyse_idx";

-- Clés étrangères (RENAME CONSTRAINT n'a pas de IF EXISTS)
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'prestataire_campagne_equipements_affectation_fkey') THEN
    ALTER TABLE "prestataire_campagne_equipements" RENAME CONSTRAINT "prestataire_campagne_equipements_affectation_fkey" TO "prestataire_campagne_equipements_id_campagne_id_prestatair_fkey";
  END IF;
  IF EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'rjil_id_lieu_fkey') THEN
    ALTER TABLE "rapport_journalier_itineraire_lieux" RENAME CONSTRAINT "rjil_id_lieu_fkey" TO "rapport_journalier_itineraire_lieux_id_lieu_fkey";
  END IF;
  IF EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'rjil_id_rapport_journalier_fkey') THEN
    ALTER TABLE "rapport_journalier_itineraire_lieux" RENAME CONSTRAINT "rjil_id_rapport_journalier_fkey" TO "rapport_journalier_itineraire_lieux_id_rapport_journalier_fkey";
  END IF;
END $$;
