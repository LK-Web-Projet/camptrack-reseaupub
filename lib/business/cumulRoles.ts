import type { PrismaClient } from "@prisma/client";
import { AppError } from "@/lib/utils/errorHandler";
import { calculerPaiementFinal, totalPenalites, trouverPaiementVerification } from "@/lib/business/verificationMateriel";
import { ecrirePrestationGroupee, paiementsSupervision, trouverPrestationGroupee } from "@/lib/business/prestationGroupee";
import { montantSuperviseur } from "@/lib/business/paiementSuperviseur";

/**
 * Superviseur qui participe aussi à sa campagne sans véhicule : regroupe sa prestation et sa supervision
 * en un seul paiement (voir prestationGroupee), ou les sépare à nouveau quand la situation change (lien
 * retiré, superviseur remplacé avant d'avoir commencé, service passé « avec véhicule »).
 * Un paiement réglé ou engagé (lot, facture, tentative) n'est jamais touché : avertissement à la place.
 */

export interface Lien {
  id_prestataire: string;
  id_utilisateur: string;
}

interface OptionsCumul {
  /** Lien qui vient d'être retiré : la prestation est ressortie de son paiement de supervision. */
  ancienLien?: Lien;
  /** Agir aussi sur une campagne terminée (action explicite). Par défaut, l'historique n'est pas touché. */
  inclureTerminees?: boolean;
  /** Seulement ce prestataire (sinon tous ceux de la campagne qui sont reliés à un superviseur). */
  idPrestataire?: string;
}

/**
 * Met les paiements d'une campagne en accord avec la règle. Peut être relancée sans risque : sans rien
 * à changer, elle n'écrit rien. Renvoie les cas à régulariser à la main.
 */
export async function reconcilierCumulRoles(
  prisma: PrismaClient,
  idCampagne: string,
  options: OptionsCumul = {}
): Promise<string[]> {
  const campagne = await prisma.campagne.findUnique({
    where: { id_campagne: idCampagne },
    select: {
      status: true,
      id_campagne_parent: true,
      affectations: {
        where: {
          prestataire: { id_utilisateur: { not: null } },
          ...(options.idPrestataire ? { id_prestataire: options.idPrestataire } : {}),
        },
        select: { id_prestataire: true, prestataire: { select: { id_utilisateur: true } } },
      },
    },
  });
  if (!campagne || campagne.status === "ANNULEE") return [];
  if (campagne.status === "TERMINEE" && !options.inclureTerminees) return [];

  // L'ancien lien d'abord : la prestation ressortie peut entrer dans le paiement du nouveau superviseur relié
  const liens: Lien[] = [
    ...(options.ancienLien ? [options.ancienLien] : []),
    ...campagne.affectations.map((a) => ({ id_prestataire: a.id_prestataire, id_utilisateur: a.prestataire.id_utilisateur! })),
  ];
  const avertissements: string[] = [];

  for (const { id_prestataire, id_utilisateur } of liens) {
    await prisma.$transaction(async (tx) => {
      // Une seule mise en accord à la fois par campagne
      await tx.$queryRaw`SELECT 1 FROM campagnes WHERE id_campagne = ${idCampagne} FOR NO KEY UPDATE`;

      const affectation = await tx.prestataireCampagne.findUnique({
        where: { id_campagne_id_prestataire: { id_campagne: idCampagne, id_prestataire } },
        select: {
          prestataire: { select: { id_utilisateur: true } },
          campagne: { select: { service: { select: { necessite_vehicule: true } } } },
        },
      });
      const regroupable =
        affectation?.prestataire.id_utilisateur === id_utilisateur && !affectation.campagne.service.necessite_vehicule;

      const supervisions = await paiementsSupervision(tx, idCampagne, id_utilisateur);
      const portent = supervisions.filter((p) => p.montant_prestation > 0);
      // Prestation déjà payée ou facturée avec la supervision : terminé
      if (portent.some((p) => p.statut === "PAYE" || p.statut === "PARTIEL" || (p.statut === "EN_ATTENTE" && p.id_facture))) return;
      const enPlace = portent.filter((p) => p.statut === "EN_ATTENTE");
      const porteur = regroupable ? enPlace[0] ?? supervisions.find((p) => p.statut === "EN_ATTENTE" && !p.id_facture) : undefined;

      // Verrou : pas de versement sur le paiement séparé pendant qu'on le regroupe
      await tx.$queryRaw`SELECT 1 FROM paiements_prestataire WHERE id_campagne = ${idCampagne} AND id_prestataire = ${id_prestataire} FOR UPDATE`;
      const separe = await trouverPaiementVerification(tx, idCampagne, id_prestataire);
      if (separe) {
        if (!porteur || separe.statut === "ANNULE") return;
        if (separe.verrou) {
          avertissements.push(`Superviseur aussi prestataire : ${separe.verrou}. Ses deux paiements restent séparés.`);
          return;
        }
        const sanction = await totalPenalites(tx, idCampagne, id_prestataire);
        if (await ecrirePrestationGroupee(tx, porteur, separe.paiement_base, sanction)) {
          await tx.paiementPrestataire.delete({ where: { id_paiement: separe.id_paiement } });
        }
        return;
      }

      if (portent.length === 0) return; // matériel pas encore vérifié : la prestation viendra à ce moment-là
      if (porteur && portent.length === 1 && portent[0] === porteur) return; // déjà en place

      // La prestation est au mauvais endroit (paiement annulé, lien retiré…) : la déplacer
      const { montant_prestation: base } = portent[0];
      for (const p of portent) await ecrirePrestationGroupee(tx, p, 0, 0);
      const sanction = await totalPenalites(tx, idCampagne, id_prestataire);
      if (porteur) {
        await ecrirePrestationGroupee(tx, porteur, base, sanction);
      } else if (affectation) {
        await tx.paiementPrestataire.create({
          data: {
            id_campagne: idCampagne,
            id_prestataire,
            paiement_base: base,
            paiement_final: calculerPaiementFinal(base, sanction),
            sanction_montant: sanction,
            statut_paiement: false,
            type: campagne.id_campagne_parent ? "RENOUVELLEMENT" : "INSTALLATION",
          },
        });
      }
    }, { maxWait: 10000, timeout: 30000 });
  }
  return avertissements;
}

