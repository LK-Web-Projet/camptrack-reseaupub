-- Dénormalise id_campagne/id_lieu directement sur videos (au lieu de traverser
-- rapport_journalier/rapport_journalier_arrets à chaque requête de stats). Additif pur : colonnes
-- nullables, aucune donnée existante touchée. Les lignes vidéo déjà présentes sont rétro-remplies au
-- prochain démarrage par backfillVideoCampagneLieu (voir instrumentation.ts), pas par ce script.
ALTER TABLE "videos" ADD COLUMN IF NOT EXISTS "id_campagne" TEXT;
ALTER TABLE "videos" ADD COLUMN IF NOT EXISTS "id_lieu" TEXT;

CREATE INDEX IF NOT EXISTS "idx_videos_campagne" ON "videos"("id_campagne");
CREATE INDEX IF NOT EXISTS "idx_videos_lieu" ON "videos"("id_lieu");

ALTER TABLE "videos" ADD CONSTRAINT "videos_id_campagne_fkey"
  FOREIGN KEY ("id_campagne") REFERENCES "campagnes"("id_campagne") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "videos" ADD CONSTRAINT "videos_id_lieu_fkey"
  FOREIGN KEY ("id_lieu") REFERENCES "lieux"("id_lieu") ON DELETE SET NULL ON UPDATE CASCADE;
