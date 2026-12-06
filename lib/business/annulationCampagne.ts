/**
 * Annulation d'une campagne qui n'a finalement pas eu lieu (décision du 2026-12-04).
 *
 * Avant, passer une campagne en ANNULEE ne changeait que son statut : les affectations restaient
 * ACTIF et les prestataires restaient marqués non disponibles. Désormais, l'annulation :
 * - passe toutes ses affectations (non déjà annulées) en ANNULE ;
 * - annule les paiements prestataires encore EN_ATTENTE sans aucun versement ni tentative en cours ;
 * - remet les prestataires disponibles, sauf s'ils sont actifs sur une autre campagne en cours ;
 * - ne touche jamais à un paiement déjà versé (même partiellement) ni à un paiement en cours d'envoi.
 * Les paiements superviseur sont annulés par recalculerPaiementsSuperviseur, appelé par les routes.
 *
 * Garde-fous :
 * - refusée si un lot de paiement de la campagne est encore EN_ATTENTE (il a pu partir vers Proforma :
 *   il faut l'annuler d'abord) ;
 * - l'utilisateur doit retaper le nom de la campagne (confirmation exigée aussi côté serveur, pour
 *   qu'aucun appel direct à l'API ne puisse annuler par erreur).
 */

import type { Prisma, PrismaClient } from "@prisma/client";
import { AppError } from "@/lib/utils/errorHandler";
import { confirmationAnnulationValide, type ApercuAnnulation } from "./annulationCampagneRegles";

export { confirmationAnnulationValide, normaliserNom, type ApercuAnnulation } from "./annulationCampagneRegles";

type Db = PrismaClient | Prisma.TransactionClient;

/** Paiement prestataire annulable : en attente, rien de versé, aucune tentative de paiement en cours. */
const PAIEMENT_ANNULABLE = {
  statut: "EN_ATTENTE",
  transactions: { none: {} },
  tentatives: { none: { statut: { in: ["EN_ATTENTE", "ENREGISTREE"] } } },
} satisfies Prisma.PaiementPrestataireWhereInput;

const AFFECTATION_NON_ANNULEE = {
  OR: [{ status: null }, { status: { not: "ANNULE" } }],
} satisfies Prisma.PrestataireCampagneWhereInput;

/** Prestataires de la liste qui n'ont aucune autre affectation ACTIF sur une campagne en cours. */
async function prestatairesLiberables(db: Db, idCampagne: string, idsPrestataires: string[]): Promise<string[]> {
  if (idsPrestataires.length === 0) return [];
  const occupes = await db.prestataireCampagne.findMany({
    where: {
      id_prestataire: { in: idsPrestataires },
      id_campagne: { not: idCampagne },
      status: "ACTIF",
      campagne: { status: { notIn: ["TERMINEE", "ANNULEE"] } },
    },
    select: { id_prestataire: true },
  });
  const idsOccupes = new Set(occupes.map((o) => o.id_prestataire));
  return idsPrestataires.filter((id) => !idsOccupes.has(id));
}