/**
 * Bouton « Regrouper avec la supervision » : regroupe un paiement de prestation déjà créé, y compris sur une
 * campagne terminée. Lève si ce n'est pas possible, avec la raison.
 */
export async function regrouperAvecSupervision(prisma: PrismaClient, idPaiement: string) {
  const paiement = await prisma.paiementPrestataire.findUnique({
    where: { id_paiement: idPaiement },
    select: { id_campagne: true, id_prestataire: true, paiement_base: true, type: true },
  });
  if (!paiement) throw new AppError("Paiement non trouvé", 404);
  const { id_campagne, id_prestataire } = paiement;
  if (paiement.type !== "INSTALLATION" && paiement.type !== "RENOUVELLEMENT") {
    throw new AppError("Seul le paiement de la prestation peut être regroupé avec la supervision", 400);
  }

  const avertissements = await reconcilierCumulRoles(prisma, id_campagne, { inclureTerminees: true, idPrestataire: id_prestataire });
  const { incluse } = await trouverPrestationGroupee(prisma, id_campagne, id_prestataire);
  const reste = await prisma.paiementPrestataire.count({ where: { id_paiement: idPaiement } });
  if (!incluse || reste > 0) {
    throw new AppError(
      avertissements[0] ?? "Regroupement impossible : cette personne n'a pas de paiement de supervision en attente sur cette campagne (sans véhicule)",
      409
    );
  }
  return {
    id_campagne,
    id_prestataire,
    prestation: paiement.paiement_base,
    id_paiement_superviseur: incluse.id_paiement_superviseur,
    montant_total: montantSuperviseur(incluse),
  };
}

interface PaiementListe {
  id_paiement: string;
  type: string;
  statut: string;
  id_facture: string | null;
  transactions: unknown[];
  lignes_lot: unknown[];
  tentatives: unknown[];
  affectation: { id_campagne: string; id_prestataire: string };
}

