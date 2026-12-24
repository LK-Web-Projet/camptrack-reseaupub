/**
 * Campagnes envoyées par Proforma à la validation d'une proforma (règles :
 * lib/business/campagnesProformaRegles.ts ; plan côté Proforma : docs/plan-campagnes-camptrack.md).
 *
 * - recevoirCampagneProforma : crée la campagne (datée) ou la met « à planifier » (sans date) ; si la
 *   même clé revient, met à jour ce qui peut l'être (jamais deux campagnes pour un même envoi).
 * - annulerCampagneProforma : proforma annulée → retire la campagne à planifier, ou annule la campagne
 *   encore « Planifiée » sans prestataire ; sinon prévient les responsables.
 * - planifierCampagne : « Planifier » dans CampTrack (date, lieu, gestionnaire) → vraie campagne.
 * - joindreCampagneAProforma : relie une campagne existante (créée à la main) à une proforma.
 * - trouverOuCreerClientProforma : Proforma est la source des clients ; CampTrack garde une fiche reliée.
 */

import { Prisma, type NotificationType } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { AppError } from "@/lib/utils/errorHandler";
import { genererNumeroMere, creerAvecNumeroUnique } from "@/lib/business/numeroCampagne";
import { statutSelonDates } from "@/lib/business/statutCampagne";
import { appliquerAnnulationCampagne } from "@/lib/business/annulationCampagne";
import { recalculerPaiementsSuperviseur, actualiserCumulSuperviseur } from "@/lib/business/paiementSuperviseur";
import { destinatairesCampagne, idsResponsablesCampagnes } from "@/lib/business/responsablesCampagnes";
import {
  LIBELLES_CHAMPS,
  LIEU_A_DEFINIR_ID,
  champsChanges,
  champsDepuisEnvoi,
  finSelonDuree,
  libelleDuree,
  modifiableParProforma,
  normaliserTexte,
  periodeEnvoi,
  type ClientProforma,
  type EnvoiCampagne,
  type UniteDuree,
} from "@/lib/business/campagnesProformaRegles";

type Tx = Prisma.TransactionClient;

/** Ce que CampTrack renvoie à Proforma après un envoi. */
export type ResultatEnvoi =
  | { resultat: "CREEE" | "MISE_A_JOUR" | "INCHANGEE" | "NON_APPLIQUEE"; campagne: CampagneResume; message?: string }
  | { resultat: "A_PLANIFIER"; a_planifier: { id: string }; message?: string };

export interface CampagneResume {
  id: string;
  numero: string | null;
  nom: string;
  statut: string;
  date_debut: Date;
  date_fin: Date;
}

const SELECT_RESUME = {
  id_campagne: true,
  numero_campagne: true,
  nom_campagne: true,
  status: true,
  date_debut: true,
  date_fin: true,
} as const;

const resume = (c: { id_campagne: string; numero_campagne: string | null; nom_campagne: string; status: string; date_debut: Date; date_fin: Date }): CampagneResume => ({
  id: c.id_campagne,
  numero: c.numero_campagne,
  nom: c.nom_campagne,
  statut: c.status,
  date_debut: c.date_debut,
  date_fin: c.date_fin,
});

/** Notification à envoyer après la transaction (jamais bloquante pour Proforma). */
interface NotificationAFaire {
  type: NotificationType;
  destinataires: "RESPONSABLES" | { id_superviseur: string | null; id_gestionnaire: string | null };
  entity_type: string;
  entity_id: string;
  title: string;
  message: string;
  action_url: string;
}

async function envoyerNotifications(notifications: NotificationAFaire[]): Promise<void> {
  if (notifications.length === 0) return;
  try {
    let responsables: Promise<string[]> | null = null;
    const chargerResponsables = () => (responsables ??= idsResponsablesCampagnes());
    for (const n of notifications) {
      const ids = n.destinataires === "RESPONSABLES" ? await chargerResponsables() : await destinatairesCampagne(n.destinataires, chargerResponsables);
      if (ids.length === 0) continue;
      await prisma.notification.createMany({
        data: ids.map((user_id) => ({
          type: n.type,
          priority: "HIGH" as const,
          user_id,
          entity_type: n.entity_type,
          entity_id: n.entity_id,
          title: n.title,
          message: n.message,
          action_url: n.action_url,
        })),
      });
    }
  } catch (error) {
    console.error("Notifications des campagnes venues de Proforma :", error);
  }
}

