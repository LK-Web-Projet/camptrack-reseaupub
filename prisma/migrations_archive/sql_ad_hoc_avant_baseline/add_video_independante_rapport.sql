-- Rend Video.id_rapport_journalier optionnel : la nouvelle page dédiée vidéos (upload indépendant,
-- Campagne + Lieu + Arrêt optionnel) n'a plus besoin de passer par un rapport journalier. Les vidéos
-- créées via l'ancien circuit (formulaire de rapport journalier) gardent leur valeur existante, inchangée.
-- La FK passe de ON DELETE CASCADE à ON DELETE SET NULL : une vidéo est maintenant un objet de premier
-- niveau de la campagne, supprimer un rapport journalier ne doit plus supprimer la vidéo/son analyse IA.
ALTER TABLE "videos" DROP CONSTRAINT "videos_id_rapport_journalier_fkey";
ALTER TABLE "videos" ALTER COLUMN "id_rapport_journalier" DROP NOT NULL;
ALTER TABLE "videos" ADD CONSTRAINT "videos_id_rapport_journalier_fkey"
  FOREIGN KEY ("id_rapport_journalier") REFERENCES "rapports_journaliers"("id_rapport_journalier") ON DELETE SET NULL ON UPDATE CASCADE;
