-- Découpage des droits du module Paiements (aucun changement de schéma, données seulement).
--
-- Jusqu'ici "paiements.ecriture" couvrait à la fois : créer un paiement tiers, enregistrer un versement,
-- marquer un paiement superviseur payé, créer / modifier une facture et téléverser son justificatif.
-- "paiements.lecture" donnait aussi l'export Excel et la consultation des factures, et
-- "paiements.suppression" la suppression d'une facture. Chaque action a maintenant son propre droit.
--
-- Pour qu'aucun utilisateur ne perde (ni ne gagne) d'accès au déploiement, chaque nouvelle permission
-- est donnée aux rôles qui détiennent aujourd'hui la permission qui la couvrait (rôles personnalisés
-- compris), plus l'Administrateur. syncRolesAndPermissions crée les permissions manquantes au
-- démarrage mais n'en ajoute pas aux rôles existants, d'où ce script. Idempotent (ON CONFLICT).

INSERT INTO "permissions" ("id_permission", "code", "nom", "module", "type", "is_sensitive")
VALUES
  (md5(random()::text || clock_timestamp()::text || 'paiements.export'), 'paiements.export', 'Exporter les paiements (Excel)', 'paiements', 'ACTION', false),
  (md5(random()::text || clock_timestamp()::text || 'paiements.creation'), 'paiements.creation', 'Créer un paiement tiers', 'paiements', 'ACTION', false),
  (md5(random()::text || clock_timestamp()::text || 'factures.lecture'), 'factures.lecture', 'Consulter les factures et leurs paiements liés', 'paiements', 'ACTION', false),
  (md5(random()::text || clock_timestamp()::text || 'factures.ecriture'), 'factures.ecriture', 'Ajouter une facture / l''associer à des paiements', 'paiements', 'ACTION', false),
  (md5(random()::text || clock_timestamp()::text || 'factures.suppression'), 'factures.suppression', 'Supprimer une facture', 'paiements', 'ACTION', false)
ON CONFLICT ("code") DO NOTHING;

-- nouvelle permission  <-  permission qui la couvrait jusqu'ici
INSERT INTO "role_permissions" ("id_role_permission", "role_id", "permission_id")
SELECT md5(random()::text || clock_timestamp()::text || r."id_role" || nouv."code"), r."id_role", nouv."id_permission"
FROM (
  VALUES
    ('paiements.export', 'paiements.lecture'),
    ('factures.lecture', 'paiements.lecture'),
    ('paiements.creation', 'paiements.ecriture'),
    ('factures.ecriture', 'paiements.ecriture'),
    ('factures.suppression', 'paiements.suppression')
) AS correspondance("nouvelle", "ancienne")
JOIN "permissions" nouv ON nouv."code" = correspondance."nouvelle"
JOIN "permissions" anc ON anc."code" = correspondance."ancienne"
JOIN "role_permissions" rp ON rp."permission_id" = anc."id_permission"
JOIN "roles" r ON r."id_role" = rp."role_id"
ON CONFLICT ("role_id", "permission_id") DO NOTHING;

-- L'Administrateur a tous les droits (contrôle par code ADMIN), on les inscrit aussi pour que la
-- matrice de l'écran Rôles l'affiche correctement.
INSERT INTO "role_permissions" ("id_role_permission", "role_id", "permission_id")
SELECT md5(random()::text || clock_timestamp()::text || p."code"), r."id_role", p."id_permission"
FROM "roles" r, "permissions" p
WHERE r."code" = 'ADMIN'
  AND p."code" IN ('paiements.export', 'paiements.creation', 'factures.lecture', 'factures.ecriture', 'factures.suppression')
ON CONFLICT ("role_id", "permission_id") DO NOTHING;

-- Clés API (permissions en JSON) : même correspondance, pour qu'une clé qui lisait les paiements
-- garde l'export et les factures.
UPDATE "api_keys"
SET "permissions" = "permissions" || '["paiements.export", "factures.lecture"]'::jsonb
WHERE "permissions" @> '["paiements.lecture"]'::jsonb
  AND NOT "permissions" @> '["factures.lecture"]'::jsonb;

UPDATE "api_keys"
SET "permissions" = "permissions" || '["paiements.creation", "factures.ecriture"]'::jsonb
WHERE "permissions" @> '["paiements.ecriture"]'::jsonb
  AND NOT "permissions" @> '["factures.ecriture"]'::jsonb;
