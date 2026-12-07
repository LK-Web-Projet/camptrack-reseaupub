import { prisma } from "@/lib/prisma";
import type { ClientType, Prisma } from "@prisma/client";
import { AppError } from "@/lib/utils/errorHandler";
import { getConfigurationPaiement } from "@/lib/services/paiementConfig";
import { chargerSeries } from "@/lib/business/seriesCampagnes";
import { planDesinstallationSerie, type AffectationSerie } from "@/lib/business/desinstallationSerieRegles";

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
 * Toutes les campagnes de la même série : la campagne mère d'origine et tous ses renouvellements
 * (y compris renouvellements de renouvellements), quelle que soit la campagne de départ.
 */
async function idsCampagnesDeLaSerie(id_campagne: string, tx: Prisma.TransactionClient): Promise<string[]> {
  // Remonter jusqu'à la campagne d'origine
  let racine = id_campagne;
  const vus = new Set<string>([racine]);
  for (;;) {
    const c = await tx.campagne.findUnique({ where: { id_campagne: racine }, select: { id_campagne_parent: true } });
    if (!c?.id_campagne_parent || vus.has(c.id_campagne_parent)) break;
    racine = c.id_campagne_parent;
    vus.add(racine);
  }

  // Redescendre : tous les renouvellements, niveau par niveau
  const ids = [racine];
  let niveau = [racine];
  while (niveau.length > 0) {
    const enfants = await tx.campagne.findMany({
      where: { id_campagne_parent: { in: niveau }, id_campagne: { notIn: ids } },
      select: { id_campagne: true },
    });
    niveau = enfants.map((e) => e.id_campagne);
    ids.push(...niveau);
  }
  return ids;
}

/**
 * Confirme la désinstallation des panneaux pour un prestataire sur une campagne.
 * - Vérifie que la campagne est terminée ou passée.
 * - Met à jour la date de désinstallation.
 * - Crée un paiement pour le déplacement, montant défini par ConfigurationPaiement
 *   (service + type de client) — SAUF si mode = REASSIGNATION.
 * - Ne touche pas aux renouvellements : ce sont des campagnes à part entière.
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

    // Plus de propagation vers les renouvellements (décision du 2026-12-04) : ce sont des campagnes
    // à part entière, la désinstallation de la mère ne change rien à leurs affectations. Avant, le
    // prestataire passait INACTIF sur un renouvellement encore en cours. Chaque renouvellement est
    // clôturé à sa propre date de fin (lib/utils/campaignAutoTermination.ts).

    let paiement = null;

    // Option (c) validée le 2026-12-04 : un seul paiement de désinstallation par prestataire et par
    // série (campagne mère + renouvellements). Mère et renouvellements se désinstallent chacun, mais
    // seule la première désinstallation enregistrée (où qu'elle soit) est payée — pour ne jamais payer
    // deux fois le même démontage.
    let paiementDejaFaitSurLaSerie = false;
    if (mode === "STANDARD" && configPaiement) {
      const serie = await idsCampagnesDeLaSerie(id_campagne, tx);
      const dejaPaye = await tx.paiementPrestataire.findFirst({
        where: {
          id_prestataire,
          id_campagne: { in: serie },
          type: "DESINSTALLATION",
          statut: { not: "ANNULE" },
        },
        select: { id_paiement: true },
      });
      paiementDejaFaitSurLaSerie = !!dejaPaye;
    }

    // 3.3 Création paiement forfaitaire (montant configuré) UNIQUEMENT SI STANDARD
    if (mode === "STANDARD" && configPaiement && !paiementDejaFaitSurLaSerie) {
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

    return { updatedAffectation, paiement, paiementDejaFaitSurLaSerie };
  });

  return result;
}

/**
 * Affectations d'un prestataire dans une série (lecture seule), au format des règles de
 * desinstallationSerieRegles. `idsDemandes` restreint aux campagnes vues à l'écran.
 */
async function affectationsDeLaSerie(
  client: Prisma.TransactionClient | typeof prisma,
  id_campagne: string,
  id_prestataire: string,
  idsDemandes: string[]
): Promise<(AffectationSerie & { id_service: string; type_client: ClientType })[]> {
  const serie = await idsCampagnesDeLaSerie(id_campagne, client as Prisma.TransactionClient);
  const ids = serie.filter((id) => idsDemandes.includes(id));
  const lignes = await client.prestataireCampagne.findMany({
    where: { id_prestataire, id_campagne: { in: ids } },
    select: {
      id_campagne: true,
      status: true,
      date_desinstallation: true,
      campagne: {
        select: {
          nom_campagne: true, status: true, date_debut: true, date_fin: true, id_service: true,
          client: { select: { type_client: true } },
        },
      },
    },
  });
  return lignes.map((l) => ({
    id_campagne: l.id_campagne,
    nom_campagne: l.campagne.nom_campagne,
    status_campagne: l.campagne.status,
    date_debut: l.campagne.date_debut,
    date_fin: l.campagne.date_fin,
    status_affectation: l.status,
    date_desinstallation: l.date_desinstallation,
    id_service: l.campagne.id_service,
    type_client: l.campagne.client.type_client,
  }));
}

