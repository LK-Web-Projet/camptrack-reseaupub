-- CreateEnum
CREATE TYPE "StatutLotPaiement" AS ENUM ('EN_ATTENTE', 'PAYE', 'ANNULE');

-- CreateTable
CREATE TABLE "lots_paiement" (
    "id_lot" TEXT NOT NULL,
    "reference" TEXT NOT NULL,
    "id_campagne" TEXT NOT NULL,
    "statut" "StatutLotPaiement" NOT NULL DEFAULT 'EN_ATTENTE',
    "format" TEXT NOT NULL,
    "montant_total" DOUBLE PRECISION NOT NULL,
    "nb_lignes" INTEGER NOT NULL,
    "note" TEXT,
    "created_by" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "valide_par" TEXT,
    "valide_le" TIMESTAMP(3),
    "reference_operateur" TEXT,
    "cash_register_id" INTEGER,
    "cash_journal_entry_id" TEXT,
    "annule_par" TEXT,
    "annule_le" TIMESTAMP(3),
    "motif_annulation" TEXT,

    CONSTRAINT "lots_paiement_pkey" PRIMARY KEY ("id_lot")
);

-- CreateTable
CREATE TABLE "lots_paiement_lignes" (
    "id_ligne" TEXT NOT NULL,
    "id_lot" TEXT NOT NULL,
    "id_paiement" TEXT,
    "numero" INTEGER NOT NULL,
    "montant" DOUBLE PRECISION NOT NULL,
    "beneficiaire" TEXT NOT NULL,
    "numero_momo" TEXT NOT NULL,
    "nom_compte_momo" TEXT,
    "type_paiement" "TypePaiement" NOT NULL,

    CONSTRAINT "lots_paiement_lignes_pkey" PRIMARY KEY ("id_ligne")
);

-- CreateIndex
CREATE UNIQUE INDEX "lots_paiement_reference_key" ON "lots_paiement"("reference");

-- CreateIndex
CREATE INDEX "lots_paiement_id_campagne_idx" ON "lots_paiement"("id_campagne");

-- CreateIndex
CREATE INDEX "lots_paiement_statut_idx" ON "lots_paiement"("statut");

-- CreateIndex
CREATE INDEX "lots_paiement_lignes_id_paiement_idx" ON "lots_paiement_lignes"("id_paiement");

-- CreateIndex
CREATE UNIQUE INDEX "lots_paiement_lignes_id_lot_id_paiement_key" ON "lots_paiement_lignes"("id_lot", "id_paiement");

-- AddForeignKey
ALTER TABLE "lots_paiement" ADD CONSTRAINT "lots_paiement_id_campagne_fkey" FOREIGN KEY ("id_campagne") REFERENCES "campagnes"("id_campagne") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "lots_paiement_lignes" ADD CONSTRAINT "lots_paiement_lignes_id_lot_fkey" FOREIGN KEY ("id_lot") REFERENCES "lots_paiement"("id_lot") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "lots_paiement_lignes" ADD CONSTRAINT "lots_paiement_lignes_id_paiement_fkey" FOREIGN KEY ("id_paiement") REFERENCES "paiements_prestataire"("id_paiement") ON DELETE SET NULL ON UPDATE CASCADE;


-- Données : permissions des paiements groupés. syncRolesAndPermissions crée les permissions du catalogue
-- au démarrage mais n'en ajoute pas aux rôles existants : on les crée ici pour les donner au Comptable
-- (qui gère déjà paiements.ecriture et l'export MoMo). Sur une base neuve, la table roles est vide ici et
-- la synchronisation crée le rôle avec ces permissions.
INSERT INTO "permissions" ("id_permission", "code", "nom", "module", "type", "is_sensitive")
VALUES
  (md5(random()::text || clock_timestamp()::text), 'paiements.lots_export', 'Préparer et exporter un paiement groupé', 'paiements', 'ACTION', false),
  (md5(random()::text || clock_timestamp()::text), 'paiements.lots_validation', 'Valider ou annuler un paiement groupé', 'paiements', 'ACTION', false)
ON CONFLICT ("code") DO NOTHING;

INSERT INTO "role_permissions" ("id_role_permission", "role_id", "permission_id")
SELECT md5(random()::text || clock_timestamp()::text || p."code"), r."id_role", p."id_permission"
FROM "roles" r, "permissions" p
WHERE r."code" = 'COMPTABLE' AND p."code" IN ('paiements.lots_export', 'paiements.lots_validation')
ON CONFLICT ("role_id", "permission_id") DO NOTHING;
