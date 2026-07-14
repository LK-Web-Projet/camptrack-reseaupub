-- Recovery script: restores the DB structure for the "gestion rapport" feature
-- (branch feature/gestion-rapport-campagne) that was accidentally dropped by an
-- unrelated `prisma db push` run from fix/review_code on 2026-07-08.
-- Intentionally NOT reflected in this branch's schema.prisma.
-- NOTE: this restores structure only — the rows that existed before the drop
-- are not recoverable through this script.

DO $$ BEGIN
  CREATE TYPE "ModeRapportService" AS ENUM ('INSTALLATION_SIMPLE', 'DEPLOIEMENT_JOURNALIER', 'VISITE_PONCTUELLE');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE "TypeChampRapport" AS ENUM ('NOMBRE', 'TEXTE', 'HEURE', 'BOOLEEN', 'LISTE_CHOIX');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE "ModeAgregation" AS ENUM ('SOMME', 'MOYENNE', 'MAX', 'DERNIERE_VALEUR', 'LISTE');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

ALTER TABLE "services" ADD COLUMN IF NOT EXISTS "mode_rapport" "ModeRapportService" NOT NULL DEFAULT 'INSTALLATION_SIMPLE';

CREATE TABLE IF NOT EXISTS "champs_rapport" (
    "id_champ_rapport" TEXT NOT NULL,
    "id_service" TEXT NOT NULL,
    "cle" TEXT NOT NULL,
    "label" TEXT NOT NULL,
    "type_champ" "TypeChampRapport" NOT NULL,
    "unite" TEXT,
    "obligatoire" BOOLEAN NOT NULL DEFAULT false,
    "ordre" INTEGER NOT NULL DEFAULT 0,
    "options" JSONB,
    "agregation" "ModeAgregation",
    "actif" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "champs_rapport_pkey" PRIMARY KEY ("id_champ_rapport")
);

DO $$ BEGIN
  ALTER TABLE "champs_rapport" ADD CONSTRAINT "champs_rapport_id_service_cle_key" UNIQUE ("id_service", "cle");
EXCEPTION WHEN duplicate_table THEN NULL; END $$;

DO $$ BEGIN
  ALTER TABLE "champs_rapport" ADD CONSTRAINT "champs_rapport_id_service_fkey" FOREIGN KEY ("id_service") REFERENCES "services"("id_service") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

CREATE TABLE IF NOT EXISTS "rapports_journaliers" (
    "id_rapport_journalier" TEXT NOT NULL,
    "id_campagne" TEXT NOT NULL,
    "id_auteur" TEXT NOT NULL,
    "date_rapport" TIMESTAMP(3) NOT NULL,
    "heure_debut" TIMESTAMP(3),
    "heure_fin" TIMESTAMP(3),
    "donnees" JSONB,
    "commentaire" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "rapports_journaliers_pkey" PRIMARY KEY ("id_rapport_journalier")
);

CREATE INDEX IF NOT EXISTS "rapports_journaliers_id_campagne_date_rapport_idx" ON "rapports_journaliers"("id_campagne", "date_rapport");
CREATE INDEX IF NOT EXISTS "rapports_journaliers_id_auteur_idx" ON "rapports_journaliers"("id_auteur");

DO $$ BEGIN
  ALTER TABLE "rapports_journaliers" ADD CONSTRAINT "rapports_journaliers_id_campagne_fkey" FOREIGN KEY ("id_campagne") REFERENCES "campagnes"("id_campagne") ON DELETE RESTRICT ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  ALTER TABLE "rapports_journaliers" ADD CONSTRAINT "rapports_journaliers_id_auteur_fkey" FOREIGN KEY ("id_auteur") REFERENCES "users"("id_user") ON DELETE RESTRICT ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

CREATE TABLE IF NOT EXISTS "rapport_journalier_arrets" (
    "id_arret" TEXT NOT NULL,
    "id_rapport_journalier" TEXT NOT NULL,
    "ordre" INTEGER NOT NULL DEFAULT 0,
    "lieu_nom" TEXT NOT NULL,
    "itineraire" TEXT,
    "urls" JSONB NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "rapport_journalier_arrets_pkey" PRIMARY KEY ("id_arret")
);

CREATE INDEX IF NOT EXISTS "rapport_journalier_arrets_id_rapport_journalier_ordre_idx" ON "rapport_journalier_arrets"("id_rapport_journalier", "ordre");

DO $$ BEGIN
  ALTER TABLE "rapport_journalier_arrets" ADD CONSTRAINT "rapport_journalier_arrets_id_rapport_journalier_fkey" FOREIGN KEY ("id_rapport_journalier") REFERENCES "rapports_journaliers"("id_rapport_journalier") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
