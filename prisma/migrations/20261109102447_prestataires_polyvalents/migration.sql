-- Prestataires polyvalents : code de service, famille de compatibilité, services secondaires.
-- Migration additive : aucune donnée supprimée.

-- 1. Code de service (SRV-001, SRV-002…) : colonne ajoutée nullable, remplie par ordre de création,
--    puis rendue obligatoire et unique.
ALTER TABLE "services" ADD COLUMN "code" TEXT;

UPDATE "services" s
SET "code" = 'SRV-' || lpad(n.rang::text, 3, '0')
FROM (
    SELECT "id_service", row_number() OVER (ORDER BY "created_at", "id_service") AS rang
    FROM "services"
) n
WHERE s."id_service" = n."id_service";

ALTER TABLE "services" ALTER COLUMN "code" SET NOT NULL;
CREATE UNIQUE INDEX "services_code_key" ON "services"("code");

-- 2. Famille de compatibilité : tout est POLYVALENT par défaut, sauf Tricycle, Minibus et VTC qui sont
--    chacun isolés. Pré-remplissage d'après le nom, vérifiable/modifiable ensuite dans l'écran Services.
ALTER TABLE "services" ADD COLUMN "famille" TEXT NOT NULL DEFAULT 'POLYVALENT';

UPDATE "services" SET "famille" = 'TRICYCLE' WHERE lower("nom") LIKE '%tricycle%';
UPDATE "services" SET "famille" = 'MINIBUS'
    WHERE lower("nom") LIKE '%mini bus%' OR lower("nom") LIKE '%minibus%' OR lower("nom") LIKE '%mini-bus%';
UPDATE "services" SET "famille" = 'VTC' WHERE lower("nom") LIKE '%vtc%';

-- 3. Services à pied de la famille polyvalente : pas de champs véhicule (valeur par défaut `true`
--    héritée à la création). Les valeurs déjà saisies restent en base, elles sont seulement masquées.
UPDATE "services" SET "necessite_vehicule" = false
WHERE "famille" = 'POLYVALENT'
  AND (lower("nom") LIKE '%velo%'
    OR lower("nom") LIKE '%vélo%'
    OR lower("nom") LIKE '%moving%'
    OR lower("nom") LIKE '%flyer%'
    OR lower("nom") LIKE '%holographique%'
    OR lower("nom") LIKE '%indoor%');

-- 4. Services secondaires d'un prestataire (vide au départ).
CREATE TABLE "prestataire_services_secondaires" (
    "id_prestataire" TEXT NOT NULL,
    "id_service" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "prestataire_services_secondaires_pkey" PRIMARY KEY ("id_prestataire","id_service")
);

CREATE INDEX "prestataire_services_secondaires_id_service_idx" ON "prestataire_services_secondaires"("id_service");

ALTER TABLE "prestataire_services_secondaires" ADD CONSTRAINT "prestataire_services_secondaires_id_prestataire_fkey" FOREIGN KEY ("id_prestataire") REFERENCES "prestataires"("id_prestataire") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "prestataire_services_secondaires" ADD CONSTRAINT "prestataire_services_secondaires_id_service_fkey" FOREIGN KEY ("id_service") REFERENCES "services"("id_service") ON DELETE RESTRICT ON UPDATE CASCADE;
