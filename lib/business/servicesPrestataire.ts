// Services d'un prestataire : un service principal (Prestataire.id_service) + des services secondaires
// (prestataire_services_secondaires), tous de la même famille. Toutes les règles sont ici pour que la
// création, la modification et l'affectation à une campagne appliquent exactement les mêmes.
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { AppError } from "@/lib/utils/errorHandler";
import { erreursCompatibilite, fusionnerChamps, STATUTS_AFFECTATION_EN_COURS } from "@/lib/business/reglesServicesPrestataire";

export * from "@/lib/business/reglesServicesPrestataire";

type Client = typeof prisma | Prisma.TransactionClient;

/** Charge et vérifie le service principal et les services secondaires demandés. Renvoie aussi les
 *  champs personnalisés actifs de l'ensemble, pour valider `donnees`. */
export async function preparerServicesPrestataire(
  client: Client,
  idServicePrincipal: string,
  idsSecondaires: string[]
) {
  const ids = [...new Set([idServicePrincipal, ...idsSecondaires])];
  const services = await client.service.findMany({
    where: { id_service: { in: ids } },
    include: { champs_prestataire: { where: { actif: true }, orderBy: { ordre: "asc" } } },
  });

  const principal = services.find((s) => s.id_service === idServicePrincipal);
  if (!principal) throw new AppError("Service non trouvé", 404);

  const idsSecondairesUniques = [...new Set(idsSecondaires)];
  // Même ordre que les formulaires (useServiceChampsPrestataire), pour regrouper les champs à l'identique.
  const secondaires = services
    .filter((s) => idsSecondairesUniques.includes(s.id_service))
    .sort((a, b) => (a.id_service < b.id_service ? -1 : 1));
  if (secondaires.length !== idsSecondairesUniques.length) {
    throw new AppError("Un ou plusieurs services secondaires sont introuvables", 404);
  }

  const erreurs = erreursCompatibilite(principal, secondaires);
  if (erreurs.length > 0) throw new AppError(`Services secondaires refusés : ${erreurs.join(" ; ")}`, 400);

  const champs = fusionnerChamps([principal.champs_prestataire, ...secondaires.map((s) => s.champs_prestataire)]);
  return { principal, secondaires, champs };
}

/** Refuse un changement qui retirerait un service sur lequel le prestataire a une affectation en cours. */
export async function verifierAffectationsCouvertes(client: Client, idPrestataire: string, idsServicesConserves: string[]) {
  const orphelines = await client.prestataireCampagne.findMany({
    where: {
      id_prestataire: idPrestataire,
      status: { in: [...STATUTS_AFFECTATION_EN_COURS] },
      campagne: { id_service: { notIn: idsServicesConserves } },
    },
    select: { campagne: { select: { nom_campagne: true, service: { select: { nom: true } } } } },
  });
  if (orphelines.length > 0) {
    const detail = orphelines.map((a) => `${a.campagne.nom_campagne} (${a.campagne.service.nom})`).join(", ");
    throw new AppError(
      `Impossible de retirer ce service : le prestataire a une affectation en cours sur ${detail}`,
      409
    );
  }
}

/** Condition Prisma « le prestataire couvre ce service » (en principal ou en secondaire). */
export function conditionPrestataireDuService(idService: string): Prisma.PrestataireWhereInput {
  return {
    OR: [{ id_service: idService }, { services_secondaires: { some: { id_service: idService } } }],
  };
}
