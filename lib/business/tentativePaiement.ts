/**
 * Protection anti-double-paiement d'un paiement individuel.
 *
 * Une tentative est enregistrée en base AVANT l'appel à Proforma. Tant que la réponse n'est pas sûre,
 * elle reste EN_ATTENTE : elle bloque tout autre paiement de ce prestataire pour ce paiement, et une
 * reprise rejoue EXACTEMENT les mêmes données (donnees_proforma), jamais recalculées.
 *
 * Trois étapes séparées (jamais imbriquées dans une seule transaction avec l'appel réseau à Proforma,
 * qui peut durer jusqu'à 45 s) :
 *   1. creerTentative   — verrouille le paiement, revalide, crée la tentative EN_ATTENTE. Commit avant
 *                         tout appel réseau.
 *   2. executerTentative — envoie donnees_proforma à Proforma (premier essai ou reprise), interprète
 *                          la réponse.
 *   3. finaliser         — si Proforma confirme l'enregistrement : verrouille le paiement, crée la
 *                          Transaction locale, passe la tentative à ENREGISTREE.
 */
import { randomUUID } from "crypto";
import { prisma } from "@/lib/prisma";
import { AppError } from "@/lib/utils/errorHandler";
import type { TentativePaiement } from "@prisma/client";
import { calculerStatut, verifierMontantTransaction } from "./paiement";
import { lotOuvertDuPaiement } from "./lotPaiementService";
import { versModePaiementProforma } from "./budgetPaiement";
import { CATEGORIE_PAIEMENTS_CAMPTRACK, createCashJournalDepense, type DepenseEnregistree } from "@/lib/integrations/proformaClient";

export type DonneesProforma = Parameters<typeof createCashJournalDepense>[0];

export interface DemandePaiement {
  idPaiement: string;
  cleFormulaire: string;
  montant: number;
  cashRegisterId: number;
  moyenPaiement?: string;
  reference?: string;
  note?: string;
  ligneBudgetId?: string;
  comptableEmail?: string;
  userId: string;
}

const MESSAGE_RESULTAT_INCONNU =
  "Pas de réponse sûre de Proforma. Ne refaites pas ce paiement : utilisez Reprendre ce paiement.";

export type ActionTentative =
  | { action: "executer" }
  | { action: "deja_enregistree"; id_transaction: string | null }
  | { action: "refusee_ou_annulee"; statut: "REFUSEE" | "ANNULEE"; motif: string | null };

/** Que faire face à une tentative existante, sans rappeler Proforma pour REFUSEE/ANNULEE/ENREGISTREE. */
export function interpreterTentative(tentative: TentativePaiement): ActionTentative {
  if (tentative.statut === "ENREGISTREE") return { action: "deja_enregistree", id_transaction: tentative.id_transaction };
  if (tentative.statut === "REFUSEE" || tentative.statut === "ANNULEE") {
    return { action: "refusee_ou_annulee", statut: tentative.statut, motif: tentative.motif };
  }
  return { action: "executer" };
}

/**
 * a) Verrouille le paiement, revalide les contrôles actuels sous ce verrou, puis crée la tentative
 * EN_ATTENTE. La transaction est validée AVANT tout appel à Proforma (voir executerTentative).
 */
