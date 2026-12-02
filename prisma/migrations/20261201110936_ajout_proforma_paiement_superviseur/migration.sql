-- AlterTable
ALTER TABLE "paiements_superviseur" ADD COLUMN     "cash_journal_entry_id" TEXT,
ADD COLUMN     "cash_register_id" INTEGER,
ADD COLUMN     "moyen_paiement" TEXT,
ADD COLUMN     "reference" TEXT;

