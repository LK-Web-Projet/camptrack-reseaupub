import type { Prisma, PrismaClient } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { AppError } from "@/lib/utils/errorHandler";
import { ecrirePrestationGroupee, trouverPrestationGroupee } from "@/lib/business/prestationGroupee";

/**
 * Vérification matérielle (MaterielsCase) ↔ paiement du prestataire.
 *
 * Une vérification (une ligne par matériel) alimente le paiement d'INSTALLATION / RENOUVELLEMENT de
 * l'affectation : paiement_final = paiement_base − somme des pénalités (lignes MAUVAIS avec
 * penalite_appliquer). Le paiement de DÉSINSTALLATION est un autre paiement de la même affectation
 * et ne doit jamais être touché par une vérification.
 *
 * Un paiement déjà engagé (versement, statut PAYE/PARTIEL, ligne d'un lot non annulé, facture) est
 * figé : on refuse toute création / modification / suppression de vérification qui le changerait.
 */

type Db = PrismaClient | Prisma.TransactionClient;

export const TYPES_PAIEMENT_VERIFICATION = ["INSTALLATION", "RENOUVELLEMENT"] as const;

export interface PaiementVerrouInfo {
  statut: string;
  statut_paiement: boolean;
  id_facture: string | null;
  nb_transactions: number;
  lots: { reference: string; statut: string }[];
  /** Anti-double-paiement : une tentative individuelle EN_ATTENTE sur ce paiement */
  tentative_en_attente: boolean;
}

/** Raison pour laquelle le paiement ne peut plus être modifié par une vérification, ou null s'il est libre. */
export function raisonPaiementVerrouille(p: PaiementVerrouInfo): string | null {
  if (p.tentative_en_attente) {
    return "un paiement du prestataire est à vérifier (reprenez-le d'abord)";
  }
  if (p.statut === "PAYE" || p.statut === "PARTIEL" || p.statut_paiement || p.nb_transactions > 0) {
    return "le paiement du prestataire a déjà reçu un versement";
  }
  const lot = p.lots.find((l) => l.statut !== "ANNULE");
  if (lot) return `le paiement du prestataire est dans le lot de paiement ${lot.reference}`;
  if (p.id_facture) return "le paiement du prestataire est rattaché à une facture";
  return null;
}

/** paiement_final = base − pénalités, jamais négatif. */
export function calculerPaiementFinal(paiementBase: number, totalPenalites: number): number {
  return Math.max(0, paiementBase - totalPenalites);
}

/** Pénalité d'une ligne selon son état : seul MAUVAIS est pénalisé. */
export function penaliteSelonEtat(
  etat: "BON" | "MOYEN" | "MAUVAIS",
  montantConfigure: number | null
): { montant_penalite: number; penalite_appliquer: boolean } {
  if (etat === "MAUVAIS" && montantConfigure !== null) {
    return { montant_penalite: montantConfigure, penalite_appliquer: true };
  }
  return { montant_penalite: 0, penalite_appliquer: false };
}

/** Somme des pénalités appliquées pour un prestataire sur une campagne (même règle partout). */
export async function totalPenalites(db: Db, id_campagne: string, id_prestataire: string): Promise<number> {
  const agg = await db.materielsCase.aggregate({
    where: { id_campagne, id_prestataire, etat: "MAUVAIS", penalite_appliquer: true },
    _sum: { montant_penalite: true },
  });
  return agg._sum.montant_penalite ?? 0;
}

/** Paiement d'installation / renouvellement de l'affectation (jamais celui de désinstallation). */
export async function trouverPaiementVerification(db: Db, id_campagne: string, id_prestataire: string) {
  const p = await db.paiementPrestataire.findFirst({
    where: { id_campagne, id_prestataire, type: { in: [...TYPES_PAIEMENT_VERIFICATION] } },
    orderBy: { created_at: "asc" },
    select: {
      id_paiement: true,
      paiement_base: true,
      statut: true,
      statut_paiement: true,
      id_facture: true,
      _count: { select: { transactions: true } },
      lignes_lot: { select: { lot: { select: { reference: true, statut: true } } } },
      tentatives: { where: { statut: "EN_ATTENTE" }, select: { id_tentative: true }, take: 1 },
    },
  });
  if (!p) return null;
  return {
    id_paiement: p.id_paiement,
    paiement_base: p.paiement_base,
    statut: p.statut,
    verrou: raisonPaiementVerrouille({
      statut: p.statut,
      statut_paiement: p.statut_paiement,
      id_facture: p.id_facture,
      nb_transactions: p._count.transactions,
      lots: p.lignes_lot.map((l) => l.lot),
      tentative_en_attente: p.tentatives.length > 0,
    }),
  };
}