// ─── Clients ──────────────────────────────────────────────────────────────────────────────────────

/**
 * Fiche CampTrack du client Proforma : par son identifiant Proforma, sinon une fiche encore non reliée
 * qui a le même e-mail ou le même nom d'entreprise (alors reliée), sinon une fiche créée. Le nom suit
 * Proforma. Un e-mail déjà pris par une autre fiche n'est pas repris (il est unique dans CampTrack).
 */
export async function trouverOuCreerClientProforma(tx: Tx, client: ClientProforma): Promise<string> {
  const relie = await tx.client.findUnique({ where: { id_client_proforma: client.id }, select: { id_client: true, entreprise: true } });
  if (relie) {
    if (relie.entreprise !== client.nom) {
      await tx.client.update({ where: { id_client: relie.id_client }, data: { entreprise: client.nom } });
    }
    return relie.id_client;
  }

  const email = client.email?.toLowerCase() || null;
  let candidat: { id_client: string } | null = null;
  if (email) {
    candidat = await tx.client.findFirst({
      where: { id_client_proforma: null, mail: { equals: email, mode: "insensitive" } },
      select: { id_client: true },
    });
  }
  if (!candidat) {
    const nom = normaliserTexte(client.nom);
    const nonRelies = await tx.client.findMany({ where: { id_client_proforma: null }, select: { id_client: true, entreprise: true } });
    const memes = nonRelies.filter((c) => normaliserTexte(c.entreprise) === nom);
    // Deux fiches au même nom : on ne devine pas, on en crée une nouvelle (à relier à la main ensuite).
    if (memes.length === 1) candidat = memes[0];
  }
  if (candidat) {
    await tx.client.update({ where: { id_client: candidat.id_client }, data: { id_client_proforma: client.id, entreprise: client.nom } });
    return candidat.id_client;
  }

  const emailLibre = email ? !(await tx.client.findFirst({ where: { mail: { equals: email, mode: "insensitive" } }, select: { id_client: true } })) : false;
  const cree = await tx.client.create({
    data: {
      entreprise: client.nom,
      mail: emailLibre ? email : null,
      contact: client.telephone,
      adresse: client.adresse,
      type_client: "EXTERNE",
      id_client_proforma: client.id,
    },
    select: { id_client: true },
  });
  return cree.id_client;
}

// ─── Réception d'une campagne ─────────────────────────────────────────────────────────────────────

async function creerCampagneDatee(
  tx: Tx,
  donnees: {
    cle: string;
    id_proforma: string;
    id_client: string;
    id_service: string;
    champs: ReturnType<typeof champsDepuisEnvoi>;
    debut: Date;
    fin: Date;
    id_lieu?: string;
    id_gestionnaire?: string | null;
  }
) {
  const numero_campagne = await genererNumeroMere(tx, new Date());
  return tx.campagne.create({
    data: {
      ...donnees.champs,
      id_client: donnees.id_client,
      id_service: donnees.id_service,
      id_lieu: donnees.id_lieu ?? LIEU_A_DEFINIR_ID,
      id_gestionnaire: donnees.id_gestionnaire ?? null,
      id_proforma: donnees.id_proforma,
      cle_integration: donnees.cle,
      numero_campagne,
      date_debut: donnees.debut,
      date_fin: donnees.fin,
      status: statutSelonDates(donnees.debut, donnees.fin, { creation: true }),
    },
    select: SELECT_RESUME,
  });
}

/**
 * Campagne envoyée par Proforma : créée (datée), mise « à planifier » (sans date), ou mise à jour si la
 * même clé a déjà été reçue. Les dates, le lieu et le gestionnaire d'une campagne créée ne sont jamais
 * changés par Proforma : ils se gèrent dans CampTrack.
 */
