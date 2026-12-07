/**
 * Rattrapage ponctuel (décision du 2026-12-04) — désinstallation des renouvellements déjà terminés.
 *
 * Contexte : jusqu'au 2026-12-04, désinstaller un prestataire sur une campagne mère recopiait la
 * désinstallation sur ses renouvellements (propagation). Cette propagation est supprimée et l'écran
 * Désinstallation liste désormais aussi les renouvellements. Sans rattrapage, il afficherait d'un coup
 * des renouvellements déjà démontés (mère désinstallée, renouvellement jamais touché).
 *
 * Ce script fait, une seule fois, ce que faisait l'ancienne propagation pour l'historique :
 * pour chaque renouvellement TERMINÉ (statut TERMINEE ou date de fin passée), chaque affectation sans
 * date de désinstallation, non annulée, dont le MÊME prestataire a été désinstallé sur la campagne
 * d'origine de la série → on recopie la date de désinstallation de la mère (et ACTIF → INACTIF).
 * - AUCUN paiement n'est créé (le paiement de désinstallation existe déjà sur la mère).
 * - Les affectations dont la mère n'a pas été désinstallée ne sont PAS touchées : elles restent à
 *   désinstaller et apparaissent normalement dans l'écran.
 * - Ni celles dont la mère a été désinstallée AVANT le début du renouvellement (le prestataire a été
 *   réinstallé pour le renouvellement : son démontage reste à enregistrer).
 *
 * Utilisation :
 *   Lecture seule (par défaut) : liste ce qui serait modifié, ne change rien
 *     node scripts/rattrapage-desinstallation-renouvellements.cjs
 *   Application (après validation de la liste) :
 *     node scripts/rattrapage-desinstallation-renouvellements.cjs --appliquer
 *
 *   Production (VPS, depuis le dossier du dépôt) — même script, exécuté dans le conteneur :
 *     docker exec -i rp-camptrack node - < scripts/rattrapage-desinstallation-renouvellements.cjs
 *     docker exec -i rp-camptrack node - --appliquer < scripts/rattrapage-desinstallation-renouvellements.cjs
 *
 * Le script peut être relancé sans risque : une affectation déjà rattrapée a une date de
 * désinstallation et n'est plus sélectionnée.
 */

// Script CommonJS exécuté tel quel par `node` (y compris via stdin dans le conteneur) : require est voulu.
// eslint-disable-next-line @typescript-eslint/no-require-imports
const { PrismaClient } = require(require.resolve("@prisma/client", { paths: [process.cwd()] }));

const appliquer = process.argv.includes("--appliquer");
const prisma = new PrismaClient();

// Série = campagne d'origine (racine) + tous ses renouvellements, à tout niveau.
const CTE_CANDIDATS = `
  WITH RECURSIVE serie AS (
    SELECT id_campagne, id_campagne AS racine
    FROM campagnes
    WHERE id_campagne_parent IS NULL
    UNION ALL
    SELECT c.id_campagne, s.racine
    FROM campagnes c
    JOIN serie s ON c.id_campagne_parent = s.id_campagne
  ),
  candidats AS (
    SELECT
      pc_r.id_campagne,
      pc_r.id_prestataire,
      pc_m.date_desinstallation AS date_mere
    FROM serie s
    JOIN campagnes c ON c.id_campagne = s.id_campagne
    JOIN prestataires_campagne pc_r ON pc_r.id_campagne = s.id_campagne
    JOIN prestataires_campagne pc_m ON pc_m.id_campagne = s.racine AND pc_m.id_prestataire = pc_r.id_prestataire
    WHERE s.id_campagne <> s.racine
      AND (c.status = 'TERMINEE' OR c.date_fin < now())
      AND c.status <> 'ANNULEE'
      AND pc_r.date_desinstallation IS NULL
      AND (pc_r.status IS NULL OR pc_r.status <> 'ANNULE')
      AND pc_m.date_desinstallation IS NOT NULL
      -- Mère désinstallée AVANT le début du renouvellement : le prestataire a été réinstallé pour
      -- le renouvellement, ce démontage-là reste à enregistrer — on ne recopie pas.
      AND pc_m.date_desinstallation >= c.date_debut
  )
`;

async function main() {
  const lignes = await prisma.$queryRawUnsafe(`
    ${CTE_CANDIDATS}
    SELECT c.nom_campagne, p.nom, p.prenom, pc.status::text AS statut, ca.date_mere
    FROM candidats ca
    JOIN campagnes c ON c.id_campagne = ca.id_campagne
    JOIN prestataires p ON p.id_prestataire = ca.id_prestataire
    JOIN prestataires_campagne pc ON pc.id_campagne = ca.id_campagne AND pc.id_prestataire = ca.id_prestataire
    ORDER BY c.nom_campagne, p.nom, p.prenom
  `);

  console.log(`\n${lignes.length} affectation(s) de renouvellement à rattraper :\n`);
  for (const l of lignes) {
    const date = new Date(l.date_mere).toLocaleString("fr-FR", { timeZone: "Africa/Porto-Novo" });
    console.log(` - ${l.nom_campagne} | ${l.nom} ${l.prenom} | statut ${l.statut ?? "—"} | désinstallation recopiée : ${date}`);
  }

  if (!appliquer) {
    console.log("\nLecture seule : rien n'a été modifié. Relancer avec --appliquer après validation de la liste.\n");
    return;
  }

  const n = await prisma.$executeRawUnsafe(`
    ${CTE_CANDIDATS}
    UPDATE prestataires_campagne pc
    SET date_desinstallation = ca.date_mere,
        status = CASE WHEN pc.status = 'ACTIF' THEN 'INACTIF'::"AffectationStatus" ELSE pc.status END
    FROM candidats ca
    WHERE pc.id_campagne = ca.id_campagne AND pc.id_prestataire = ca.id_prestataire
  `);
  console.log(`\n${n} affectation(s) mise(s) à jour. Aucun paiement créé.\n`);
}

main()
  .catch((e) => {
    console.error("Erreur :", e.message);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
