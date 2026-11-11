-- AlterTable
ALTER TABLE "services" ADD COLUMN     "tarif_journalier_superviseur" DOUBLE PRECISION NOT NULL DEFAULT 0;

-- AlterTable
ALTER TABLE "paiements_prestataire" ADD COLUMN     "id_facture" TEXT;

-- CreateTable
CREATE TABLE "factures" (
    "id_facture" TEXT NOT NULL,
    "numero_facture" TEXT NOT NULL,
    "date_facture" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "montant_total" DOUBLE PRECISION NOT NULL,
    "fournisseur_nom" TEXT,
    "fichier_url" TEXT,
    "description" TEXT,
    "created_by" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "factures_pkey" PRIMARY KEY ("id_facture")
);

-- CreateTable
CREATE TABLE "paiements_superviseur" (
    "id_paiement_superviseur" TEXT NOT NULL,
    "id_campagne" TEXT NOT NULL,
    "id_superviseur" TEXT NOT NULL,
    "tarif_journalier" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "nb_jours" INTEGER NOT NULL DEFAULT 0,
    "montant_total" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "date_debut" TIMESTAMP(3) NOT NULL,
    "date_fin" TIMESTAMP(3) NOT NULL,
    "statut" "StatutPaiement" NOT NULL DEFAULT 'EN_ATTENTE',
    "date_paiement" TIMESTAMP(3),
    "statut_paiement" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "description" TEXT,
    "id_facture" TEXT,

    CONSTRAINT "paiements_superviseur_pkey" PRIMARY KEY ("id_paiement_superviseur")
);

-- CreateIndex
CREATE UNIQUE INDEX "factures_numero_facture_key" ON "factures"("numero_facture");

-- CreateIndex
CREATE INDEX "factures_numero_facture_idx" ON "factures"("numero_facture");

-- CreateIndex
CREATE INDEX "paiements_superviseur_id_campagne_idx" ON "paiements_superviseur"("id_campagne");

-- CreateIndex
CREATE INDEX "paiements_superviseur_id_superviseur_idx" ON "paiements_superviseur"("id_superviseur");

-- CreateIndex
CREATE INDEX "paiements_superviseur_statut_idx" ON "paiements_superviseur"("statut");

-- CreateIndex
CREATE INDEX "paiements_superviseur_id_facture_idx" ON "paiements_superviseur"("id_facture");

-- CreateIndex
CREATE INDEX "paiements_prestataire_id_facture_idx" ON "paiements_prestataire"("id_facture");

-- AddForeignKey
ALTER TABLE "paiements_prestataire" ADD CONSTRAINT "paiements_prestataire_id_facture_fkey" FOREIGN KEY ("id_facture") REFERENCES "factures"("id_facture") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "paiements_superviseur" ADD CONSTRAINT "paiements_superviseur_id_campagne_fkey" FOREIGN KEY ("id_campagne") REFERENCES "campagnes"("id_campagne") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "paiements_superviseur" ADD CONSTRAINT "paiements_superviseur_id_superviseur_fkey" FOREIGN KEY ("id_superviseur") REFERENCES "users"("id_user") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "paiements_superviseur" ADD CONSTRAINT "paiements_superviseur_id_facture_fkey" FOREIGN KEY ("id_facture") REFERENCES "factures"("id_facture") ON DELETE SET NULL ON UPDATE CASCADE;

