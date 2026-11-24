/**
 * LECTURE SEULE : liste les campagnes dont les dates ont été saisies sans heure (avant le 2026-11-24),
 * pour corriger leurs heures depuis l'app. La correction (formulaire « Modifier la campagne ») recalcule
 * elle-même les paiements superviseur EN_ATTENTE ; les paiements payés ne sont jamais modifiés.
 *
 * En local      : node scripts/lister-campagnes-a-corriger.js
 * En production : docker cp scripts/lister-campagnes-a-corriger.js rp-camptrack:/tmp/liste.js
 *                 docker exec -w /app rp-camptrack node /tmp/liste.js
 * (le client Prisma est chargé depuis le dossier courant, d'où -w /app)
 */
// Script Node pur (CommonJS) : il doit tourner tel quel dans le conteneur de production, sans tsx
// eslint-disable-next-line @typescript-eslint/no-require-imports
const { createRequire } = require("module");
const requireDepuisApp = createRequire(process.cwd() + "/");
try { requireDepuisApp("dotenv").config(); } catch { /* en production, les variables sont déjà là */ }
const { PrismaClient } = requireDepuisApp("@prisma/client");

const prisma = new PrismaClient();
const MS_JOUR = 86_400_000;
const DECALAGE_BENIN = 3_600_000; // UTC+1
const numeroJour = (ms) => Math.floor((ms + DECALAGE_BENIN) / MS_JOUR);

// Même règle que lib/utils/dateHeureBenin.ts (seuil 0) : chaque jour touché compte, fin à 00:00 exclue
const joursRegle = (debut, fin) => {
  const premier = numeroJour(debut.getTime());
  const dernier = Math.max(premier, numeroJour(fin.getTime() - 1));
  return dernier - premier + 1;
};
const heureBenin = (d) => new Date(d.getTime() + DECALAGE_BENIN).toISOString().slice(11, 16);
const dateHeure = (d) =>
  d.toLocaleString("fr-FR", { timeZone: "Africa/Porto-Novo", day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" });
// Heures jamais choisies par l'utilisateur : 00:00 (renouvellement) ou 01:00 (ancien formulaire)
const sansHeure = (d) => ["00:00", "01:00"].includes(heureBenin(d));

async function main() {
  const campagnes = await prisma.campagne.findMany({
    where: { status: { not: "ANNULEE" }, paiements_superviseur: { some: { statut: { not: "ANNULE" } } } },
    select: {
      numero_campagne: true,
      nom_campagne: true,
      status: true,
      date_debut: true,
      date_fin: true,
      superviseur: { select: { nom: true, prenom: true } },
      paiements_superviseur: {
        where: { statut: { not: "ANNULE" } },
        select: { statut: true, nb_jours: true, tarif_journalier: true, montant_total: true },
      },
    },
    orderBy: { date_debut: "asc" },
  });

  const aCorriger = [];
  const aVerifier = [];
  for (const c of campagnes) {
    if (!sansHeure(c.date_debut) || !sansHeure(c.date_fin)) continue; // heures déjà saisies
    const ecartH = (c.date_fin.getTime() - c.date_debut.getTime()) / 3_600_000;
    const joursPayes = c.paiements_superviseur.reduce((a, p) => a + p.nb_jours, 0);
    const ligne = {
      "N°": c.numero_campagne ?? "-",
      Campagne: c.nom_campagne.slice(0, 40),
      Statut: c.status,
      "Début enregistré": dateHeure(c.date_debut),
      "Fin enregistrée": dateHeure(c.date_fin),
      Superviseur: c.superviseur ? `${c.superviseur.prenom} ${c.superviseur.nom}` : "-",
      "Jours payés": joursPayes,
      Paiements: [...new Set(c.paiements_superviseur.map((p) => p.statut))].join("/"),
      "Montant (F)": c.paiements_superviseur.reduce((a, p) => a + p.montant_total, 0),
    };
    if (ecartH <= 25) aCorriger.push(ligne);
    else if (
      heureBenin(c.date_fin) === "00:00" &&
      joursRegle(c.date_debut, c.date_fin) < joursPayes &&
      c.paiements_superviseur.some((p) => p.statut === "EN_ATTENTE") // tout payé : rien ne bougera
    ) aVerifier.push(ligne);
  }

  console.log(`\n1) CAMPAGNES PROBABLEMENT D'UNE JOURNÉE (saisies « jour → lendemain ») : ${aCorriger.length}`);
  console.log("   → Modifier la campagne, mettre la vraie heure de début et de fin LE MÊME JOUR, enregistrer.");
  if (aCorriger.length) console.table(aCorriger);

  console.log(`\n2) À VÉRIFIER (plusieurs jours, fin enregistrée à 00:00, paiement encore en attente) : ${aVerifier.length}`);
  console.log("   Paiements actuels corrects. Mais si leurs dates ou leur superviseur changent, le dernier jour ne");
  console.log("   compterait plus. Si le dernier jour a été travaillé, mettre sa vraie heure de fin.");
  if (aVerifier.length) console.table(aVerifier);

  console.log("\nAucune donnée n'a été modifiée (lecture seule).");
}

main()
  .catch((e) => { console.error(e); process.exitCode = 1; })
  .finally(() => prisma.$disconnect());
