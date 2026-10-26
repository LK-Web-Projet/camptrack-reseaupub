-- Image de couverture personnalisée pour la page de garde des rapports : sur la campagne (prioritaire)
-- et sur le service (valeur par défaut des campagnes de ce service). Colonnes nullables, aucune donnée
-- touchée. IF NOT EXISTS : la base Supabase avait déjà ces colonnes avant la mise en place des migrations.
ALTER TABLE "services" ADD COLUMN IF NOT EXISTS "image_couverture" TEXT;
ALTER TABLE "campagnes" ADD COLUMN IF NOT EXISTS "image_couverture" TEXT;
