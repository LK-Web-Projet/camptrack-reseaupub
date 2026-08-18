-- Traçabilité de l'écriture de caisse (app Finance/Proforma) correspondant à une transaction de
-- paiement prestataire. Nullable : les transactions existantes n'en ont pas, et cette info reste
-- purement informative (aucune logique métier ne dépend de ces colonnes).
ALTER TABLE "transactions" ADD COLUMN "cash_register_id" INTEGER;
ALTER TABLE "transactions" ADD COLUMN "cash_journal_entry_id" TEXT;
