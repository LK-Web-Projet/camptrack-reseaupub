import { NextRequest, NextResponse } from "next/server";
import { requireCampagneEcriture } from "@/lib/middleware/authMiddleware";
import { ROLES } from "@/lib/permissions";
import { handleApiError } from "@/lib/utils/errorHandler";
import { supprimerVerificationMateriel } from "@/lib/business/verificationMateriel";

// DELETE /api/campagnes/[id]/prestataires/[prestataireId]/verification-materiel
// Supprime toute la vérification matérielle d'un prestataire sur la campagne (toutes ses lignes),
// puis recalcule le paiement d'installation / renouvellement — supprimé s'il n'a plus de vérification.
// Refusé (409) si ce paiement a déjà reçu un versement, est dans un lot non annulé ou sur une facture.
export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string; prestataireId: string }> }
) {
  try {
    const { id, prestataireId } = await params;
    const authCheck = await requireCampagneEcriture(request, id, ROLES.materiels_cases.suppression);
    if (!authCheck.ok) return authCheck.response;

    const resultat = await supprimerVerificationMateriel({ id_campagne: id, id_prestataire: prestataireId });

    return NextResponse.json({
      message:
        resultat.paiement === "supprime"
          ? "Vérification supprimée, paiement en attente retiré"
          : "Vérification supprimée",
      ...resultat
    });
  } catch (error) {
    return handleApiError(error);
  }
}