export async function creerTentative(demande: DemandePaiement): Promise<TentativePaiement> {
  const { idPaiement, cleFormulaire, montant, cashRegisterId, moyenPaiement, reference, note, ligneBudgetId, comptableEmail, userId } = demande;

  return prisma.$transaction(async (tx) => {
    // Verrou relâché au commit/rollback de cette transaction — aucun appel réseau pendant qu'il est tenu.
    await tx.$queryRaw`SELECT id_paiement FROM paiements_prestataire WHERE id_paiement = ${idPaiement} FOR UPDATE`;

    const paiement = await tx.paiementPrestataire.findUnique({
      where: { id_paiement: idPaiement },
      include: {
        transactions: { select: { montant: true } },
        affectation: {
          include: {
            campagne: { select: { nom_campagne: true, id_proforma: true } },
            prestataire: { select: { nom: true, prenom: true } },
          },
        },
      },
    });
    if (!paiement) throw new AppError("Paiement non trouvé", 404);

    const lotOuvert = await lotOuvertDuPaiement(idPaiement);
    if (lotOuvert) {
      throw new AppError(`Ce paiement fait partie du paiement groupé ${lotOuvert} en attente : validez ou annulez ce lot.`, 409);
    }

    const dejaPaye = paiement.transactions.reduce((acc, t) => acc + t.montant, 0);
    const refus = verifierMontantTransaction(montant, dejaPaye, paiement.paiement_final);
    if (refus) throw new AppError(refus, 400);

    if (ligneBudgetId && !comptableEmail) {
      throw new AppError("Votre compte n'a pas d'email : Proforma en a besoin pour enregistrer le paiement", 400);
    }

    // Garde défensive sous le verrou — la route appelante a déjà vérifié avant d'arriver ici ; l'index
    // unique partiel (statut = EN_ATTENTE) reste le dernier rempart en cas de P2002.
    const tentativeOuverte = await tx.tentativePaiement.findFirst({ where: { id_paiement: idPaiement, statut: "EN_ATTENTE" } });
    if (tentativeOuverte) {
      const montantEnAttente = (tentativeOuverte.donnees_proforma as DonneesProforma).montant;
      throw new AppError(`Un paiement de ${montantEnAttente} est à vérifier : reprenez-le d'abord.`, 409);
    }

    const id_tentative = randomUUID();
    const { nom, prenom } = paiement.affectation.prestataire;
    const libelle = `Paiement prestataire ${nom} ${prenom} — campagne ${paiement.affectation.campagne.nom_campagne}`;
    // Pas de date_operation : Proforma met la date réelle de l'enregistrement.
    const donneesProforma: DonneesProforma = {
      cashRegisterId,
      montant,
      libelle,
      referencePaiement: `CT-${id_tentative}`,
      proformaId: paiement.affectation.campagne.id_proforma ?? undefined,
      ligneBudgetId,
      comptableEmail,
      modePaiement: versModePaiementProforma(moyenPaiement),
      // « Prestation / sous-traitance » dans la caisse Proforma (hors comparaison anti-doublon côté Proforma :
      // une tentative créée avant ce champ et reprise sans lui reste valable).
      categorie: CATEGORIE_PAIEMENTS_CAMPTRACK,
    };

    return tx.tentativePaiement.create({
      data: {
        id_tentative,
        cle_formulaire: cleFormulaire,
        id_paiement: idPaiement,
        donnees_proforma: donneesProforma,
        moyen_paiement: moyenPaiement,
        reference,
        note,
        created_by: userId,
      },
    });
  }, { timeout: 15_000, maxWait: 10_000 });
}

/**
 * b) Envoie donnees_proforma tel quel (premier essai ou reprise, jamais recalculé) et interprète la
 * réponse. Ne doit être appelée que sur une tentative EN_ATTENTE (vérifié par l'appelant).
 */
export async function executerTentative(tentative: TentativePaiement, userId: string) {
  const donnees = tentative.donnees_proforma as DonneesProforma;
  const resultat = await createCashJournalDepense(donnees);

  if (resultat.statut === "enregistre") {
    return finaliser(tentative.id_tentative, tentative.id_paiement, resultat);
  }

  // Les changements vers REFUSEE/ANNULEE ne s'appliquent que si la tentative est encore EN_ATTENTE
  // (where sur le statut : aucune ligne modifiée sinon, sans erreur).
  if (resultat.statut === "refuse") {
    await prisma.tentativePaiement.updateMany({
      where: { id_tentative: tentative.id_tentative, statut: "EN_ATTENTE" },
      data: { statut: "REFUSEE", motif: resultat.motif },
    });
    throw new AppError(resultat.motif, 400);
  }

  if (resultat.statut === "annule") {
    await prisma.tentativePaiement.updateMany({
      where: { id_tentative: tentative.id_tentative, statut: "EN_ATTENTE" },
      data: { statut: "ANNULEE", motif: resultat.motif },
    });
    throw new AppError(resultat.motif, 409);
  }

  if (resultat.statut === "donnees_differentes") {
    await prisma.tentativePaiement.updateMany({
      where: { id_tentative: tentative.id_tentative, statut: "EN_ATTENTE" },
      data: { motif: resultat.motif },
    });
    await prisma.auditLog
      .create({
        data: {
          user_id: userId,
          action: "TENTATIVE_DONNEES_DIFFERENTES",
          ressource: "PAIEMENT",
          details: { id_paiement: tentative.id_paiement, id_tentative: tentative.id_tentative, motif: resultat.motif },
        },
      })
      .catch((e: unknown) => console.error("[TENTATIVE] Échec de l'audit données différentes", e));
    throw new AppError(`${resultat.motif} Contactez un administrateur.`, 409);
  }

  // Tout le reste (coupure, délai, 401, 5xx, 404 sans "enregistre", JSON illisible, 2xx sans
  // cashJournalEntry.id) : résultat non sûr, on ne touche pas le statut — il reste EN_ATTENTE.
  console.error(`[TENTATIVE] Résultat non sûr de Proforma pour la tentative ${tentative.id_tentative} : ${resultat.motif}`);
  throw new AppError(MESSAGE_RESULTAT_INCONNU, 502);
}

