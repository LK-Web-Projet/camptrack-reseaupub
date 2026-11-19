import { prisma } from "@/lib/prisma";
import type { Prisma } from "@prisma/client";
import { AppError } from "@/lib/utils/errorHandler";
import { getConfigurationPaiement } from "@/lib/services/paiementConfig";

/**
 * Libère les prestataires d'une campagne dont la vérification matérielle a déjà été faite
 * (disponible = true + affectation → INACTIF). Les prestataires affectés sans vérification
 * matérielle enregistrée pour cette campagne restent ACTIF — ils ne sont libérés que plus tard,
 * au moment où leur vérification est créée (voir POST /api/materiels-cases).
 * Accepte un client Prisma ou une transaction pour garantir l'atomicité.
 */
export async function libererPrestataires(campagneId: string, client?: any): Promise<number> {
  const db = client ?? prisma;

  const affectations = await db.prestataireCampagne.findMany({
    where: { id_campagne: campagneId },
    select: { id_prestataire: true },
  });

  if (affectations.length === 0) return 0;

  const ids = affectations.map((a: { id_prestataire: string }) => a.id_prestataire);

  const verifies = await db.materielsCase.findMany({
    where: { id_campagne: campagneId, id_prestataire: { in: ids } },
    select: { id_prestataire: true },
    distinct: ["id_prestataire"],
  });
  const idsVerifies = verifies
    .map((v: { id_prestataire: string | null }) => v.id_prestataire)
    .filter((id: string | null): id is string => !!id);

  if (idsVerifies.length === 0) return 0;

  // Marquer les affectations vérifiées et encore actives comme INACTIF
  await db.prestataireCampagne.updateMany({
    where: {
      id_campagne: campagneId,
      id_prestataire: { in: idsVerifies },
      status: { in: ["ACTIF", "INACTIF"] },
    },
    data: { status: "INACTIF" },
  });

  const result = await db.prestataire.updateMany({
    where: { id_prestataire: { in: idsVerifies } },
    data: { disponible: true },
  });

  return result.count;
}

/**
 * Récupère récursivement les id de toutes les campagnes filles (renouvellements, et
 * renouvellements de renouvellements, etc.) d'une campagne mère.
 */
async function getDescendantCampagneIds(id_campagne: string, tx: any): Promise<string[]> {
  const ids: string[] = [];
  let currentLevel = [id_campagne];

  while (currentLevel.length > 0) {
    const enfants = await tx.campagne.findMany({
      where: { id_campagne_parent: { in: currentLevel } },
      select: { id_campagne: true }
    });
    const childIds = enfants.map((c: { id_campagne: string }) => c.id_campagne);
    ids.push(...childIds);
    currentLevel = childIds;
  }

  return ids;
}

/**
 * Confirme la désinstallation des panneaux pour un prestataire sur une campagne.
 * - Vérifie que la campagne est terminée ou passée.
 * - Met à jour la date de désinstallation.
 * - Crée un paiement pour le déplacement, montant défini par ConfigurationPaiement
 *   (service + type de client) — SAUF si mode = REASSIGNATION.
 * - Propage le statut INACTIF à l'affectation du même prestataire sur toutes les
 *   campagnes filles (renouvellements) de cette campagne, puisque la désinstallation
 *   ne se fait que depuis la campagne mère.
 */
