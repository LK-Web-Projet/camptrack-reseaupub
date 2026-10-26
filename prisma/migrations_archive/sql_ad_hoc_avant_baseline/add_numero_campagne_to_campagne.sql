ALTER TABLE "campagnes" ADD COLUMN IF NOT EXISTS "numero_campagne" TEXT;
CREATE UNIQUE INDEX IF NOT EXISTS "campagnes_numero_campagne_key" ON "campagnes"("numero_campagne");
