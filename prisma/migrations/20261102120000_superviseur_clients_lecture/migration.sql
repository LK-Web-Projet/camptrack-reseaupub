-- Données : le rôle SUPERVISEUR_CAMPAGNE avait perdu "clients.lecture" au passage aux rôles dynamiques
-- (la matrice statique ROLES.clients.lecture l'incluait). Sur une base neuve les tables sont vides ici
-- et syncRolesAndPermissions crée le rôle avec le catalogue corrigé : l'INSERT ne fait alors rien.
INSERT INTO "role_permissions" ("id_role_permission", "role_id", "permission_id")
SELECT md5(random()::text || clock_timestamp()::text), r."id_role", p."id_permission"
FROM "roles" r, "permissions" p
WHERE r."code" = 'SUPERVISEUR_CAMPAGNE' AND p."code" = 'clients.lecture'
ON CONFLICT ("role_id", "permission_id") DO NOTHING;
