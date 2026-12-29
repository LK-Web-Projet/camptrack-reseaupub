-- CreateEnum
CREATE TYPE "RegimePaiement" AS ENUM ('SUPERVISION', 'PRESTATION');

-- AlterTable
ALTER TABLE "prestataires" ADD COLUMN     "id_utilisateur" TEXT;

-- AlterTable
ALTER TABLE "prestataires_campagne" ADD COLUMN     "regime_paiement" "RegimePaiement" NOT NULL DEFAULT 'SUPERVISION';

-- AlterTable
ALTER TABLE "paiements_superviseur" ADD COLUMN     "sanction_montant" DOUBLE PRECISION NOT NULL DEFAULT 0;

-- CreateIndex
CREATE UNIQUE INDEX "prestataires_id_utilisateur_key" ON "prestataires"("id_utilisateur");

-- AddForeignKey
ALTER TABLE "prestataires" ADD CONSTRAINT "prestataires_id_utilisateur_fkey" FOREIGN KEY ("id_utilisateur") REFERENCES "users"("id_user") ON DELETE SET NULL ON UPDATE CASCADE;

