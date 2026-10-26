#!/bin/sh
# Démarrage du conteneur : migrations puis serveur. Voir docs/MIGRATIONS.md.
set -e
PRISMA="node node_modules/prisma/build/index.js"

# Bases créées avant l'historique des migrations (prod VPS, Supabase) : elles ont déjà toutes les
# tables que 0_init crée. Dans ce cas 0_init est seulement marquée comme appliquée, sans exécuter son
# SQL. Sur une base vide, la table n'existe pas et 0_init s'exécute normalement. Une fois marquée,
# `resolve` échoue (P3008, déjà appliquée) à chaque démarrage : c'est attendu, d'où le `|| true`.
if echo "SELECT 'public.campagnes'::regclass;" | $PRISMA db execute --stdin --schema prisma/schema.prisma >/dev/null 2>&1; then
  $PRISMA migrate resolve --applied 0_init >/dev/null 2>&1 || true
fi

$PRISMA migrate deploy

# Contrôle sans effet sur la base : si elle ne correspond pas à schema.prisma (colonne ajoutée à la
# main, script ad hoc oublié…), le SQL manquant est écrit dans les logs du conteneur.
ECART=$($PRISMA migrate diff --from-schema-datasource prisma/schema.prisma --to-schema-datamodel prisma/schema.prisma --script 2>/dev/null || true)
if [ -n "$ECART" ] && ! echo "$ECART" | grep -q "empty migration"; then
  echo "⚠️  ÉCART ENTRE LA BASE ET schema.prisma — SQL qui manque à la base :"
  echo "$ECART"
fi

exec node server.js
