/**
 * Accès base des paiements groupés : candidats d'un lot, création, validation, annulation.
 * Les règles pures (anomalies, formats, numéros) sont dans ./lotPaiement.
 */
import { prisma } from "@/lib/prisma";
import { AppError } from "@/lib/utils/errorHandler";
import { enregistrerLotPaiement } from "@/lib/integrations/proformaClient";
import { calculerStatut, verifierMontantTransaction } from "@/lib/business/paiement";
import {
  anomaliesCandidat,
  construireLotProforma,
  genererReferenceLot,
  normaliserNumeroMomo,
  numeroMtn,
  referenceLigne,
  resteAPayer,
  type AnomalieLot,
} from "@/lib/business/lotPaiement";

export interface Candidat {
  id_paiement: string;
  type: string;
  description: string | null;
  statut: string;
  paiement_final: number;
  deja_paye: number;
  reste: number;
  prestataire: {
    id_prestataire: string;
    nom: string;
    prenom: string;
    contact: string;
    numero_momo: string | null;
    nom_compte_momo: string | null;
  };
  numero_momo_normalise: string | null;
  lot_ouvert: { id_lot: string; reference: string } | null;
  anomalies: AnomalieLot[];
}

/** Paiements d'une campagne qui ont encore un reste à payer (ou ceux demandés), avec leurs anomalies. */
export async function chargerCandidats(idCampagne: string, idsPaiement?: string[]): Promise<Candidat[]> {
  const paiements = await prisma.paiementPrestataire.findMany({
    where: {
      id_campagne: idCampagne,
      ...(idsPaiement ? { id_paiement: { in: idsPaiement } } : { statut: { in: ["EN_ATTENTE", "PARTIEL"] } }),
    },
    include: {
      transactions: { select: { montant: true } },
      affectation: {
        select: {
          prestataire: {
            select: {
              id_prestataire: true,
              nom: true,
              prenom: true,
              contact: true,
              numero_momo: true,
              nom_compte_momo: true,
            },
          },
        },
      },
      lignes_lot: {
        where: { lot: { statut: "EN_ATTENTE" } },
        select: { lot: { select: { id_lot: true, reference: true } } },
        take: 1,
      },
      // Anti-double-paiement : un paiement individuel à vérifier ne peut pas non plus partir en lot.
      tentatives: {
        where: { statut: "EN_ATTENTE" },
        select: { id_tentative: true },
        take: 1,
      },
    },
    orderBy: [{ affectation: { prestataire: { nom: "asc" } } }, { created_at: "asc" }],
  });

  return paiements.map((p) => {
    const deja_paye = p.transactions.reduce((acc, t) => acc + t.montant, 0);
    const lot_ouvert = p.lignes_lot[0]?.lot ?? null;
    const prestataire = p.affectation.prestataire;
    return {
      id_paiement: p.id_paiement,
      type: p.type,
      description: p.description,
      statut: p.statut,
      paiement_final: p.paiement_final,
      deja_paye,
      reste: resteAPayer(p.paiement_final, deja_paye),
      prestataire,
      numero_momo_normalise: normaliserNumeroMomo(prestataire.numero_momo),
      lot_ouvert,
      anomalies: anomaliesCandidat({
        statut: p.statut,
        paiement_final: p.paiement_final,
        deja_paye,
        numero_momo: prestataire.numero_momo,
        lot_ouvert: lot_ouvert?.reference ?? null,
        tentative_en_attente: p.tentatives.length > 0,
      }),
    };
  });
}

/** Référence du lot en attente qui verrouille ce paiement, ou null. */
export async function lotOuvertDuPaiement(idPaiement: string): Promise<string | null> {
  const ligne = await prisma.lotPaiementLigne.findFirst({
    where: { id_paiement: idPaiement, lot: { statut: "EN_ATTENTE" } },
    select: { lot: { select: { reference: true } } },
  });
  return ligne?.lot.reference ?? null;
}

