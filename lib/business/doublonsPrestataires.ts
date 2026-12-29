// Détection et fusion des fiches prestataires en doublon (même personne enregistrée dans plusieurs
// services avant les services secondaires). La fusion n'est jamais automatique : un admin choisit la
// fiche à garder, voit la simulation, puis valide.
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { AppError } from "@/lib/utils/errorHandler";
import { famillesCompatibles } from "@/lib/business/familleService";
import { lienApresFusion } from "@/lib/business/lienSuperviseur";
import { normaliserTelephone, normaliserNomComplet, CHAMPS_COMPLETABLES } from "@/lib/business/reglesDoublons";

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

export type CritereDoublon = "telephone" | "nom";

export interface GroupeDoublons {
  cle: string;
  /** Ce que les fiches ont en commun : même téléphone, ou même nom complet. */
  critere: CritereDoublon;
  /** Téléphone normalisé (critère « telephone ») ou nom normalisé (critère « nom »), pour l'affichage. */
  valeur: string;
  /** Conservé pour compatibilité : téléphone normalisé, vide pour un groupe par nom. */
  telephone: string;
  famille: string;
  fiches: FicheDoublon[];
}

/** Groupes de fiches qui partagent le même téléphone (normalisé) ou le même nom complet (normalisé,
 *  ordre nom/prénom indifférent) dans la même famille de services. Deux fiches de familles différentes ne
 *  sont jamais proposées : elles ne peuvent pas fusionner. Un groupe par nom n'est pas proposé s'il ne fait
 *  que répéter un groupe par téléphone (mêmes fiches). */
export async function detecterDoublons(): Promise<GroupeDoublons[]> {
  const fiches = await prisma.prestataire.findMany({ select: selectFiche, orderBy: { created_at: "asc" } });
  const parTelephone = new Map<string, GroupeDoublons>();
  const parNom = new Map<string, GroupeDoublons>();
  const ajouter = (groupes: Map<string, GroupeDoublons>, critere: CritereDoublon, valeur: string, fiche: FicheDoublon) => {
    const cle = `${fiche.service.famille}|${critere}|${valeur}`;
    const groupe = groupes.get(cle) ?? {
      cle, critere, valeur, telephone: critere === "telephone" ? valeur : "", famille: fiche.service.famille, fiches: [],
    };
    groupe.fiches.push(fiche);
    groupes.set(cle, groupe);
  };
  for (const fiche of fiches) {
    const telephone = normaliserTelephone(fiche.contact);
    if (telephone) ajouter(parTelephone, "telephone", telephone, fiche);
    const nom = normaliserNomComplet(fiche.nom, fiche.prenom);
    if (nom) ajouter(parNom, "nom", nom, fiche);
  }

  const groupesTelephone = [...parTelephone.values()].filter((g) => g.fiches.length > 1);
  // Un groupe par nom déjà entièrement contenu dans un groupe par téléphone n'apporte rien.
  const dejaCouverts = groupesTelephone.map((g) => new Set(g.fiches.map((f) => f.id_prestataire)));
  const groupesNom = [...parNom.values()].filter(
    (g) => g.fiches.length > 1 && !dejaCouverts.some((ids) => g.fiches.every((f) => ids.has(f.id_prestataire)))
  );

  return [...groupesTelephone, ...groupesNom].sort(
    (a, b) =>
      (a.critere === b.critere ? 0 : a.critere === "telephone" ? -1 : 1) ||
      b.fiches.length - a.fiches.length ||
      a.valeur.localeCompare(b.valeur)
  );
}

export interface DoublonPotentiel {
  id_prestataire: string;
  nom: string;
  prenom: string;
  contact: string;
  id_verification: string | null;
  service: { id_service: string; nom: string };
  /** Pourquoi la fiche ressemble à celle en cours de saisie. */
  motifs: CritereDoublon[];
}

