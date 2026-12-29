-- AlterTable
ALTER TABLE "prestataires_campagne" DROP COLUMN "regime_paiement";

-- AlterTable
ALTER TABLE "paiements_superviseur" ADD COLUMN     "montant_prestation" DOUBLE PRECISION NOT NULL DEFAULT 0;

-- DropEnum
DROP TYPE "RegimePaiement";