export async function apercuAnnulation(db: Db, idCampagne: string): Promise<ApercuAnnulation> {
  const campagne = await db.campagne.findUnique({
    where: { id_campagne: idCampagne },
    select: {
      id_campagne: true,
      nom_campagne: true,
      status: true,
      renouvellements: { select: { id_campagne: true, nom_campagne: true, status: true } },
    },
  });
  if (!campagne) throw new AppError("Campagne non trouvée", 404);

  const [affectations, annulables, autresPaiements, supEnAttente, lotsEnAttente] = await Promise.all([
    db.prestataireCampagne.findMany({
      where: { id_campagne: idCampagne, ...AFFECTATION_NON_ANNULEE },
      select: { id_prestataire: true },
    }),
    db.paiementPrestataire.findMany({
      where: { id_campagne: idCampagne, ...PAIEMENT_ANNULABLE },
      select: { paiement_final: true },
    }),
    db.paiementPrestataire.findMany({
      where: { id_campagne: idCampagne, statut: { not: "ANNULE" }, NOT: PAIEMENT_ANNULABLE },
      select: { transactions: { select: { montant: true } } },
    }),
    db.paiementSuperviseur.findMany({
      where: { id_campagne: idCampagne, statut: "EN_ATTENTE" },
      select: { montant_total: true },
    }),
    db.lotPaiement.findMany({
      where: { id_campagne: idCampagne, statut: "EN_ATTENTE" },
      select: { reference: true },
    }),
  ]);

  const liberes = await prestatairesLiberables(
    db,
    idCampagne,
    [...new Set(affectations.map((a) => a.id_prestataire))]
  );

  const bloquants: string[] = [];
  if (campagne.status === "ANNULEE") bloquants.push("Cette campagne est déjà annulée.");
  if (campagne.status === "TERMINEE") bloquants.push("Une campagne terminée ne peut plus être annulée.");
  for (const lot of lotsEnAttente) {
    bloquants.push(
      `Le lot de paiement ${lot.reference} est encore en attente : annulez-le d'abord (écran Paiements → Lots).`
    );
  }

  return {
    id_campagne: campagne.id_campagne,
    nom_campagne: campagne.nom_campagne,
    statut: campagne.status,
    affectations_annulees: affectations.length,
    prestataires_liberes: liberes.length,
    paiements_prestataires_annules: {
      nombre: annulables.length,
      montant: annulables.reduce((s, p) => s + p.paiement_final, 0),
    },
    paiements_prestataires_conserves: {
      nombre: autresPaiements.length,
      montant_verse: autresPaiements.reduce((s, p) => s + p.transactions.reduce((s2, t) => s2 + t.montant, 0), 0),
    },
    paiements_superviseur_annules: {
      nombre: supEnAttente.length,
      montant: supEnAttente.reduce((s, p) => s + p.montant_total, 0),
    },
    renouvellements: campagne.renouvellements,
    bloquants,
  };
}

/**
 * Vérifie les garde-fous puis applique les effets de l'annulation sur les affectations, paiements
 * prestataires et prestataires. Ne change PAS le statut de la campagne : l'appelant le fait dans la
 * même transaction.
 */
export async function appliquerAnnulationCampagne(
  tx: Prisma.TransactionClient,
  idCampagne: string,
  confirmation: unknown
): Promise<{ affectationsAnnulees: number; paiementsAnnules: number; prestatairesLiberes: number }> {
  const apercu = await apercuAnnulation(tx, idCampagne);
  if (apercu.bloquants.length > 0) throw new AppError(apercu.bloquants.join(" "), 409);
  if (!confirmationAnnulationValide(apercu.nom_campagne, confirmation)) {
    throw new AppError(
      "Confirmation requise : retapez exactement le nom de la campagne pour l'annuler.",
      400
    );
  }

  const affectations = await tx.prestataireCampagne.findMany({
    where: { id_campagne: idCampagne, ...AFFECTATION_NON_ANNULEE },
    select: { id_prestataire: true },
  });
  const idsPrestataires = [...new Set(affectations.map((a) => a.id_prestataire))];

  const paiements = await tx.paiementPrestataire.updateMany({
    where: { id_campagne: idCampagne, ...PAIEMENT_ANNULABLE },
    data: { statut: "ANNULE" },
  });

  const maj = await tx.prestataireCampagne.updateMany({
    where: { id_campagne: idCampagne, ...AFFECTATION_NON_ANNULEE },
    data: { status: "ANNULE", date_fin: new Date() },
  });

  // Calculé APRÈS l'annulation des affectations de cette campagne : seules les autres comptent.
  const liberables = await prestatairesLiberables(tx, idCampagne, idsPrestataires);
  if (liberables.length > 0) {
    await tx.prestataire.updateMany({
      where: { id_prestataire: { in: liberables } },
      data: { disponible: true },
    });
  }

  return {
    affectationsAnnulees: maj.count,
    paiementsAnnules: paiements.count,
    prestatairesLiberes: liberables.length,
  };
}
