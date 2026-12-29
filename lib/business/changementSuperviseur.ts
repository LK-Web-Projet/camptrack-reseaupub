import { UserType } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { AppError } from "@/lib/utils/errorHandler";
import {
  genererPaiementSuperviseurCampagne,
  actualiserCumulSuperviseur,
  reassignerSuperviseur,
  retirerSuperviseur,
  tarifJournalierEffectif,
} from "@/lib/business/paiementSuperviseur";
import { reconcilierSansBloquer } from "@/lib/business/cumulRoles";

/**
 * Change le superviseur d'une campagne (ou le retire avec `null`) en tenant le paiement superviseur à
 * jour :
 *  - première affectation : paiement pour toute la période ;
 *  - changement en cours de campagne : l'ancien est payé jusqu'à la veille, le nouveau à partir
 *    d'aujourd'hui (reassignerSuperviseur). L'ancien garde ainsi la campagne dans son historique
 *    et peut encore la consulter (voir lib/rbac/perimetreCampagnes) ;
 *  - retrait : l'ancien est payé pour les jours déjà faits (jusqu'à la veille) ;
 *  - après la fin de campagne : correction, le nouveau reprend la période de l'ancien (refusé si déjà payée).
 * Un paiement déjà réglé n'est jamais modifié (voir lib/business/paiementSuperviseur).
 * Partagé par PATCH /api/campagnes/[id]/superviseur et le formulaire de modification (PUT).
 */
export async function changerSuperviseurCampagne(idCampagne: string, nouvelId: string | null) {
  const campagne = await prisma.campagne.findUnique({
    where: { id_campagne: idCampagne },
    select: {
      date_debut: true,
      date_fin: true,
      id_superviseur: true,
      service: { select: { tarif_journalier_superviseur: true } },
      superviseur: { select: { tarif_journalier: true } },
    },
  });
  if (!campagne) throw new AppError("Campagne non trouvée", 404);

  const ancienId = campagne.id_superviseur;
  if (ancienId === nouvelId) return; // rien ne change, paiements intacts

  let tarifPersonnelNouveau: number | null = null;
  if (nouvelId) {
    const user = await prisma.user.findUnique({
      where: { id_user: nouvelId },
      select: { type_user: true, is_active: true, tarif_journalier: true },
    });
    if (!user) throw new AppError("Superviseur non trouvé", 404);
    if (user.type_user !== UserType.SUPERVISEUR_CAMPAGNE) {
      throw new AppError("L'utilisateur choisi n'est pas un superviseur", 400);
    }
    if (!user.is_active) throw new AppError("Ce superviseur est désactivé", 400);
    tarifPersonnelNouveau = user.tarif_journalier;
  }

  // Tarif personnel de chacun s'il en a un, sinon celui du service
  const tarifService = campagne.service?.tarif_journalier_superviseur ?? 0;
  const tarifAncien = tarifJournalierEffectif(campagne.superviseur?.tarif_journalier, tarifService);
  const tarif = tarifJournalierEffectif(tarifPersonnelNouveau, tarifService);
  const debut = campagne.date_debut ? new Date(campagne.date_debut) : new Date();
  const fin = campagne.date_fin ? new Date(campagne.date_fin) : new Date();

  if (!nouvelId) {
    if (ancienId) await retirerSuperviseur(prisma, idCampagne, ancienId, new Date());
  } else if (ancienId) {
    await reassignerSuperviseur(prisma, idCampagne, ancienId, nouvelId, debut, fin, { ancien: tarifAncien, nouveau: tarif }, new Date());
  } else {
    await genererPaiementSuperviseurCampagne(prisma, idCampagne, nouvelId, debut, fin, tarif);
  }
  // Montant au niveau des jours acquis (la période prévue reste sur le paiement)
  await actualiserCumulSuperviseur(prisma, { idCampagne });

  // Après les paiements : un refus (ex. campagne terminée déjà payée) laisse la campagne inchangée
  await prisma.campagne.update({ where: { id_campagne: idCampagne }, data: { id_superviseur: nouvelId } });
  // Ancien ou nouveau superviseur aussi prestataire : sa prestation est payée avec ses jours de supervision
  await reconcilierSansBloquer(prisma, idCampagne, { inclureTerminees: true });
}