export async function creerLot(params: {
  idCampagne: string;
  idsPaiement: string[];
  format: string;
  note?: string;
  userId: string;
}) {
  const { idCampagne, idsPaiement, format, note, userId } = params;

  const campagne = await prisma.campagne.findUnique({
    where: { id_campagne: idCampagne },
    select: { id_campagne: true },
  });
  if (!campagne) throw new AppError("Campagne non trouvée", 404);

  // Revérifié côté serveur : l'aperçu peut dater (un collègue a pu payer ou exporter entre-temps).
  // On refuse tout le lot plutôt que d'exclure en silence, pour que le fichier corresponde à l'écran.
  const candidats = await chargerCandidats(idCampagne, idsPaiement);
  const trouves = new Set(candidats.map((c) => c.id_paiement));
  const introuvables = idsPaiement.filter((id) => !trouves.has(id));
  if (introuvables.length > 0) {
    throw new AppError(`${introuvables.length} paiement(s) introuvable(s) dans cette campagne. Rechargez l'aperçu.`, 400);
  }
  const bloques = candidats.filter((c) => c.anomalies.length > 0);
  if (bloques.length > 0) {
    const detail = bloques
      .slice(0, 5)
      .map((c) => `${c.prestataire.nom} ${c.prestataire.prenom}`)
      .join(", ");
    throw new AppError(
      `${bloques.length} paiement(s) ne peuvent plus être exportés (${detail}${bloques.length > 5 ? "…" : ""}). Rechargez l'aperçu.`,
      409
    );
  }

  // Format MTN : chaque numéro doit se convertir en 229 + 10 chiffres, sinon l'opérateur rejetterait
  // le fichier. On refuse le lot ici plutôt que de produire un fichier inutilisable.
  if (format === "MTN_MOMO_XLSX") {
    const invalides = candidats.filter((c) => !numeroMtn(c.numero_momo_normalise));
    if (invalides.length > 0) {
      const detail = invalides.slice(0, 5).map((c) => `${c.prestataire.nom} ${c.prestataire.prenom} (${c.numero_momo_normalise})`).join(", ");
      throw new AppError(
        `${invalides.length} numéro(s) MoMo ne sont pas des numéros béninois valides pour MTN : ${detail}${invalides.length > 5 ? "…" : ""}. Corrigez les fiches ou choisissez un autre format.`,
        400
      );
    }
  }

  const lignes = candidats.map((c, i) => ({
    id_paiement: c.id_paiement,
    numero: i + 1,
    montant: c.reste,
    beneficiaire: `${c.prestataire.nom} ${c.prestataire.prenom}`.trim(),
    numero_momo: c.numero_momo_normalise!,
    nom_compte_momo: c.prestataire.nom_compte_momo,
    type_paiement: c.type as "INSTALLATION" | "DESINSTALLATION" | "AUTRE" | "RENOUVELLEMENT",
  }));
  const montantTotal = Math.round(lignes.reduce((acc, l) => acc + l.montant, 0) * 100) / 100;

  // Toujours le même ordre croissant (deux lots créés en même temps sur des paiements qui se
  // recoupent ne doivent jamais se verrouiller en sens inverse l'un de l'autre).
  const idsOrdonnes = [...idsPaiement].sort();

  // Collision de référence très improbable (32^4 par jour) : on réessaie quelques fois.
  for (let essai = 0; essai < 5; essai++) {
    try {
      return await prisma.$transaction(
        async (tx) => {
          for (const idPaiement of idsOrdonnes) {
            await tx.$queryRaw`SELECT id_paiement FROM paiements_prestataire WHERE id_paiement = ${idPaiement} FOR UPDATE`;
          }
          // Re-contrôle sous le verrou : une tentative anti-double-paiement a pu démarrer entre
          // l'aperçu et cette création (chargerCandidats n'était pas sous verrou).
          const enAttente = await tx.tentativePaiement.findFirst({
            where: { id_paiement: { in: idsOrdonnes }, statut: "EN_ATTENTE" },
          });
          if (enAttente) {
            const montant = (enAttente.donnees_proforma as { montant?: number } | null)?.montant;
            throw new AppError(`Un paiement de ${montant ?? "?"} est à vérifier : reprenez-le d'abord.`, 409);
          }

          return tx.lotPaiement.create({
            data: {
              reference: genererReferenceLot(),
              id_campagne: idCampagne,
              format,
              montant_total: montantTotal,
              nb_lignes: lignes.length,
              note: note?.trim() || null,
              created_by: userId,
              lignes: { create: lignes },
            },
          });
        },
        { timeout: 15_000, maxWait: 10_000 }
      );
    } catch (error) {
      const code = (error as { code?: string }).code;
      const cible = JSON.stringify((error as { meta?: unknown }).meta ?? "");
      if (code !== "P2002" || !cible.includes("reference")) throw error;
    }
  }
  throw new AppError("Impossible de générer une référence de lot unique, réessayez.", 500);
}