export async function recevoirCampagneProforma(envoi: EnvoiCampagne): Promise<ResultatEnvoi> {
  const service = await prisma.service.findUnique({ where: { id_service: envoi.id_service }, select: { nom: true } });
  if (!service) throw new AppError("Service inconnu de CampTrack : mettez à jour la liste des services dans Proforma.", 400);

  const champs = champsDepuisEnvoi(envoi);
  const periode = periodeEnvoi(envoi);
  const notifications: NotificationAFaire[] = [];
  const origine = envoi.proforma.numero ? ` (proforma ${envoi.proforma.numero})` : "";

  const resultat = await creerAvecNumeroUnique(() =>
    prisma.$transaction(async (tx): Promise<ResultatEnvoi> => {
      // Nouvel essai après une collision de numéro : on repart sans les notifications du précédent.
      notifications.length = 0;
      // 1. Déjà une vraie campagne pour cette clé : mise à jour si elle est encore « Planifiée ».
      const existante = await tx.campagne.findUnique({
        where: { cle_integration: envoi.cle },
        select: {
          ...SELECT_RESUME,
          quantite_service: true,
          nbr_prestataire: true,
          type_campagne: true,
          duree_prevue: true,
          unite_duree: true,
          id_client: true,
          id_superviseur: true,
          id_gestionnaire: true,
        },
      });
      if (existante) {
        const id_client = await trouverOuCreerClientProforma(tx, envoi.client);
        const changes = champsChanges(existante, champs);
        const clientChange = id_client !== existante.id_client;
        if (changes.length === 0 && !clientChange) return { resultat: "INCHANGEE", campagne: resume(existante) };
        if (!modifiableParProforma(existante.status)) {
          const quoi = [...new Set(changes.map((k) => LIBELLES_CHAMPS[k]))].concat(clientChange ? ["client"] : []).join(", ");
          notifications.push({
            type: "CAMPAGNE_PROFORMA_MODIFIEE",
            destinataires: { id_superviseur: existante.id_superviseur, id_gestionnaire: existante.id_gestionnaire },
            entity_type: "CAMPAGNE",
            entity_id: existante.id_campagne,
            title: `Proforma modifiée : ${existante.nom_campagne}`,
            message: `La proforma de cette campagne a changé (${quoi})${origine}. La campagne n'est plus « Planifiée » : rien n'a été modifié, vérifiez-la.`,
            action_url: `/dashboard/campagnes/${existante.id_campagne}`,
          });
          return { resultat: "NON_APPLIQUEE", campagne: resume(existante), message: "Campagne déjà commencée : les responsables sont prévenus, rien n'a été modifié." };
        }
        const maj = await tx.campagne.update({
          where: { id_campagne: existante.id_campagne },
          data: { ...champs, id_client },
          select: SELECT_RESUME,
        });
        return { resultat: "MISE_A_JOUR", campagne: resume(maj) };
      }

      const id_client = await trouverOuCreerClientProforma(tx, envoi.client);

      // 2. Déjà « à planifier » : datée maintenant → vraie campagne ; sinon mise à jour de la ligne.
      const enAttente = await tx.campagneAPlanifier.findUnique({ where: { cle_integration: envoi.cle }, select: { id_a_planifier: true } });
      if (enAttente && !periode) {
        await tx.campagneAPlanifier.update({
          where: { id_a_planifier: enAttente.id_a_planifier },
          data: { ...champs, id_client, id_service: envoi.id_service, numero_proforma: envoi.proforma.numero },
        });
        return { resultat: "A_PLANIFIER", a_planifier: { id: enAttente.id_a_planifier } };
      }
      if (enAttente) await tx.campagneAPlanifier.delete({ where: { id_a_planifier: enAttente.id_a_planifier } });

      // 3. Nouvelle : datée → campagne ; sinon « à planifier ».
      if (periode) {
        const creee = await creerCampagneDatee(tx, {
          cle: envoi.cle,
          id_proforma: envoi.proforma.id,
          id_client,
          id_service: envoi.id_service,
          champs,
          debut: periode.debut,
          fin: periode.fin,
        });
        notifications.push({
          type: "CAMPAGNE_A_PLANIFIER",
          destinataires: "RESPONSABLES",
          entity_type: "CAMPAGNE",
          entity_id: creee.id_campagne,
          title: `Nouvelle campagne venue de Proforma : ${creee.nom_campagne}`,
          message: `Campagne ${creee.numero_campagne ?? ""} créée${origine}. Lieu et gestionnaire à définir.`,
          action_url: `/dashboard/campagnes/${creee.id_campagne}`,
        });
        return { resultat: "CREEE", campagne: resume(creee) };
      }

      const ligne = await tx.campagneAPlanifier.create({
        data: {
          ...champs,
          cle_integration: envoi.cle,
          id_proforma: envoi.proforma.id,
          numero_proforma: envoi.proforma.numero,
          id_client,
          id_service: envoi.id_service,
        },
        select: { id_a_planifier: true },
      });
      notifications.push({
        type: "CAMPAGNE_A_PLANIFIER",
        destinataires: "RESPONSABLES",
        entity_type: "CAMPAGNE_A_PLANIFIER",
        entity_id: ligne.id_a_planifier,
        title: `Campagne à planifier : ${envoi.nom_campagne}`,
        message: `Venue de Proforma${origine}${champs.duree_prevue ? `, ${libelleDuree(champs.duree_prevue, champs.unite_duree)}` : ""}. Donnez sa date de début, son lieu et son gestionnaire.`,
        action_url: `/dashboard/campagnes?a_planifier=${ligne.id_a_planifier}`,
      });
      return { resultat: "A_PLANIFIER", a_planifier: { id: ligne.id_a_planifier } };
    })
  );

  await envoyerNotifications(notifications);
  return resultat;
}

