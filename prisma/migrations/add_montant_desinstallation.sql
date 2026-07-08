ALTER TABLE "configurations_paiement" ADD COLUMN IF NOT EXISTS "montant_desinstallation" DOUBLE PRECISION NOT NULL DEFAULT 0;