/** Parmi les paiements affichés, ceux que le bouton « Regrouper avec la supervision » peut regrouper. */
export async function idsRegroupables(prisma: PrismaClient, paiements: PaiementListe[]): Promise<Set<string>> {
  const libres = paiements.filter(
    (p) =>
      (p.type === "INSTALLATION" || p.type === "RENOUVELLEMENT") && p.statut === "EN_ATTENTE" && !p.id_facture &&
      p.transactions.length === 0 && p.lignes_lot.length === 0 && p.tentatives.length === 0
  );
  if (libres.length === 0) return new Set();

  const fiches = await prisma.prestataire.findMany({
    where: { id_prestataire: { in: libres.map((p) => p.affectation.id_prestataire) }, id_utilisateur: { not: null } },
    select: { id_prestataire: true, id_utilisateur: true },
  });
  if (fiches.length === 0) return new Set();
  const utilisateurDe = new Map(fiches.map((f) => [f.id_prestataire, f.id_utilisateur!]));

  const supervisions = await prisma.paiementSuperviseur.findMany({
    where: {
      id_superviseur: { in: [...utilisateurDe.values()] },
      id_campagne: { in: libres.map((p) => p.affectation.id_campagne) },
      type: "JOURNALIER",
      statut: { not: "ANNULE" },
      campagne: { status: { not: "ANNULEE" }, service: { necessite_vehicule: false } },
    },
    select: { id_campagne: true, id_superviseur: true, statut: true, id_facture: true, montant_prestation: true },
  });
  return new Set(
    libres
      .filter((p) => {
        const siennes = supervisions.filter(
          (s) => s.id_campagne === p.affectation.id_campagne && s.id_superviseur === utilisateurDe.get(p.affectation.id_prestataire)
        );
        return siennes.every((s) => s.montant_prestation === 0) && siennes.some((s) => s.statut === "EN_ATTENTE" && !s.id_facture);
      })
      .map((p) => p.id_paiement)
  );
}

/** reconcilierCumulRoles sans jamais faire échouer l'action qui vient d'être enregistrée. */
export async function reconcilierSansBloquer(prisma: PrismaClient, idCampagne: string, options?: OptionsCumul): Promise<string[]> {
  try {
    const avertissements = await reconcilierCumulRoles(prisma, idCampagne, options);
    if (avertissements.length > 0) console.warn(`[cumulRoles] campagne ${idCampagne} :`, avertissements.join(" | "));
    return avertissements;
  } catch (e) {
    console.error(`[cumulRoles] campagne ${idCampagne} : échec`, e);
    return ["Les paiements du superviseur qui participe à la campagne n'ont pas pu être mis à jour."];
  }
}

/** Service passé « avec » ou « sans véhicule » : campagnes non terminées où un superviseur est aussi prestataire. */
export async function reconcilierCumulsDuService(prisma: PrismaClient, idService: string): Promise<void> {
  const campagnes = await prisma.campagne.findMany({
    where: {
      id_service: idService,
      status: { notIn: ["TERMINEE", "ANNULEE"] },
      affectations: { some: { prestataire: { id_utilisateur: { not: null } } } },
    },
    select: { id_campagne: true },
  });
  for (const c of campagnes) await reconcilierSansBloquer(prisma, c.id_campagne);
}

/** Lien d'une fiche prestataire ajouté, changé ou retiré : campagnes non terminées où elle est affectée. */
export async function reconcilierApresLien(prisma: PrismaClient, idPrestataire: string, ancienUtilisateur: string | null): Promise<string[]> {
  const affectations = await prisma.prestataireCampagne.findMany({
    where: { id_prestataire: idPrestataire, campagne: { status: { notIn: ["TERMINEE", "ANNULEE"] } } },
    select: { id_campagne: true },
  });
  const ancienLien = ancienUtilisateur ? { id_prestataire: idPrestataire, id_utilisateur: ancienUtilisateur } : undefined;
  const avertissements: string[] = [];
  for (const a of affectations) avertissements.push(...(await reconcilierSansBloquer(prisma, a.id_campagne, { ancienLien })));
  return avertissements;
}