// ─── Annulation par Proforma ──────────────────────────────────────────────────────────────────────

export type ResultatAnnulation =
  | { resultat: "RETIREE" | "ANNULEE" | "DEJA_ANNULEE" | "INTROUVABLE" }
  | { resultat: "NON_APPLIQUEE"; message: string };

/**
 * Proforma annulée (ou service retiré) : la campagne à planifier est retirée ; une campagne encore
 * « Planifiée » sans prestataire affecté est annulée ; sinon rien ne change et les responsables sont
 * prévenus (une campagne commencée ne s'annule qu'à la main, dans CampTrack).
 */
export async function annulerCampagneProforma(cle: string, motif?: string | null): Promise<ResultatAnnulation> {
  const enAttente = await prisma.campagneAPlanifier.findUnique({ where: { cle_integration: cle }, select: { id_a_planifier: true } });
  if (enAttente) {
    await prisma.campagneAPlanifier.delete({ where: { id_a_planifier: enAttente.id_a_planifier } });
    return { resultat: "RETIREE" };
  }

  const campagne = await prisma.campagne.findUnique({
    where: { cle_integration: cle },
    select: { id_campagne: true, nom_campagne: true, status: true, id_superviseur: true, id_gestionnaire: true, _count: { select: { affectations: true } } },
  });
  if (!campagne) return { resultat: "INTROUVABLE" };
  if (campagne.status === "ANNULEE") return { resultat: "DEJA_ANNULEE" };

  const raison = motif ? ` Motif : ${motif}.` : "";
  if (!modifiableParProforma(campagne.status) || campagne._count.affectations > 0) {
    await envoyerNotifications([
      {
        type: "CAMPAGNE_PROFORMA_MODIFIEE",
        destinataires: { id_superviseur: campagne.id_superviseur, id_gestionnaire: campagne.id_gestionnaire },
        entity_type: "CAMPAGNE",
        entity_id: campagne.id_campagne,
        title: `Proforma annulée : ${campagne.nom_campagne}`,
        message: `La proforma de cette campagne a été annulée dans Proforma.${raison} La campagne a déjà commencé ou a des prestataires : elle n'a pas été annulée, décidez-en dans CampTrack.`,
        action_url: `/dashboard/campagnes/${campagne.id_campagne}`,
      },
    ]);
    return { resultat: "NON_APPLIQUEE", message: "Campagne commencée ou avec des prestataires : les responsables sont prévenus." };
  }

  await prisma.$transaction(async (tx) => {
    await appliquerAnnulationCampagne(tx, campagne.id_campagne, campagne.nom_campagne);
    await tx.campagne.update({ where: { id_campagne: campagne.id_campagne }, data: { status: "ANNULEE" } });
  });
  if (campagne.id_superviseur) {
    await recalculerPaiementsSuperviseur(prisma, campagne.id_campagne);
    await actualiserCumulSuperviseur(prisma, { idCampagne: campagne.id_campagne });
  }
  return { resultat: "ANNULEE" };
}

// ─── « Planifier » dans CampTrack ─────────────────────────────────────────────────────────────────

export interface SaisiePlanification {
  date_debut: Date;
  /** Obligatoire pour une durée en jours (ou sans durée) ; sinon déduite de la durée si absente. */
  date_fin?: Date | null;
  id_lieu?: string | null;
  id_gestionnaire?: string | null;
}

