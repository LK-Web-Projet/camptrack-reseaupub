-- CreateEnum
CREATE TYPE "TypePaiementSuperviseur" AS ENUM ('JOURNALIER', 'TIERS');

-- AlterTable
ALTER TABLE "paiements_superviseur" ADD COLUMN     "type" "TypePaiementSuperviseur" NOT NULL DEFAULT 'JOURNALIER';

