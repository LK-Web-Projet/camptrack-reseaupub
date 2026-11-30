-- CreateEnum
CREATE TYPE "StatutTentativePaiement" AS ENUM ('EN_ATTENTE', 'ENREGISTREE', 'REFUSEE', 'ANNULEE');

-- CreateTable
CREATE TABLE "tentatives_paiement" (
    "id_tentative" TEXT NOT NULL,
    "cle_formulaire" TEXT NOT NULL,
    "id_paiement" TEXT NOT NULL,
    "statut" "StatutTentativePaiement" NOT NULL DEFAULT 'EN_ATTENTE',
    "donnees_proforma" JSONB NOT NULL,
    "moyen_paiement" TEXT,
    "reference" TEXT,
    "note" TEXT,
    "motif" TEXT,
    "id_transaction" TEXT,
    "cash_journal_entry_id" TEXT,
    "created_by" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "tentatives_paiement_pkey" PRIMARY KEY ("id_tentative")
);

-- CreateIndex
CREATE UNIQUE INDEX "tentatives_paiement_cle_formulaire_key" ON "tentatives_paiement"("cle_formulaire");

-- CreateIndex
CREATE UNIQUE INDEX "tentatives_paiement_id_transaction_key" ON "tentatives_paiement"("id_transaction");

-- CreateIndex
CREATE INDEX "tentatives_paiement_id_paiement_idx" ON "tentatives_paiement"("id_paiement");

-- AddForeignKey
ALTER TABLE "tentatives_paiement" ADD CONSTRAINT "tentatives_paiement_id_paiement_fkey" FOREIGN KEY ("id_paiement") REFERENCES "paiements_prestataire"("id_paiement") ON DELETE CASCADE ON UPDATE CASCADE;

-- Une seule tentative EN_ATTENTE par paiement (index filtré : Prisma ne sait pas le déclarer dans le schéma)
CREATE UNIQUE INDEX "tentative_ouverte_par_paiement" ON "tentatives_paiement" ("id_paiement") WHERE "statut" = 'EN_ATTENTE';

