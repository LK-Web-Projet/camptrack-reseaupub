/**
 * Correction manuelle du montant d'un paiement superviseur déjà marqué PAYÉ, quand l'argent n'a pas
 * encore été versé (ex. paiement enregistré à 3 500 F alors que le superviseur doit recevoir 3 300 F).
 *
 * Le paiement reste PAYÉ (il est déjà enregistré dans Proforma : le repasser en attente permettrait de
 * le payer une deuxième fois). Seul le montant de CE paiement est corrigé : le tarif journalier et le
 * nombre de jours ne changent pas (tarif × jours peut donc différer du montant ; aucun automatisme ne
 * recalcule un paiement réglé). Une note est posée sur le paiement et une trace dans l'historique (audit).
 *
 * ⚠ La dépense de caisse déjà créée dans Proforma (cash_journal_entry_id) n'est PAS corrigée par ce
 * script : CampTrack ne peut pas modifier une dépense Proforma. Un administrateur Finance doit la
 * ramener au nouveau montant.
 *
 * Usage :
 *   pnpm corriger:paiement-superviseur --lister "nom du superviseur ou de la campagne"
 *   pnpm corriger:paiement-superviseur --id <id_paiement_superviseur> --montant 3300 --motif "montant convenu 3300" --par admin@exemple.com
 *   … même commande + --apply pour écrire en base (sans --apply : simulation, rien n'est écrit)
 */
import { PrismaClient, StatutPaiement, TypePaiementSuperviseur } from '@prisma/client';

const prisma = new PrismaClient();

function arg(nom: string): string | undefined {
  const i = process.argv.indexOf(`--${nom}`);
  return i >= 0 ? process.argv[i + 1] : undefined;
}

const fcfa = (n: number) => `${n.toLocaleString('fr-FR')} F`;
const jour = (d: Date) => d.toLocaleDateString('fr-FR', { timeZone: 'Africa/Porto-Novo' });

async function lister(texte: string) {
  const paiements = await prisma.paiementSuperviseur.findMany({
    where: {
      OR: [
        { superviseur: { nom: { contains: texte, mode: 'insensitive' } } },
        { superviseur: { prenom: { contains: texte, mode: 'insensitive' } } },
        { campagne: { nom_campagne: { contains: texte, mode: 'insensitive' } } },
      ],
    },
    include: {
      superviseur: { select: { nom: true, prenom: true } },
      campagne: { select: { nom_campagne: true } },
    },
    orderBy: { created_at: 'desc' },
    take: 30,
  });
  if (paiements.length === 0) {
    console.log(`Aucun paiement superviseur trouvé pour « ${texte} ».`);
    return;
  }
  for (const p of paiements) {
    console.log(
      [
        p.id_paiement_superviseur,
        p.statut.padEnd(10),
        `${p.superviseur.prenom} ${p.superviseur.nom}`,
        p.campagne.nom_campagne,
        `${jour(p.date_debut)} → ${jour(p.date_fin)}`,
        p.type === TypePaiementSuperviseur.TIERS ? 'tiers' : `${p.nb_jours} j × ${fcfa(p.tarif_journalier)}`,
        `= ${fcfa(p.montant_total)}`,
        p.cash_journal_entry_id ? `Proforma n°${p.cash_journal_entry_id}` : '',
      ].join(' | ')
    );
  }
}

