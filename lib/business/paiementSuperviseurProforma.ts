/**
 * Règlement d'un paiement superviseur via Proforma — même principe que les paiements prestataire :
 * Proforma est appelé AVANT l'écriture locale, avec une référence stable dérivée de l'id du paiement
 * (jamais régénérée), pour pouvoir rejouer sans risque de double paiement sur un nouvel essai après
 * une coupure réseau ou un crash entre l'appel Proforma et l'écriture locale.
 *
 * Contrairement au paiement prestataire individuel (formulaire réouvrable sur plusieurs sessions,
 * protégé par TentativePaiement), « Marquer payé » est une action unique en un clic — comme la
 * validation d'un lot : pas besoin d'une table de tentatives séparée.
 *
 * Point de vigilance assumé : le montant (jours acquis × tarif) est calculé UNE SEULE FOIS avant
 * l'appel Proforma et jamais recalculé pour l'écriture locale qui suit (voir
 * chargerEtCalculerJoursAPayer / commiterPaiementSuperviseur). Si l'écriture locale échoue après un
 * appel Proforma réussi ET que beaucoup de temps passe avant un nouvel essai (des jours acquis en
 * plus entre-temps), Proforma refusera la reprise (« données différentes », référence déjà utilisée
 * avec un montant différent) : échec sûr (pas de double paiement), à régulariser à la main.
 */

import type { PrismaClient, PaiementSuperviseur } from "@prisma/client";
import { AppError } from "@/lib/utils/errorHandler";
import { formaterDateHeureBenin } from "@/lib/utils/dateHeureBenin";
import { versModePaiementProforma } from "@/lib/business/budgetPaiement";
import { CATEGORIE_PAIEMENTS_CAMPTRACK, createCashJournalDepense, type ModePaiementProforma } from "@/lib/integrations/proformaClient";
import { chargerEtCalculerJoursAPayer, commiterPaiementSuperviseur, resoudreProformaRacine } from "@/lib/business/paiementSuperviseur";

export interface PaiementSuperviseurProformaInput {
  idPaiement: string;
  datePaiement: Date;
  cashRegisterId: number;
  /** Requis par Proforma seulement si ligneBudgetId est fourni (séparation des tâches). */
  comptableEmail?: string;
  ligneBudgetId?: string;
  moyenPaiement?: string;
  /** Code opérateur MoMo (ex. celui donné par l'app de paiement), conservé pour la traçabilité. */
  reference?: string;
  maintenant?: Date;
}

const ajouterNote = (description: string | null, note: string) => (description ? `${description} — ${note}` : note);

export async function payerPaiementSuperviseurViaProforma(
  prisma: PrismaClient,
  input: PaiementSuperviseurProformaInput
): Promise<{ paye: PaiementSuperviseur; suite: PaiementSuperviseur | null }> {
  const { paiement, jours } = await chargerEtCalculerJoursAPayer(prisma, input.idPaiement, input.maintenant);

  const details = await prisma.paiementSuperviseur.findUniqueOrThrow({
    where: { id_paiement_superviseur: input.idPaiement },
    select: {
      superviseur: { select: { nom: true, prenom: true } },
      campagne: { select: { id_campagne: true, nom_campagne: true } },
    },
  });

  const proformaId = (await resoudreProformaRacine(prisma, details.campagne.id_campagne)) ?? undefined;
  const periode = `du ${formaterDateHeureBenin(paiement.date_debut, false)} au ${formaterDateHeureBenin(paiement.date_fin, false)}`;
  const libelle = paiement.type === "TIERS"
    ? `Paiement tiers superviseur ${details.superviseur.nom} ${details.superviseur.prenom} — campagne ${details.campagne.nom_campagne}${paiement.description ? ` : ${paiement.description}` : ""}`
    : `Paiement superviseur ${details.superviseur.nom} ${details.superviseur.prenom} — campagne ${details.campagne.nom_campagne} (${periode}${paiement.montant_prestation > 0 ? ", prestation comprise" : ""})`;
  const referencePaiement = `CT-SUP-${input.idPaiement}`;
  const modePaiement: ModePaiementProforma = versModePaiementProforma(input.moyenPaiement);

  const resultat = await createCashJournalDepense({
    cashRegisterId: input.cashRegisterId,
    montant: jours.montant,
    libelle,
    referencePaiement,
    proformaId,
    ligneBudgetId: input.ligneBudgetId,
    comptableEmail: input.comptableEmail,
    modePaiement,
    categorie: CATEGORIE_PAIEMENTS_CAMPTRACK,
  });

  switch (resultat.statut) {
    case "enregistre":
      return commiterPaiementSuperviseur(prisma, paiement, jours, input.datePaiement, {
        moyen_paiement: input.moyenPaiement,
        reference: input.reference,
        cash_register_id: input.cashRegisterId,
        cash_journal_entry_id: String(resultat.cashJournalEntry.id),
      });

    case "refuse":
      throw new AppError(resultat.motif, 400);

    case "annule":
      await prisma.paiementSuperviseur.updateMany({
        where: { id_paiement_superviseur: input.idPaiement, statut: paiement.statut },
        data: { statut: "ANNULE", description: ajouterNote(paiement.description, `Annulé côté Proforma : ${resultat.motif}`) },
      });
      throw new AppError(`Ce paiement a été annulé côté Proforma : ${resultat.motif}`, 409);

    case "donnees_differentes":
      throw new AppError(
        `Un essai précédent de ce paiement a été enregistré dans Proforma avec des données différentes (${resultat.motif}). Rechargez la page ; si ça persiste, contactez un administrateur pour régulariser.`,
        409
      );

    case "inconnu":
      throw new AppError(`${resultat.motif} Réessayez : Proforma ne paiera pas deux fois pour cette référence.`, 502);
  }
}