/** Fiches existantes de la même famille de services qui ont le même téléphone ou le même nom complet
 *  que celle en cours de création / modification (`exclure` = la fiche modifiée elle-même). */
export async function chercherDoublonsPotentiels(
  client: Tx | typeof prisma,
  saisie: { contact?: string | null; nom?: string | null; prenom?: string | null; famille: string; exclure?: string }
): Promise<DoublonPotentiel[]> {
  const telephone = normaliserTelephone(saisie.contact);
  const nomComplet = normaliserNomComplet(saisie.nom, saisie.prenom);
  if (!telephone && !nomComplet) return [];

  const candidats = await client.prestataire.findMany({
    where: {
      service: { famille: saisie.famille },
      ...(saisie.exclure ? { id_prestataire: { not: saisie.exclure } } : {}),
    },
    select: {
      id_prestataire: true, nom: true, prenom: true, contact: true, id_verification: true,
      service: { select: { id_service: true, nom: true } },
    },
    orderBy: { created_at: "asc" },
  });

  const doublons: DoublonPotentiel[] = [];
  for (const c of candidats) {
    const motifs: CritereDoublon[] = [];
    if (telephone && normaliserTelephone(c.contact) === telephone) motifs.push("telephone");
    if (nomComplet && normaliserNomComplet(c.nom, c.prenom) === nomComplet) motifs.push("nom");
    if (motifs.length > 0) doublons.push({ ...c, motifs });
  }
  return doublons.slice(0, 10);
}

/** Refuse l'enregistrement d'une fiche qui ressemble à une fiche existante :
 *  - même téléphone dans la même famille → toujours refusé (c'est la même personne : utiliser la fiche
 *    existante et lui ajouter le service en secondaire, ou corriger le numéro) ;
 *  - même nom seulement → refusé sauf si l'utilisateur confirme qu'il s'agit d'une autre personne
 *    (`confirme` = true, homonyme).
 *  L'erreur 409 porte `details.code = "DOUBLON_PRESTATAIRE"` et la liste des fiches, lue par les formulaires. */
export async function verifierAbsenceDoublon(
  client: Tx | typeof prisma,
  saisie: Parameters<typeof chercherDoublonsPotentiels>[1],
  confirme: boolean
): Promise<void> {
  const doublons = await chercherDoublonsPotentiels(client, saisie);
  if (doublons.length === 0) return;

  const memeTelephone = doublons.filter((d) => d.motifs.includes("telephone"));
  if (memeTelephone.length > 0) {
    const d = memeTelephone[0];
    throw new AppError(
      `Ce numéro est déjà utilisé par ${d.nom} ${d.prenom} (${d.service.nom}${d.id_verification ? ` · #${d.id_verification}` : ""}). ` +
        "Utilisez sa fiche existante (vous pouvez lui ajouter ce service en secondaire) ou corrigez le numéro.",
      409,
      { code: "DOUBLON_PRESTATAIRE", bloquant: true, doublons }
    );
  }
  if (!confirme) {
    throw new AppError(
      "Un prestataire porte déjà ce nom dans cette famille de services. Vérifiez qu'il ne s'agit pas de la même personne.",
      409,
      { code: "DOUBLON_PRESTATAIRE", bloquant: false, doublons }
    );
  }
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

  const idUtilisateur = lienApresFusion(garde.id_utilisateur, doublon.id_utilisateur);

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
    idUtilisateur,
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

    // Le lien superviseur est unique : le retirer du doublon avant de le poser sur la fiche gardée
    const lienRepris = plan.idUtilisateur !== null && plan.idUtilisateur !== plan.garde.id_utilisateur;
    if (lienRepris) await tx.prestataire.update({ where: de, data: { utilisateur: { disconnect: true } } });

    await tx.prestataire.update({
      where: vers,
      data: {
        ...(plan.champsCompletes as Prisma.PrestataireUpdateInput),
        ...(lienRepris && { utilisateur: { connect: { id_user: plan.idUtilisateur! } } }),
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