/** Fin retenue pour une planification : celle saisie, sinon celle déduite de la durée. */
export function finPlanification(saisie: SaisiePlanification, duree: number | null, unite: UniteDuree | null): Date | null {
  return saisie.date_fin ?? finSelonDuree(saisie.date_debut, duree, unite);
}

/** Crée la vraie campagne à partir d'une campagne à planifier, et retire celle-ci. */
export async function planifierCampagne(idAPlanifier: string, saisie: SaisiePlanification): Promise<CampagneResume> {
  const ligne = await prisma.campagneAPlanifier.findUnique({ where: { id_a_planifier: idAPlanifier } });
  if (!ligne) throw new AppError("Cette campagne à planifier n'existe plus (déjà planifiée ou retirée par Proforma).", 404);

  const fin = finPlanification(saisie, ligne.duree_prevue, ligne.unite_duree);
  if (!fin) throw new AppError("Indiquez la date de fin : la durée est un nombre de jours de déploiement.", 400);
  if (fin.getTime() <= saisie.date_debut.getTime()) throw new AppError("La fin de la campagne doit être après son début.", 400);

  const id_lieu = saisie.id_lieu || LIEU_A_DEFINIR_ID;
  if (!(await prisma.lieu.findUnique({ where: { id_lieu }, select: { id_lieu: true } }))) throw new AppError("Lieu introuvable.", 404);
  if (saisie.id_gestionnaire) {
    const g = await prisma.user.findUnique({ where: { id_user: saisie.id_gestionnaire }, select: { is_active: true } });
    if (!g?.is_active) throw new AppError("Gestionnaire introuvable ou désactivé.", 404);
  }

  const creee = await creerAvecNumeroUnique(() =>
    prisma.$transaction(async (tx) => {
      // Relu dans la transaction : deux clics « Planifier » ne créent pas deux campagnes.
      const encore = await tx.campagneAPlanifier.findUnique({ where: { id_a_planifier: idAPlanifier }, select: { id_a_planifier: true } });
      if (!encore) throw new AppError("Cette campagne vient d'être planifiée.", 409);
      await tx.campagneAPlanifier.delete({ where: { id_a_planifier: idAPlanifier } });
      return creerCampagneDatee(tx, {
        cle: ligne.cle_integration,
        id_proforma: ligne.id_proforma,
        id_client: ligne.id_client,
        id_service: ligne.id_service,
        champs: {
          nom_campagne: ligne.nom_campagne,
          quantite_service: ligne.quantite_service,
          nbr_prestataire: ligne.nbr_prestataire,
          type_campagne: ligne.type_campagne,
          duree_prevue: ligne.duree_prevue,
          unite_duree: ligne.unite_duree,
        },
        debut: saisie.date_debut,
        fin,
        id_lieu,
        id_gestionnaire: saisie.id_gestionnaire || null,
      });
    })
  );
  return resume(creee);
}

// ─── Joindre une campagne existante à une proforma ────────────────────────────────────────────────

/**
 * Relie une campagne existante (souvent créée à la main) à une proforma, depuis Proforma. La fiche
 * client de la campagne est aussi reliée au client Proforma si elle ne l'est pas encore.
 */
export async function joindreCampagneAProforma(
  idCampagne: string,
  donnees: { id_proforma: string; client?: ClientProforma | null }
): Promise<CampagneResume & { id_proforma_precedente: string | null }> {
  return prisma.$transaction(async (tx) => {
    const campagne = await tx.campagne.findUnique({
      where: { id_campagne: idCampagne },
      select: { id_proforma: true, status: true, client: { select: { id_client: true, id_client_proforma: true } } },
    });
    if (!campagne) throw new AppError("Campagne introuvable.", 404);
    if (campagne.status === "ANNULEE") throw new AppError("Cette campagne est annulée : elle ne peut pas être jointe.", 400);

    if (donnees.client && !campagne.client.id_client_proforma) {
      const dejaPris = await tx.client.findUnique({ where: { id_client_proforma: donnees.client.id }, select: { id_client: true } });
      if (!dejaPris) {
        await tx.client.update({ where: { id_client: campagne.client.id_client }, data: { id_client_proforma: donnees.client.id } });
      }
    }
    const maj = await tx.campagne.update({ where: { id_campagne: idCampagne }, data: { id_proforma: donnees.id_proforma }, select: SELECT_RESUME });
    return { ...resume(maj), id_proforma_precedente: campagne.id_proforma };
  });
}
