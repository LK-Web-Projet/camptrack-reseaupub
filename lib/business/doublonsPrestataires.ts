// Détection et fusion des fiches prestataires en doublon (même personne enregistrée dans plusieurs
// services avant les services secondaires). La fusion n'est jamais automatique : un admin choisit la
// fiche à garder, voit la simulation, puis valide.
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { AppError } from "@/lib/utils/errorHandler";
import { famillesCompatibles } from "@/lib/business/familleService";
import { normaliserTelephone, CHAMPS_COMPLETABLES } from "@/lib/business/reglesDoublons";

export { normaliserTelephone } from "@/lib/business/reglesDoublons";

type Tx = Prisma.TransactionClient;

const selectFiche = {
  id_prestataire: true,
  nom: true,
  prenom: true,
  contact: true,
  id_verification: true,
  disponible: true,
  created_at: true,
  service: { select: { id_service: true, code: true, nom: true, famille: true } },
  services_secondaires: { select: { service: { select: { id_service: true, code: true, nom: true } } } },
  _count: { select: { affectations: true, appels: true, incidents: true, dommages: true } },
} satisfies Prisma.PrestataireSelect;

export type FicheDoublon = Prisma.PrestataireGetPayload<{ select: typeof selectFiche }>;

export interface GroupeDoublons {
  cle: string;
  telephone: string;
  famille: string;
  fiches: FicheDoublon[];
}

/** Groupes de fiches qui partagent le même téléphone (normalisé) dans la même famille de services.
 *  Deux fiches de familles différentes ne sont jamais proposées : elles ne peuvent pas fusionner. */
export async function detecterDoublons(): Promise<GroupeDoublons[]> {
  const fiches = await prisma.prestataire.findMany({ select: selectFiche, orderBy: { created_at: "asc" } });
  const groupes = new Map<string, GroupeDoublons>();
  for (const fiche of fiches) {
    const telephone = normaliserTelephone(fiche.contact);
    if (!telephone) continue;
    const cle = `${fiche.service.famille}|${telephone}`;
    const groupe = groupes.get(cle) ?? { cle, telephone, famille: fiche.service.famille, fiches: [] };
    groupe.fiches.push(fiche);
    groupes.set(cle, groupe);
  }
  return [...groupes.values()]
    .filter((g) => g.fiches.length > 1)
    .sort((a, b) => b.fiches.length - a.fiches.length || a.telephone.localeCompare(b.telephone));
}

/** Ce que la fusion va faire, calculé sans rien écrire (sert à la simulation ET à la fusion). */
export async function planifierFusion(client: Tx | typeof prisma, idGarde: string, idDoublon: string) {
  if (idGarde === idDoublon) throw new AppError("Choisissez deux fiches différentes", 400);

  const charger = (id: string) =>
    client.prestataire.findUnique({
      where: { id_prestataire: id },
      include: {
        service: true,
        services_secondaires: { include: { service: true } },
        affectations: { select: { id_campagne: true, campagne: { select: { nom_campagne: true } } } },
        _count: { select: { appels: true, incidents: true, dommages: true, photos: true, fichiers: true } },
      },
    });
  const [garde, doublon] = await Promise.all([charger(idGarde), charger(idDoublon)]);
  if (!garde || !doublon) throw new AppError("Fiche prestataire introuvable", 404);

  if (!famillesCompatibles(garde.service.famille, doublon.service.famille)) {
    throw new AppError(
      `Fusion impossible : « ${garde.service.nom} » (famille ${garde.service.famille}) et « ${doublon.service.nom} » (famille ${doublon.service.famille}) ne sont pas de la même famille`,
      400
    );
  }

  // Deux affectations sur la même campagne ne peuvent pas devenir une seule (clé campagne+prestataire).
  const campagnesGarde = new Set(garde.affectations.map((a) => a.id_campagne));
  const communes = doublon.affectations.filter((a) => campagnesGarde.has(a.id_campagne));
  if (communes.length > 0) {
    throw new AppError(
      `Fusion impossible : les deux fiches sont affectées à la même campagne (${communes.map((a) => a.campagne.nom_campagne).join(", ")})`,
      409
    );
  }

  // Services : ceux du doublon (principal + secondaires) deviennent secondaires de la fiche gardée.
  const dejaCouverts = new Set([garde.id_service, ...garde.services_secondaires.map((s) => s.id_service)]);
  const servicesAjoutes = [doublon.service, ...doublon.services_secondaires.map((s) => s.service)]
    .filter((s, i, liste) => !dejaCouverts.has(s.id_service) && liste.findIndex((x) => x.id_service === s.id_service) === i);

  // Champs vides de la fiche gardée complétés par ceux du doublon (rien n'est écrasé).
  const champsCompletes: Partial<Record<(typeof CHAMPS_COMPLETABLES)[number], unknown>> = {};
  for (const champ of CHAMPS_COMPLETABLES) {
    const valeurGarde = garde[champ];
    const valeurDoublon = doublon[champ];
    if ((valeurGarde === null || valeurGarde === "") && valeurDoublon !== null && valeurDoublon !== "") {
      champsCompletes[champ] = valeurDoublon;
    }
  }
  const donneesGarde = (garde.donnees as Record<string, unknown> | null) ?? {};
  const donneesDoublon = (doublon.donnees as Record<string, unknown> | null) ?? {};
  const donneesAjoutees = Object.keys(donneesDoublon).filter((k) => donneesGarde[k] === undefined || donneesGarde[k] === null || donneesGarde[k] === "");

  return {
    garde,
    doublon,
    servicesAjoutes,
    champsCompletes,
    donnees: { ...donneesDoublon, ...Object.fromEntries(Object.entries(donneesGarde).filter(([, v]) => v !== null && v !== "")) },
    donneesAjoutees,
    // Indisponible si l'une des deux fiches l'était (ex. le doublon est en campagne).
    disponible: garde.disponible && doublon.disponible,
    deplacements: {
      affectations: doublon.affectations.length,
      appels: doublon._count.appels,
      incidents: doublon._count.incidents,
      dommages: doublon._count.dommages,
      photos: doublon._count.photos,
      fichiers: doublon._count.fichiers,
    },
  };
}

