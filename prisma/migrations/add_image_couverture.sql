-- Image de couverture personnalisée pour la page de garde des rapports : sur la campagne
-- (prioritaire) et sur le service (valeur par défaut des campagnes de ce service). Additif pur :
-- colonnes nullables, aucune donnée existante touchée. Sans ces colonnes, toutes les requêtes qui
-- sélectionnent image_couverture (liste/détail campagnes, services, rapport) échouent.
ALTER TABLE "campagnes" ADD COLUMN IF NOT EXISTS "image_couverture" TEXT;
ALTER TABLE "services" ADD COLUMN IF NOT EXISTS "image_couverture" TEXT;
