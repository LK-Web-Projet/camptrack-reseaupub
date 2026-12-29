import type { PrismaClient } from "@prisma/client";
import { actualiserCumulSuperviseur, montantSuperviseur } from "@/lib/business/paiementSuperviseur";
import { raisonPaiementVerrouille, totalPenalites, TYPES_PAIEMENT_VERIFICATION } from "@/lib/business/verificationMateriel";

/**
 * « Tout regrouper » : campagnes d'un prestataire relié à un superviseur où prestation et supervision sont
 * encore deux paiements. Lecture seulement : chaque regroupement passe par regrouperAvecSupervision.
 */
export interface Regroupable {
  id_paiement: string;
  campagne: string;
  supervision: number;
  prestation: number;
  penalite: number;
  total: number;
}
export interface Regroupements {
  regroupables: Regroupable[];
  impossibles: { campagne: string; raison: string }[];
}

export async function listerRegroupements(prisma: PrismaClient, idPrestataire: string): Promise<Regroupements> {
  const resultat: Regroupements = { regroupables: [], impossibles: [] };
  const fiche = await prisma.prestataire.findUnique({ where: { id_prestataire: idPrestataire }, select: { id_utilisateur: true } });
  if (!fiche?.id_utilisateur) return resultat;

  // Jours terminés à jour, comme dans l'onglet Superviseurs
  await actualiserCumulSuperviseur(prisma, { idSuperviseur: fiche.id_utilisateur });

  const paiements = await prisma.paiementPrestataire.findMany({
    where: {
      id_prestataire: idPrestataire,
      type: { in: [...TYPES_PAIEMENT_VERIFICATION] },
      affectation: { campagne: { status: { not: "ANNULEE" } } },
    },
    orderBy: { created_at: "asc" },
    select: {
      id_paiement: true, id_campagne: true, paiement_base: true, statut: true, statut_paiement: true, id_facture: true,
      _count: { select: { transactions: true } },
      lignes_lot: { select: { lot: { select: { reference: true, statut: true } } } },
      tentatives: { where: { statut: "EN_ATTENTE" }, select: { id_tentative: true }, take: 1 },
      affectation: { select: { campagne: { select: { nom_campagne: true, service: { select: { necessite_vehicule: true } } } } } },
    },
  });
  const supervisions = await prisma.paiementSuperviseur.findMany({
    where: {
      id_superviseur: fiche.id_utilisateur,
      id_campagne: { in: paiements.map((p) => p.id_campagne) },
      type: "JOURNALIER",
      statut: { not: "ANNULE" },
    },
    orderBy: [{ date_debut: "asc" }, { created_at: "asc" }],
    select: {
      id_campagne: true, statut: true, id_facture: true, nb_jours: true, tarif_journalier: true,
      montant_prestation: true, sanction_montant: true,
    },
  });

  const vues = new Set<string>();
  for (const p of paiements) {
    // Un seul paiement de prestation par campagne : le plus ancien, comme au regroupement
    if (vues.has(p.id_campagne)) continue;
    vues.add(p.id_campagne);
    if (p.statut === "ANNULE") continue;
    const siennes = supervisions.filter((s) => s.id_campagne === p.id_campagne);
    if (siennes.length === 0 || siennes.some((s) => s.montant_prestation > 0)) continue;

    const { nom_campagne: campagne, service } = p.affectation.campagne;
    const prestationPayee = p.statut === "PAYE";
    const supervisionPayee = siennes.every((s) => s.statut === "PAYE");
    if (prestationPayee && supervisionPayee) continue; // tout est réglé : rien à faire

    const refuser = (raison: string) => resultat.impossibles.push({ campagne, raison });
    const verrou = raisonPaiementVerrouille({
      statut: p.statut,
      statut_paiement: p.statut_paiement,
      id_facture: p.id_facture,
      nb_transactions: p._count.transactions,
      lots: p.lignes_lot.map((l) => l.lot),
      tentative_en_attente: p.tentatives.length > 0,
    });
    const porteur = siennes.find((s) => s.statut === "EN_ATTENTE" && !s.id_facture);

    if (service.necessite_vehicule) refuser("service avec véhicule : les deux paiements restent séparés");
    else if (prestationPayee) refuser("prestation déjà payée : il reste à payer la supervision");
    else if (supervisionPayee) refuser("supervision déjà payée : il reste à payer la prestation");
    else if (verrou) refuser(verrou);
    else if (!porteur) refuser("la supervision est rattachée à une facture");
    else {
      const penalite = await totalPenalites(prisma, p.id_campagne, idPrestataire);
      resultat.regroupables.push({
        id_paiement: p.id_paiement,
        campagne,
        supervision: porteur.nb_jours * porteur.tarif_journalier,
        prestation: p.paiement_base,
        penalite,
        total: montantSuperviseur({ ...porteur, montant_prestation: p.paiement_base, sanction_montant: penalite }),
      });
    }
  }
  return resultat;
}