export type PlanFusion = Awaited<ReturnType<typeof planifierFusion>>;

/** Résumé lisible du plan (simulation affichée à l'admin et détail de l'AuditLog). */
export function resumerPlan(plan: PlanFusion) {
  return {
    garde: { id: plan.garde.id_prestataire, nom: `${plan.garde.nom} ${plan.garde.prenom}`, service: plan.garde.service.nom, id_verification: plan.garde.id_verification },
    supprime: { id: plan.doublon.id_prestataire, nom: `${plan.doublon.nom} ${plan.doublon.prenom}`, service: plan.doublon.service.nom, id_verification: plan.doublon.id_verification, contact: plan.doublon.contact },
    services_ajoutes: plan.servicesAjoutes.map((s) => s.nom),
    champs_completes: Object.keys(plan.champsCompletes),
    donnees_ajoutees: plan.donneesAjoutees,
    disponible_apres: plan.disponible,
    deplacements: plan.deplacements,
  };
}

/** Fusionne la fiche `idDoublon` dans `idGarde`, en une seule transaction, puis supprime le doublon. */
export async function fusionnerPrestataires(idGarde: string, idDoublon: string, idUtilisateur: string) {
  return prisma.$transaction((tx) => fusionnerDansTransaction(tx, idGarde, idDoublon, idUtilisateur), { timeout: 30000 });
}

export async function fusionnerDansTransaction(tx: Tx, idGarde: string, idDoublon: string, idUtilisateur: string) {
    const plan = await planifierFusion(tx, idGarde, idDoublon);
    const de = { id_prestataire: idDoublon };
    const vers = { id_prestataire: idGarde };

    // Affectations : la clé (campagne, prestataire) change ; paiements, transactions, lignes de lot et
    // équipements suivent par ON UPDATE CASCADE (clé étrangère composite).
    await tx.prestataireCampagne.updateMany({ where: de, data: vers });
    await tx.appel.updateMany({ where: de, data: vers });
    await tx.incident.updateMany({ where: de, data: vers });
    await tx.materielsCase.updateMany({ where: de, data: vers });
    await tx.prestatairePhoto.updateMany({ where: de, data: vers });
    await tx.prestataireFichier.updateMany({ where: de, data: vers });

    if (plan.servicesAjoutes.length > 0) {
      await tx.prestataireServiceSecondaire.createMany({
        data: plan.servicesAjoutes.map((s) => ({ id_prestataire: idGarde, id_service: s.id_service })),
        skipDuplicates: true,
      });
    }

    await tx.prestataire.update({
      where: vers,
      data: {
        ...(plan.champsCompletes as Prisma.PrestataireUpdateInput),
        disponible: plan.disponible,
        donnees: plan.donnees as Prisma.InputJsonValue,
      },
    });

    // Ses services secondaires partent avec lui (cascade) ; tout le reste a été déplacé.
    await tx.prestataire.delete({ where: de });

    const resume = resumerPlan(plan);
    await tx.auditLog.create({
      data: {
        user_id: idUtilisateur,
        action: "FUSION_PRESTATAIRES",
        ressource: `prestataire:${idGarde}`,
        // Copie complète de la fiche supprimée, pour pouvoir la retrouver si besoin.
        details: { ...resume, fiche_supprimee: JSON.parse(JSON.stringify(plan.doublon)) } as Prisma.InputJsonValue,
      },
    });

    return resume;
}
