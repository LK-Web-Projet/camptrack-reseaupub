/**
 * Supprime les données ajoutées par scripts/seed-demo.ts, et seulement elles :
 * utilisateurs et clients en @demo.camptrack.bj, prestataires « DEMO-… », lieux créés pour la démo,
 * et tout ce qui en dépend (campagnes de ces clients, affectations, paiements, rapports…).
 * Les configurations de paiement ajoutées sont conservées (elles servent aussi aux vraies données).
 *
 *   npx tsx scripts/seed-demo-nettoyage.ts
 */
import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();
const DOMAINE_DEMO = "demo.camptrack.bj";
const LIEUX_DEMO = ["Carrefour Étoile Rouge", "Marché Dantokpa", "Ganhi", "Haie Vive", "Carrefour Godomey", "Campus d'Abomey-Calavi", "Place Jean Bayol", "Route des Pêches"];

async function main() {
  const users = (await prisma.user.findMany({ where: { email: { endsWith: `@${DOMAINE_DEMO}` } }, select: { id_user: true } })).map((x) => x.id_user);
  const clients = (await prisma.client.findMany({ where: { mail: { endsWith: `@${DOMAINE_DEMO}` } }, select: { id_client: true } })).map((x) => x.id_client);
  const presta = (await prisma.prestataire.findMany({ where: { id_verification: { startsWith: "DEMO-" } }, select: { id_prestataire: true } })).map((x) => x.id_prestataire);
  const campagnes = (await prisma.campagne.findMany({ where: { id_client: { in: clients } }, select: { id_campagne: true } })).map((x) => x.id_campagne);

  // Garde-fou : une campagne réelle (client hors démo) qui utiliserait un prestataire ou un utilisateur de démo
  const melange = await prisma.prestataireCampagne.count({ where: { id_prestataire: { in: presta }, id_campagne: { notIn: campagnes } } });
  if (melange > 0) console.warn(`⚠️  ${melange} affectation(s) de prestataires de démo sur des campagnes réelles : elles seront aussi supprimées.`);

  await prisma.$transaction(async (tx) => {
    const paiements = (await tx.paiementPrestataire.findMany({ where: { OR: [{ id_campagne: { in: campagnes } }, { id_prestataire: { in: presta } }] }, select: { id_paiement: true } })).map((x) => x.id_paiement);
    await tx.lotPaiementLigne.deleteMany({ where: { id_paiement: { in: paiements } } });
    await tx.transaction.deleteMany({ where: { id_paiement: { in: paiements } } });
    await tx.paiementPrestataire.deleteMany({ where: { id_paiement: { in: paiements } } });
    await tx.paiementSuperviseur.deleteMany({ where: { OR: [{ id_campagne: { in: campagnes } }, { id_superviseur: { in: users } }] } });
    await tx.materielsCase.deleteMany({ where: { OR: [{ id_campagne: { in: campagnes } }, { id_prestataire: { in: presta } }] } });
    await tx.rapports_journaliers.deleteMany({ where: { OR: [{ id_campagne: { in: campagnes } }, { id_auteur: { in: users } }] } });
    await tx.photoTerrain.deleteMany({ where: { OR: [{ id_campagne: { in: campagnes } }, { id_auteur: { in: users } }] } });
    await tx.ficheSuiviCampagne.deleteMany({ where: { id_campagne: { in: campagnes } } });
    await tx.prestataireCampagne.deleteMany({ where: { OR: [{ id_campagne: { in: campagnes } }, { id_prestataire: { in: presta } }] } });
    await tx.fichierCampagne.deleteMany({ where: { id_campagne: { in: campagnes } } });
    // Renouvellements d'abord (ils pointent vers leur campagne d'origine)
    await tx.campagne.deleteMany({ where: { id_campagne: { in: campagnes }, id_campagne_parent: { not: null } } });
    await tx.campagne.deleteMany({ where: { id_campagne: { in: campagnes } } });
    await tx.appel.deleteMany({ where: { OR: [{ id_prestataire: { in: presta } }, { id_utilisateur: { in: users } }] } });
    await tx.incident.deleteMany({ where: { id_prestataire: { in: presta } } });
    await tx.prestataire.deleteMany({ where: { id_prestataire: { in: presta } } });
    await tx.client.deleteMany({ where: { id_client: { in: clients } } });
    await tx.lieu.deleteMany({ where: { nom: { in: LIEUX_DEMO }, campagnes: { none: {} } } });
    await tx.refreshToken.deleteMany({ where: { userId: { in: users } } });
    await tx.notification.deleteMany({ where: { user_id: { in: users } } });
    await tx.user.deleteMany({ where: { id_user: { in: users } } });
  }, { timeout: 120000 });

  console.log(`Supprimé : ${campagnes.length} campagnes, ${presta.length} prestataires, ${clients.length} clients, ${users.length} utilisateurs.`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
