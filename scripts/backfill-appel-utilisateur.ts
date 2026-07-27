import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

const SUPERVISEUR_EMAIL = 'superviseur@reseaupub.com';

async function main() {
  const apply = process.argv.includes('--apply');

  const superviseur = await prisma.user.findUnique({
    where: { email: SUPERVISEUR_EMAIL },
    select: { id_user: true, nom: true, prenom: true, type_user: true },
  });

  if (!superviseur) {
    throw new Error(`Utilisateur superviseur introuvable (${SUPERVISEUR_EMAIL})`);
  }

  const appelsSansAuteur = await prisma.appel.findMany({
    where: { id_utilisateur: null },
    select: { id_appel: true, date_appel: true, motif: true },
  });

  console.log(`Superviseur cible : ${superviseur.prenom} ${superviseur.nom} (${superviseur.id_user})`);
  console.log(`${appelsSansAuteur.length} appel(s) sans auteur à rattacher.`);

  if (!apply) {
    console.log('\nDry-run (aucune écriture en base). Relancer avec --apply pour appliquer.');
    return;
  }

  const result = await prisma.appel.updateMany({
    where: { id_utilisateur: null },
    data: { id_utilisateur: superviseur.id_user },
  });

  console.log(`\n${result.count} appel(s) rattaché(s) à ${superviseur.prenom} ${superviseur.nom}.`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
