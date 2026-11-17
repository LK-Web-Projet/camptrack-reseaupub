-- Corrige une dérive schéma/migrations détectée par la CI (prisma migrate diff --exit-code).
-- La migration 20261030144547_add_roles_permissions_api_keys avait donné à "updated_at" un
-- DEFAULT CURRENT_TIMESTAMP (copié du pattern de "created_at"), alors que schema.prisma déclare ces
-- deux colonnes en @updatedAt : Prisma Client fournit déjà la valeur à chaque écriture (création et
-- mise à jour), aucun défaut SQL n'est nécessaire ni attendu. Idempotent : DROP DEFAULT ne lève pas
-- d'erreur si le défaut a déjà été retiré.
ALTER TABLE "roles" ALTER COLUMN "updated_at" DROP DEFAULT;
ALTER TABLE "api_keys" ALTER COLUMN "updated_at" DROP DEFAULT;