/**
 * c) Appelée seulement après une réponse Proforma sûre (statut "enregistre"). Verrouille le paiement,
 * relit la tentative sous ce verrou, puis crée la Transaction locale si elle n'existe pas déjà.
 */
export async function finaliser(idTentative: string, idPaiement: string, resultatEnregistre: DepenseEnregistree) {
  return prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT id_paiement FROM paiements_prestataire WHERE id_paiement = ${idPaiement} FOR UPDATE`;

    const tentative = await tx.tentativePaiement.findUnique({ where: { id_tentative: idTentative } });
    if (!tentative) throw new AppError("Tentative non trouvée", 404);

    if (tentative.statut === "ENREGISTREE") {
      // Déjà finalisée (ex: l'écriture locale avait réussi lors d'un essai précédent) : ne pas recréer.
      const transaction = tentative.id_transaction
        ? await tx.transaction.findUnique({ where: { id_transaction: tentative.id_transaction } })
        : null;
      return { transaction, dejaFinalisee: true as const };
    }

    if (tentative.statut === "REFUSEE" || tentative.statut === "ANNULEE") {
      await prisma.auditLog
        .create({
          data: {
            user_id: tentative.created_by ?? "inconnu",
            action: "TENTATIVE_INCOHERENTE",
            ressource: "PAIEMENT",
            details: { id_paiement: idPaiement, id_tentative: idTentative, statut: tentative.statut },
          },
        })
        .catch((e: unknown) => console.error("[TENTATIVE] Échec de l'audit tentative incohérente", e));
      throw new AppError("Ce paiement a été refusé ou annulé dans Proforma : contactez un administrateur", 409);
    }

    const paiement = await tx.paiementPrestataire.findUnique({ where: { id_paiement: idPaiement } });
    if (!paiement) throw new AppError("Paiement non trouvé", 404);

    const donnees = tentative.donnees_proforma as DonneesProforma;
    const cashJournalEntryId = String(resultatEnregistre.cashJournalEntry.id);

    try {
      const transaction = await tx.transaction.create({
        data: {
          id_paiement: idPaiement,
          montant: donnees.montant,
          moyen_paiement: tentative.moyen_paiement,
          reference: tentative.reference,
          note: tentative.note,
          created_by: tentative.created_by,
          cash_register_id: donnees.cashRegisterId,
          cash_journal_entry_id: cashJournalEntryId,
        },
      });

      const somme = await tx.transaction.aggregate({
        where: { id_paiement: idPaiement },
        _sum: { montant: true },
      });
      const statut = calculerStatut(somme._sum.montant ?? 0, paiement.paiement_final);

      const updatedPaiement = await tx.paiementPrestataire.update({
        where: { id_paiement: idPaiement },
        data: {
          statut,
          statut_paiement: statut === "PAYE",
          ...(statut === "PAYE" && !paiement.date_paiement ? { date_paiement: new Date() } : {}),
        },
        include: { transactions: { orderBy: { created_at: "desc" } } },
      });

      await tx.tentativePaiement.update({
        where: { id_tentative: idTentative },
        data: { statut: "ENREGISTREE", id_transaction: transaction.id_transaction, cash_journal_entry_id: cashJournalEntryId },
      });

      return { transaction, updatedPaiement, dejaFinalisee: false as const };
    } catch (error) {
      // La dépense existe dans la caisse Finance mais pas la transaction locale : la tentative reste
      // EN_ATTENTE (rollback de cette transaction locale) — une reprise recevra "deja: true" de
      // Proforma et terminera l'enregistrement sans repayer.
      console.error(`[TENTATIVE] Dépense Finance ${cashJournalEntryId} sans transaction locale (tentative ${idTentative})`, error);
      await prisma.auditLog
        .create({
          data: {
            user_id: tentative.created_by ?? "inconnu",
            action: "TRANSACTION_ORPHELINE",
            ressource: "PAIEMENT",
            details: { id_paiement: idPaiement, id_tentative: idTentative, cash_journal_entry_id: cashJournalEntryId, montant: donnees.montant, cash_register_id: donnees.cashRegisterId },
          },
        })
        .catch((e: unknown) => console.error("[TENTATIVE] Échec de l'audit de la transaction orpheline", e));
      throw new AppError(
        `La dépense a été enregistrée en caisse (écriture n°${cashJournalEntryId}) mais pas dans CampTrack. Ne refaites pas ce paiement : utilisez Reprendre ce paiement.`,
        500
      );
    }
  }, { timeout: 15_000, maxWait: 10_000 });
}
