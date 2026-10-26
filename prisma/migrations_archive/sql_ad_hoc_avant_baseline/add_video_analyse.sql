-- Vidéos terrain (service "Vélo publicitaire" et similaires) rattachées à un rapport journalier,
-- avec analyse IA (comptage de personnes/véhicules par catégorie via YOLO) traitée par un service
-- externe qui pousse ses résultats via /api/integration/videos/*.
-- Additif pur, aucune perte de données : nouvelles tables/types, aucune colonne existante touchée.
CREATE TYPE "VideoContexte" AS ENUM ('ARRET', 'JOURNEE', 'ITINERAIRE');
CREATE TYPE "StatutAnalyseVideo" AS ENUM ('EN_ATTENTE', 'EN_COURS', 'TERMINEE', 'ECHEC');

CREATE TABLE "videos" (
    "id_video" TEXT NOT NULL,
    "id_rapport_journalier" TEXT NOT NULL,
    "id_arret" TEXT,
    "contexte" "VideoContexte" NOT NULL DEFAULT 'ARRET',
    "url_cloudinary" TEXT NOT NULL,
    "nom_fichier" TEXT,
    "duree_secondes" INTEGER,
    "taille_octets" INTEGER,
    "date_capture" TIMESTAMP(3),
    "statut_analyse" "StatutAnalyseVideo" NOT NULL DEFAULT 'EN_ATTENTE',
    "id_uploader" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "videos_pkey" PRIMARY KEY ("id_video")
);

CREATE INDEX "idx_videos_rapport" ON "videos"("id_rapport_journalier");
CREATE INDEX "idx_videos_arret" ON "videos"("id_arret");
CREATE INDEX "idx_videos_statut" ON "videos"("statut_analyse");

ALTER TABLE "videos" ADD CONSTRAINT "videos_id_rapport_journalier_fkey"
  FOREIGN KEY ("id_rapport_journalier") REFERENCES "rapports_journaliers"("id_rapport_journalier") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "videos" ADD CONSTRAINT "videos_id_arret_fkey"
  FOREIGN KEY ("id_arret") REFERENCES "rapport_journalier_arrets"("id_arret") ON DELETE SET NULL ON UPDATE CASCADE;

CREATE TABLE "analyses_video" (
    "id_analyse" TEXT NOT NULL,
    "id_video" TEXT NOT NULL,
    "statut" "StatutAnalyseVideo" NOT NULL DEFAULT 'EN_ATTENTE',
    "modele" TEXT,
    "version_modele" TEXT,
    "date_debut" TIMESTAMP(3),
    "date_fin" TIMESTAMP(3),
    "resume" JSONB,
    "precision_estimee" DOUBLE PRECISION,
    "erreur" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "analyses_video_pkey" PRIMARY KEY ("id_analyse")
);

CREATE INDEX "idx_analyses_video_video" ON "analyses_video"("id_video");

ALTER TABLE "analyses_video" ADD CONSTRAINT "analyses_video_id_video_fkey"
  FOREIGN KEY ("id_video") REFERENCES "videos"("id_video") ON DELETE CASCADE ON UPDATE CASCADE;

CREATE TABLE "statistiques_video" (
    "id_statistique" TEXT NOT NULL,
    "id_analyse" TEXT NOT NULL,
    "periode_debut" TIMESTAMP(3) NOT NULL,
    "periode_fin" TIMESTAMP(3) NOT NULL,
    "details" JSONB NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "statistiques_video_pkey" PRIMARY KEY ("id_statistique")
);

CREATE INDEX "idx_statistiques_video_analyse" ON "statistiques_video"("id_analyse", "periode_debut");

ALTER TABLE "statistiques_video" ADD CONSTRAINT "statistiques_video_id_analyse_fkey"
  FOREIGN KEY ("id_analyse") REFERENCES "analyses_video"("id_analyse") ON DELETE CASCADE ON UPDATE CASCADE;