/**
 * Marque le lot payé : un seul envoi à Proforma (résumé du lot + ligne de budget), puis une transaction
 * par ligne et le nouveau statut de chaque paiement, en une seule écriture atomique.
 */
export async function validerLot(params: {
  idLot: string;
  cashRegisterId: number;
  /** Ligne du budget de la campagne, obligatoire côté Proforma si la campagne a un budget */
  ligneBudgetId?: string;
  /** Email de la personne qui valide (séparation des tâches côté Proforma) */
  comptableEmail: string;
  referenceOperateur?: string;
  note?: string;
  userId: string;
}) {
  const { idLot, ligneBudgetId, comptableEmail, referenceOperateur, note, userId } = params;

  const lot = await prisma.lotPaiement.findUnique({
    where: { id_lot: idLot },
    include: {
      campagne: { select: { nom_campagne: true, id_proforma: true } },
      lignes: {
        orderBy: { numero: "asc" },
        include: {
          paiement: {
            select: {
              id_paiement: true,
              statut: true,
              paiement_final: true,
              date_paiement: true,
              id_prestataire: true,
              transactions: { select: { montant: true } },
            },
          },
        },
      },
    },
  });
  if (!lot) throw new AppError("Lot non trouvé", 404);
  if (lot.statut !== "EN_ATTENTE") {
    throw new AppError(lot.statut === "PAYE" ? "Ce lot est déjà marqué payé" : "Ce lot est annulé", 400);
  }
  if (!lot.campagne.id_proforma) {
    throw new AppError(
      "Cette campagne n'est liée à aucune proforma : liez-la depuis la fiche de la campagne avant de valider le lot.",
      400
    );
  }
  // Un lot déjà enregistré dans Proforma mais pas ici (erreur locale après l'envoi) peut être revalidé :
  // Proforma reconnaît la référence et ne paie pas une seconde fois. On garde alors la caisse d'origine.
  const cashRegisterId = lot.cash_journal_entry_id && lot.cash_register_id ? lot.cash_register_id : params.cashRegisterId;

  // Tout vérifier AVANT la dépense Finance, qui n'est pas annulable.
  const problemes: string[] = [];
  for (const ligne of lot.lignes) {
    const p = ligne.paiement;
    if (!p) {
      problemes.push(`ligne ${ligne.numero} (${ligne.beneficiaire}) : paiement supprimé`);
      continue;
    }
    if (p.statut === "ANNULE") {
      problemes.push(`ligne ${ligne.numero} (${ligne.beneficiaire}) : paiement annulé`);
      continue;
    }
    const dejaPaye = p.transactions.reduce((acc, t) => acc + t.montant, 0);
    const refus = verifierMontantTransaction(ligne.montant, dejaPaye, p.paiement_final);
    if (refus) problemes.push(`ligne ${ligne.numero} (${ligne.beneficiaire}) : ${refus.toLowerCase()}`);
  }
  if (problemes.length > 0) {
    throw new AppError(
      `Le lot ne peut pas être validé : ${problemes.slice(0, 5).join(" ; ")}${problemes.length > 5 ? "…" : ""}. ` +
        "Annulez-le puis créez un nouveau lot.",
      409
    );
  }

  const maintenant = new Date();
  const resultat = await enregistrerLotPaiement(
    construireLotProforma({
      lot: { reference: lot.reference, nom_campagne: lot.campagne.nom_campagne },
      proformaId: lot.campagne.id_proforma,
      cashRegisterId,
      ligneBudgetId,
      comptableEmail,
      referenceOperateur,
      datePaiement: maintenant,
      lignes: lot.lignes,
    })
  );
  const cashJournalEntryId = resultat.cashJournalEntryId ?? lot.cash_journal_entry_id;

  try {
    return await prisma.$transaction(
      async (tx) => {
        await tx.transaction.createMany({
          data: lot.lignes.map((ligne) => ({
            id_paiement: ligne.id_paiement!,
            montant: ligne.montant,
            moyen_paiement: "MOBILE_MONEY",
            reference: referenceOperateur?.trim() || referenceLigne(lot.reference, ligne.numero),
            note: `Paiement groupé ${lot.reference}`,
            created_by: userId,
            cash_register_id: cashRegisterId,
            cash_journal_entry_id: cashJournalEntryId,
          })),
        });

        const sommes = await tx.transaction.groupBy({
          by: ["id_paiement"],
          where: { id_paiement: { in: lot.lignes.map((l) => l.id_paiement!) } },
          _sum: { montant: true },
        });
        const sommeParPaiement = new Map(sommes.map((s) => [s.id_paiement, s._sum.montant ?? 0]));

        for (const ligne of lot.lignes) {
          const p = ligne.paiement!;
          const statut = calculerStatut(sommeParPaiement.get(p.id_paiement) ?? 0, p.paiement_final);
          await tx.paiementPrestataire.update({
            where: { id_paiement: p.id_paiement },
            data: {
              statut,
              statut_paiement: statut === "PAYE", // Backward compatibility
              ...(statut === "PAYE" && !p.date_paiement ? { date_paiement: maintenant } : {}),
            },
          });
        }

        return tx.lotPaiement.update({
          where: { id_lot: idLot },
          data: {
            statut: "PAYE",
            valide_par: userId,
            valide_le: maintenant,
            reference_operateur: referenceOperateur?.trim() || null,
            cash_register_id: cashRegisterId,
            cash_journal_entry_id: cashJournalEntryId,
            ...(note?.trim() ? { note: lot.note ? `${lot.note}\n${note.trim()}` : note.trim() } : {}),
          },
        });
      },
      { timeout: 60_000, maxWait: 10_000 }
    );
  } catch (error) {
    // Le lot est enregistré dans Proforma mais rien ici. On trace pour le rapprochement ; une nouvelle
    // validation renverra la même référence et Proforma répondra « déjà enregistré » sans repayer.
    console.error(`[LOT] Lot ${lot.reference} enregistré dans Proforma (écriture ${cashJournalEntryId}) sans validation locale`, error);
    await prisma.lotPaiement
      .update({ where: { id_lot: idLot }, data: { cash_journal_entry_id: cashJournalEntryId, cash_register_id: cashRegisterId } })
      .catch((e: unknown) => console.error("[LOT] Impossible de marquer le lot orphelin", e));
    await prisma.auditLog
      .create({
        data: {
          user_id: userId,
          action: "LOT_PAIEMENT_ORPHELIN",
          ressource: "PAIEMENT",
          details: { id_lot: idLot, reference: lot.reference, cash_journal_entry_id: cashJournalEntryId, montant: lot.montant_total, cash_register_id: cashRegisterId },
        },
      })
      .catch((e: unknown) => console.error("[LOT] Échec de l'audit du lot orphelin", e));
    throw new AppError(
      `Le lot a été enregistré dans Proforma${cashJournalEntryId ? ` (écriture n°${cashJournalEntryId})` : ""} mais pas encore dans CampTrack. ` +
        "Relancez la validation : Proforma ne paiera pas une seconde fois. Si l'erreur persiste, contactez un administrateur.",
      500
    );
  }
}
