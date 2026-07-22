-- AlterTable: itineraire devient un attribut du rapport journalier (la journée),
-- et non plus de chaque arrêt individuel.
ALTER TABLE "rapports_journaliers" ADD COLUMN "itineraire" TEXT;

-- Backfill: reprendre, pour chaque rapport journalier existant, le premier itineraire
-- non-vide parmi ses arrêts (ordonné par "ordre") avant de supprimer l'ancienne colonne.
UPDATE "rapports_journaliers" AS rj
SET "itineraire" = sub.itineraire
FROM (
    SELECT DISTINCT ON (id_rapport_journalier) id_rapport_journalier, itineraire
    FROM "rapport_journalier_arrets"
    WHERE itineraire IS NOT NULL AND itineraire <> ''
    ORDER BY id_rapport_journalier, ordre ASC
) AS sub
WHERE rj."id_rapport_journalier" = sub.id_rapport_journalier;

-- AlterTable: l'itineraire n'est plus stocké par arrêt.
ALTER TABLE "rapport_journalier_arrets" DROP COLUMN "itineraire";
