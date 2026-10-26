# Migrations de base de données

Depuis le 2026-10-26, le schéma des bases (prod VPS et Supabase) suit les dossiers de
`prisma/migrations/`. Les migrations sont appliquées **automatiquement au démarrage du conteneur** :
plus besoin de lancer de commande sur le VPS après un déploiement.

## Règles

- **Ne jamais lancer** `prisma db push`, `prisma migrate dev` ni `prisma migrate reset` : il n'existe
  pas de base de dev, ces commandes visent des données réelles et peuvent tout effacer.
- Ne plus créer de fichier `.sql` isolé dans `prisma/migrations/` : il serait ignoré. Les anciens sont
  dans `prisma/migrations_archive/sql_ad_hoc_avant_baseline/` (déjà inclus dans `0_init`).
- Ne jamais modifier une migration déjà déployée : en créer une nouvelle.

## Ajouter une colonne, une table…

1. Modifier `prisma/schema.prisma`.
2. **Avant de committer le schéma** : `pnpm migration:new nom_en_snake_case`
   (compare au schéma du dernier commit ; si c'est déjà committé : `pnpm migration:new nom origin/main`).
3. Relire `prisma/migrations/<date>_<nom>/migration.sql` :
   - aucun `DROP` qui ferait perdre des données ;
   - une nouvelle colonne sur une table remplie doit être nullable ou avoir un `DEFAULT` ;
   - si la base Supabase a déjà reçu le changement, ajouter `IF NOT EXISTS` pour que la migration passe partout.
4. Committer le schéma et la migration ensemble. La CI échoue si le schéma a changé sans migration.
5. Au déploiement, le conteneur exécute `prisma migrate deploy` : la migration est appliquée en prod.

La base Supabase (celle du `.env`) n'est pas mise à jour par le déploiement : si on veut le changement
en local, l'appliquer avec `pnpm exec prisma migrate deploy` (n'exécute que les migrations en attente,
ne supprime rien).

## Démarrage du conteneur (`infra/start.sh`)

1. Si la base a déjà les tables de l'application, `0_init` est **marquée** appliquée sans être exécutée
   (une seule fois, les démarrages suivants ne font rien). Sur une base vide, `0_init` crée tout.
2. `prisma migrate deploy` applique les migrations en attente. S'il échoue, le serveur ne démarre pas :
   mieux vaut une appli arrêtée qu'une appli qui écrit dans un schéma incomplet.
3. Un contrôle compare la base à `schema.prisma` et écrit dans les logs le SQL manquant s'il y en a
   (`docker logs rp-camptrack | grep -A30 ÉCART`).

## En cas d'échec d'une migration en prod

`docker logs rp-camptrack` donne l'erreur. Après correction à la main du problème en base :
`docker exec rp-camptrack node node_modules/prisma/build/index.js migrate resolve --applied <nom_du_dossier>`
(ou `--rolled-back <nom>` puis corriger la migration et redéployer).