/**
 * Plan d'une fin de mission sur toute la série, sans rien modifier : sert au contrôle d'accès de la
 * route (chaque campagne concernée) avant confirmUninstallationSerie.
 */
export async function planUninstallationSerie(id_campagne: string, id_prestataire: string, idsDemandes: string[]) {
  return planDesinstallationSerie(await affectationsDeLaSerie(prisma, id_campagne, id_prestataire, idsDemandes), new Date());
}

/**
 * Fin de mission d'un prestataire sur plusieurs campagnes d'une même série en une seule fois
 * (décision du 2026-12-07).
 * - Seules les campagnes de `idsDemandes` qui sont dans la série, terminées, non annulées et pas encore
 *   désinstallées sont traitées ; les autres sont renvoyées dans `ignorees`.
 * - Tout ou rien : une seule transaction ; si une affectation a été désinstallée entre-temps, rien n'est fait.
 * - Paiement : un seul par prestataire et par série (règle du 2026-12-04), créé sur la DERNIÈRE
 *   campagne traitée (choix (a) du 2026-12-07), sauf en REASSIGNATION ou s'il existe déjà sur la série.
 */
export async function confirmUninstallationSerie(
  id_campagne: string,
  id_prestataire: string,
  idsDemandes: string[],
  mode: "STANDARD" | "REASSIGNATION" = "STANDARD"
) {
  const maintenant = new Date();
  const affectations = await affectationsDeLaSerie(prisma, id_campagne, id_prestataire, idsDemandes);
  const plan = planDesinstallationSerie(affectations, maintenant);
  if (plan.aDesinstaller.length === 0) {
    throw new AppError("Aucune campagne terminée à désinstaller pour ce prestataire dans cette série", 400);
  }

  // Configuration résolue AVANT toute écriture, sur la campagne qui portera le paiement : bloque
  // franchement si elle manque (comme la désinstallation unitaire).
  const campagnePaiement = affectations.find((a) => a.id_campagne === plan.id_campagne_paiement)!;
  const configPaiement = mode === "STANDARD"
    ? await getConfigurationPaiement(campagnePaiement.id_service, campagnePaiement.type_client)
    : null;

  const idsATraiter = plan.aDesinstaller.map((a) => a.id_campagne);

  return prisma.$transaction(async (tx) => {
    const maj = await tx.prestataireCampagne.updateMany({
      where: { id_prestataire, id_campagne: { in: idsATraiter }, date_desinstallation: null },
      data: { date_desinstallation: maintenant, status: "INACTIF" },
    });
    if (maj.count !== idsATraiter.length) {
      // Une désinstallation a été enregistrée entre la lecture et l'écriture : on annule tout.
      throw new AppError("La situation a changé entre-temps (désinstallation déjà enregistrée) : rechargez la page", 409);
    }

    let paiement = null;
    let paiementDejaFaitSurLaSerie = false;
    if (mode === "STANDARD" && configPaiement) {
      const serie = await idsCampagnesDeLaSerie(id_campagne, tx);
      const dejaPaye = await tx.paiementPrestataire.findFirst({
        where: { id_prestataire, id_campagne: { in: serie }, type: "DESINSTALLATION", statut: { not: "ANNULE" } },
        select: { id_paiement: true },
      });
      paiementDejaFaitSurLaSerie = !!dejaPaye;

      if (!paiementDejaFaitSurLaSerie) {
        const montant = configPaiement.montant_desinstallation;
        paiement = await tx.paiementPrestataire.create({
          data: {
            id_campagne: plan.id_campagne_paiement!,
            id_prestataire,
            type: "DESINSTALLATION",
            paiement_base: montant,
            paiement_final: montant,
            statut_paiement: false,
            statut: "EN_ATTENTE",
            sanction_montant: 0,
          },
        });
      }
    }

    await tx.prestataire.update({ where: { id_prestataire }, data: { disponible: true } });

    return {
      campagnesDesinstallees: plan.aDesinstaller.map((a) => ({ id_campagne: a.id_campagne, nom_campagne: a.nom_campagne })),
      ignorees: plan.ignorees.map((i) => ({ id_campagne: i.affectation.id_campagne, nom_campagne: i.affectation.nom_campagne, raison: i.raison })),
      paiement,
      paiementDejaFaitSurLaSerie,
    };
  });
}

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
      // Mères ET renouvellements (décision du 2026-12-04) : chaque campagne a sa propre
      // désinstallation ; le paiement n'est créé qu'une fois par prestataire et par série
      // (voir confirmUninstallation).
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

  // Origine + rang dans la série, pour regrouper une campagne et ses renouvellements à l'écran.
  const series = await chargerSeries(prisma, campagnes.map((c) => c.id_campagne));
  return campagnes.map((c) => ({
    ...c,
    serie: series.get(c.id_campagne) ?? { id_origine: c.id_campagne, nom_origine: c.nom_campagne, rang: 0 },
  }));
}