export async function confirmUninstallation(
  id_campagne: string,
  id_prestataire: string,
  mode: "STANDARD" | "REASSIGNATION" = "STANDARD"
) {
  // 1. Récupérer les infos de la campagne et de l'affectation
  const affectation = await prisma.prestataireCampagne.findUnique({
    where: {
      id_campagne_id_prestataire: {
        id_campagne,
        id_prestataire
      }
    },
    include: {
      campagne: {
        include: {
          client: { select: { type_client: true } }
        }
      }
    }
  });

  if (!affectation) {
    throw new AppError("Affectation non trouvée", 404);
  }

  // Résoudre la configuration de paiement AVANT toute mutation, pour bloquer
  // franchement si elle n'existe pas (mode STANDARD uniquement, puisque
  // REASSIGNATION ne génère pas de paiement).
  const configPaiement = mode === "STANDARD"
    ? await getConfigurationPaiement(affectation.campagne.id_service, affectation.campagne.client.type_client)
    : null;

  // 2. Vérifier si la campagne est prête pour désinstallation
  const now = new Date();
  // On peut forcer la fin si c'est une réassignation manuelle, ou garder la contrainte
  // Ici on garde la contrainte que la campagne doit être terminée ou passée
  const isFinished = affectation.campagne.status === "TERMINEE" || new Date(affectation.campagne.date_fin) < now;

  // Optionnel : permettre la désinstallation anticipée si c'est une réassignation ?
  // Pour l'instant on garde la sécurité
  if (!isFinished && mode === "STANDARD") {
    // On pourrait être plus souple pour la réassignation, mais le cahier des charges ne le précise pas.
    // On laisse la vérification pour le moment.
    throw new AppError("La campagne n'est pas encore terminée", 400);
  }

  if (affectation.date_desinstallation) {
    throw new AppError("Désinstallation déjà confirmée pour ce prestataire", 400);
  }

  // 3. Transaction : Update date + Création paiement (Conditionnel) + Disponibilité
  const result = await prisma.$transaction(async (tx) => {
    // 3.1 Update date désinstallation
    const updatedAffectation = await tx.prestataireCampagne.update({
      where: {
        id_campagne_id_prestataire: {
          id_campagne,
          id_prestataire
        }
      },
      data: {
        date_desinstallation: now,
        status: "INACTIF" // On marque comme inactif (désinstallé mais suivi conservé)
      }
    });

    // Note: disponible = true est maintenant géré à la clôture de la campagne.
    // confirmUninstallation gère uniquement la date de désinstallation et le paiement.

    // 3.2 Propager le statut INACTIF à l'affectation du même prestataire sur toutes les
    // campagnes filles (renouvellements) de cette campagne mère.
    // Pas de filtre sur le status actuel : une affectation fille peut déjà être passée à
    // TERMINE automatiquement (finalizeAssignmentsDueToday, quand sa date_fin est atteinte)
    // avant même que la désinstallation manuelle de la mère ait lieu — il faut quand même
    // lui appliquer la date et le statut de désinstallation.
    const descendantIds = await getDescendantCampagneIds(id_campagne, tx);
    if (descendantIds.length > 0) {
      await tx.prestataireCampagne.updateMany({
        where: {
          id_campagne: { in: descendantIds },
          id_prestataire
        },
        data: {
          date_desinstallation: now,
          status: "INACTIF"
        }
      });
    }

    let paiement = null;

    // 3.3 Création paiement forfaitaire (montant configuré) UNIQUEMENT SI STANDARD
    if (mode === "STANDARD" && configPaiement) {
      const montant = configPaiement.montant_desinstallation;
      paiement = await tx.paiementPrestataire.create({
        data: {
          id_campagne,
          id_prestataire,
          type: "DESINSTALLATION",
          paiement_base: montant,
          paiement_final: montant,
          statut_paiement: false,
          statut: "EN_ATTENTE",
          sanction_montant: 0
        }
      });
    }


    // 3.4 Rendre le prestataire disponible immédiatement
    await tx.prestataire.update({
      where: { id_prestataire: id_prestataire },
      data: { disponible: true }
    });

    return { updatedAffectation, paiement };
  });

  return result;
}

/**
 * Récupère les campagnes terminées nécessitant une désinstallation.
 */
/**
 * Récupère les campagnes terminées nécessitant une désinstallation.
 */
/** `filtre` : restriction supplémentaire (ex. périmètre d'un superviseur, voir lib/rbac/perimetreCampagnes). */
export async function getCampaignsForUninstallation(filtre: Prisma.CampagneWhereInput = {}) {
  const now = new Date();

  // On cherche les campagnes terminées ou dont la date de fin est passée
  // Et qui ont des prestataires sans date_desinstallation
  const campagnes = await prisma.campagne.findMany({
    where: {
      OR: [
        { status: "TERMINEE" },
        { date_fin: { lt: now } }
      ],
      // La désinstallation ne se fait que sur les campagnes mères : une campagne de
      // renouvellement (avec parent) n'est jamais désinstallée pour elle-même, son
      // statut est propagé automatiquement lors de la désinstallation de la mère.
      id_campagne_parent: null,
      // On ne filtre pas strictement ici sur les affectations pour pouvoir débuguer ce qui remonte
      // Mais idéalement on veut celles qui ont au moins une affectation
      affectations: {
        some: {}
      },
      AND: [filtre],
    },
    include: {
      client: {
        select: { nom: true, entreprise: true }
      },
      affectations: {
        include: {
          prestataire: true,
          paiement: true // On récupère tous les paiements pour filtrer en JS si besoin
        }
      }
    },
    orderBy: {
      date_fin: 'desc'
    }
  });

  return campagnes;
}