async function corriger(id: string, montant: number, motif: string, par: string | undefined, apply: boolean) {
  const p = await prisma.paiementSuperviseur.findUnique({
    where: { id_paiement_superviseur: id },
    include: {
      superviseur: { select: { nom: true, prenom: true } },
      campagne: { select: { nom_campagne: true } },
    },
  });
  if (!p) throw new Error(`Paiement superviseur introuvable : ${id}`);

  if (p.statut === StatutPaiement.EN_ATTENTE) {
    throw new Error(
      "Ce paiement est encore EN ATTENTE : son montant est recalculé automatiquement (tarif × jours). " +
        'Corrigez plutôt le tarif journalier superviseur du service avant de le payer.'
    );
  }
  if (p.statut === StatutPaiement.ANNULE) throw new Error('Ce paiement est annulé : rien à corriger.');
  if (Math.abs(p.montant_total - montant) < 0.01) {
    console.log(`Le paiement est déjà à ${fcfa(montant)} : rien à faire.`);
    return;
  }

  let userId = 'script:corriger-paiement-superviseur';
  if (par) {
    const user = await prisma.user.findFirst({ where: { email: par }, select: { id_user: true } });
    if (!user) throw new Error(`Aucun utilisateur avec l'email ${par}`);
    userId = user.id_user;
  }

  const note = `Montant corrigé de ${fcfa(p.montant_total)} à ${fcfa(montant)} le ${jour(new Date())}${motif ? ` (${motif})` : ''}`;
  const description = p.description ? `${p.description} — ${note}` : note;

  console.log('Paiement à corriger');
  console.log(`  Superviseur : ${p.superviseur.prenom} ${p.superviseur.nom}`);
  console.log(`  Campagne    : ${p.campagne.nom_campagne}`);
  console.log(`  Période     : ${jour(p.date_debut)} → ${jour(p.date_fin)} (${p.nb_jours} j)`);
  console.log(`  Statut      : ${p.statut} (inchangé)`);
  console.log(`  Montant     : ${fcfa(p.montant_total)} → ${fcfa(montant)}`);
  if (p.type === TypePaiementSuperviseur.JOURNALIER) {
    console.log(`  Tarif/jour  : ${fcfa(p.tarif_journalier)} (inchangé)`);
  }
  console.log(`  Note        : ${note}`);
  if (p.id_facture) console.log('  ⚠ Ce paiement est rattaché à une facture : vérifiez aussi le montant de la facture.');
  if (p.cash_journal_entry_id) {
    console.log(`  ⚠ Dépense Proforma n°${p.cash_journal_entry_id} à ramener à ${fcfa(montant)} par un administrateur Finance.`);
  }

  if (!apply) {
    console.log('\nSimulation : rien n\'a été écrit. Relancez avec --apply pour appliquer.');
    return;
  }

  await prisma.$transaction(async (tx) => {
    // Conditionnel : si le paiement a changé depuis la lecture, on n'écrit rien
    const { count } = await tx.paiementSuperviseur.updateMany({
      where: { id_paiement_superviseur: id, statut: p.statut, montant_total: p.montant_total },
      data: { montant_total: montant, description },
    });
    if (count === 0) throw new Error('Le paiement a été modifié entre-temps : relancez le script.');
    await tx.auditLog.create({
      data: {
        user_id: userId,
        action: 'PAIEMENT_SUPERVISEUR_MONTANT_CORRIGE',
        ressource: 'PAIEMENT',
        details: {
          id_paiement_superviseur: id,
          ancien_montant: p.montant_total,
          nouveau_montant: montant,
          motif: motif || null,
          cash_journal_entry_id: p.cash_journal_entry_id,
        },
      },
    });
  });
  console.log('\nCorrection appliquée.');
  if (p.cash_journal_entry_id) {
    console.log(`N'oubliez pas : faire corriger la dépense Proforma n°${p.cash_journal_entry_id} à ${fcfa(montant)}.`);
  }
}

async function main() {
  const texte = arg('lister');
  if (texte) return lister(texte);

  const id = arg('id');
  const montant = Number(arg('montant'));
  if (!id || !Number.isFinite(montant) || montant <= 0) {
    console.log('Usage :');
    console.log('  --lister "<superviseur ou campagne>"            trouver l\'id du paiement');
    console.log('  --id <id> --montant <F> [--motif "..."] [--par <email>] [--apply]');
    process.exit(1);
  }
  await corriger(id, Math.round(montant * 100) / 100, (arg('motif') ?? '').trim(), arg('par'), process.argv.includes('--apply'));
}

main()
  .catch((e) => {
    console.error(e instanceof Error ? e.message : e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