/**
 * Refuse l'opération si le paiement de vérification de l'affectation est figé.
 * `action` complète le message (« modifier cette vérification », …).
 */
export async function exigerPaiementModifiable(db: Db, id_campagne: string, id_prestataire: string, action: string) {
  const paiement = await trouverPaiementVerification(db, id_campagne, id_prestataire);
  const verrou = paiement ? paiement.verrou : (await trouverPrestationGroupee(db, id_campagne, id_prestataire)).verrou;
  if (verrou) throw new AppError(`Impossible de ${action} : ${verrou}.`, 409);
  return paiement;
}

/**
 * Recalcule (ou crée) le paiement d'installation / renouvellement d'après les vérifications restantes.
 * - Paiement existant : sanction + paiement_final mis à jour (paiement_base conservé).
 * - Aucun paiement : créé si `creation` est fourni (base de ConfigurationPaiement).
 * - Superviseur qui participe à sa campagne : la prestation s'ajoute à son paiement de supervision, sans
 *   paiement séparé (voir prestationGroupee).
 * - `supprimerSiVide` : s'il ne reste plus aucune vérification, le paiement (non engagé) est supprimé
 *   — il avait été créé par la vérification, et sa présence masque le bouton « Vérification matériel ».
 * Le verrou doit avoir été contrôlé avant (exigerPaiementModifiable).
 */
export async function synchroniserPaiementVerification(
  db: Db,
  id_campagne: string,
  id_prestataire: string,
  options: {
    creation?: { paiement_base: number; type: "INSTALLATION" | "RENOUVELLEMENT" };
    supprimerSiVide?: boolean;
  } = {}
): Promise<"cree" | "recalcule" | "supprime" | "aucun"> {
  const paiement = await trouverPaiementVerification(db, id_campagne, id_prestataire);
  const sanction = await totalPenalites(db, id_campagne, id_prestataire);

  if (paiement) {
    if (options.supprimerSiVide) {
      const restantes = await db.materielsCase.count({ where: { id_campagne, id_prestataire } });
      if (restantes === 0) {
        await db.paiementPrestataire.delete({ where: { id_paiement: paiement.id_paiement } });
        return "supprime";
      }
    }
    await db.paiementPrestataire.update({
      where: { id_paiement: paiement.id_paiement },
      data: { sanction_montant: sanction, paiement_final: calculerPaiementFinal(paiement.paiement_base, sanction) },
    });
    return "recalcule";
  }

  const { incluse, porteur } = await trouverPrestationGroupee(db, id_campagne, id_prestataire);
  if (incluse) {
    const vide =
      !!options.supprimerSiVide && (await db.materielsCase.count({ where: { id_campagne, id_prestataire } })) === 0;
    await ecrirePrestationGroupee(db, incluse, vide ? 0 : incluse.montant_prestation, vide ? 0 : sanction);
    return vide ? "supprime" : "recalcule";
  }
  if (options.creation && porteur && (await ecrirePrestationGroupee(db, porteur, options.creation.paiement_base, sanction))) {
    return "cree";
  }

  if (options.creation) {
    await db.paiementPrestataire.create({
      data: {
        id_campagne,
        id_prestataire,
        paiement_base: options.creation.paiement_base,
        paiement_final: calculerPaiementFinal(options.creation.paiement_base, sanction),
        sanction_montant: sanction,
        statut_paiement: false,
        type: options.creation.type,
      },
    });
    return "cree";
  }
  return "aucun";
}

/**
 * Supprime la vérification matérielle d'un prestataire sur une campagne : toutes ses lignes, ou une
 * seule (`id_materiels_case`). Le paiement est recalculé, ou supprimé s'il ne reste plus de ligne.
 * Refusé si le paiement est déjà engagé. Le statut de l'affectation n'est pas modifié : si le
 * prestataire a été libéré (INACTIF) à cause de cette vérification, il le reste.
 */
export async function supprimerVerificationMateriel(params: {
  id_campagne: string;
  id_prestataire: string;
  id_materiels_case?: string;
}) {
  const { id_campagne, id_prestataire, id_materiels_case } = params;

  return prisma.$transaction(async (tx) => {
    const where: Prisma.MaterielsCaseWhereInput = { id_campagne, id_prestataire };
    if (id_materiels_case) where.id_materiels_case = id_materiels_case;

    const nb = await tx.materielsCase.count({ where });
    if (nb === 0) throw new AppError("Aucune vérification matérielle trouvée pour ce prestataire sur cette campagne", 404);

    await exigerPaiementModifiable(tx, id_campagne, id_prestataire, "supprimer cette vérification");

    const { count } = await tx.materielsCase.deleteMany({ where });
    const paiement = await synchroniserPaiementVerification(tx, id_campagne, id_prestataire, { supprimerSiVide: true });

    return { nb_supprimees: count, paiement };
  });
}
