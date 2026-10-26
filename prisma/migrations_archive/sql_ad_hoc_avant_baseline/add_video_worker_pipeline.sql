-- Prépare le schéma pour le worker IA externe (stockage objet R2/S3, upload multipart, file de
-- travaux, comptages normalisés, score d'audience par lieu) — voir CAMPRACK_ANALYSE_VIDEO.md §9.
-- Additif pur : url_cloudinary devient optionnelle (coexistence avec l'ancien circuit Cloudinary, aucune
-- migration rétroactive des vidéos existantes), tout le reste est nouvelles colonnes/tables.
CREATE TYPE "StatutUpload" AS ENUM ('EN_COURS', 'TERMINE', 'ECHEC');

ALTER TABLE "videos"
  ALTER COLUMN "url_cloudinary" DROP NOT NULL,
  ADD COLUMN "cle_stockage" TEXT,
  ADD COLUMN "statut_upload" "StatutUpload" NOT NULL DEFAULT 'TERMINE',
  ADD COLUMN "upload_id" TEXT,
  ADD COLUMN "source_supprimee" BOOLEAN NOT NULL DEFAULT false;

ALTER TABLE "analyses_video"
  ADD COLUMN "progression" DOUBLE PRECISION NOT NULL DEFAULT 0,
  ADD COLUMN "etape" TEXT,
  ADD COLUMN "heartbeat_at" TIMESTAMP(3),
  ADD COLUMN "tentatives" INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN "id_worker" TEXT,
  ADD COLUMN "fps_analyse" DOUBLE PRECISION,
  ADD COLUMN "parametres" JSONB,
  ADD COLUMN "cle_video_floutee" TEXT,
  ADD COLUMN "cle_video_annotee" TEXT,
  ADD COLUMN "cle_detections" TEXT,
  ADD COLUMN "cle_vignette" TEXT;

CREATE INDEX "idx_analyses_video_statut_created" ON "analyses_video"("statut", "created_at");

CREATE TABLE "comptages_video" (
    "id_comptage" TEXT NOT NULL,
    "id_analyse" TEXT NOT NULL,
    "periode_debut" TIMESTAMP(3) NOT NULL,
    "periode_fin" TIMESTAMP(3) NOT NULL,
    "classe" TEXT NOT NULL,
    "nombre" INTEGER NOT NULL,
    "duree_moy_s" DOUBLE PRECISION,
    CONSTRAINT "comptages_video_pkey" PRIMARY KEY ("id_comptage")
);

CREATE UNIQUE INDEX "comptages_video_id_analyse_periode_debut_classe_key"
  ON "comptages_video"("id_analyse", "periode_debut", "classe");
CREATE INDEX "idx_comptages_video_classe_periode" ON "comptages_video"("classe", "periode_debut");

ALTER TABLE "comptages_video" ADD CONSTRAINT "comptages_video_id_analyse_fkey"
  FOREIGN KEY ("id_analyse") REFERENCES "analyses_video"("id_analyse") ON DELETE CASCADE ON UPDATE CASCADE;

-- Pas de FK vers "lieux" : référence simple à Lieu.id_lieu, même convention que Video.id_uploader
-- (évite de toucher au modèle Lieu).
CREATE TABLE "scores_lieu" (
    "id_score" TEXT NOT NULL,
    "id_lieu" TEXT NOT NULL,
    "periode_debut" TIMESTAMP(3) NOT NULL,
    "periode_fin" TIMESTAMP(3) NOT NULL,
    "plage" TEXT NOT NULL,
    "contacts_heure" DOUBLE PRECISION NOT NULL,
    "score" DOUBLE PRECISION NOT NULL,
    "nb_videos" INTEGER NOT NULL,
    "fiabilite" TEXT NOT NULL,
    "version_regles" TEXT NOT NULL,
    "calcule_le" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "scores_lieu_pkey" PRIMARY KEY ("id_score")
);

CREATE UNIQUE INDEX "scores_lieu_id_lieu_periode_debut_periode_fin_plage_key"
  ON "scores_lieu"("id_lieu", "periode_debut", "periode_fin", "plage");
