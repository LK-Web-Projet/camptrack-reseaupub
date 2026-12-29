import { NextRequest, NextResponse } from "next/server";
import { Prisma, StatutCapture, TypeCapture } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { requireRoles } from "@/lib/middleware/authMiddleware";
import { ROLES } from "@/lib/permissions";
import { handleApiError, AppError } from "@/lib/utils/errorHandler";
import { refusEcritureCampagne } from "@/lib/rbac/perimetreCampagnes";
import { MOTIF_RETRAIT_AUTEUR } from "@/lib/business/captureTraitement";

/**
 * Écran Capture : la personne retire une photo terrain ratée avant « Terminer ». Seulement sa propre
 * photo, pas encore validée. La photo n'est pas supprimée : elle passe dans « Rejetées », avec le motif.
 */
export async function DELETE(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const authCheck = await requireRoles(request, ROLES.captures.ecriture);
    if (!authCheck.ok) return authCheck.response;
    const moi: string = authCheck.user.id_user;
    const { id } = await params;

    const capture = await prisma.photoCapturee.findUnique({
      where: { id_capture: id },
      select: { id_auteur: true, id_campagne: true, type: true, motif_rejet: true },
    });
    // Même réponse pour la photo d'un autre : son existence n'a pas à être révélée
    if (!capture || capture.id_auteur !== moi) throw new AppError("Photo introuvable", 404);
    const refus = await refusEcritureCampagne(authCheck.user, capture.id_campagne);
    if (refus) return refus;
    if (capture.type !== TypeCapture.PHOTO_TERRAIN) throw new AppError("Seule une photo terrain se retire ici", 400);
    // Second essai après une réponse perdue
    if (capture.motif_rejet === MOTIF_RETRAIT_AUTEUR) return NextResponse.json({ message: "Photo déjà retirée" });

    // Conditions dans l'écriture : une validation faite au même moment l'emporte
    const maj = await prisma.photoCapturee.updateMany({
      where: {
        id_capture: id,
        id_auteur: moi,
        statut: StatutCapture.EN_ATTENTE,
        proposition: { equals: Prisma.AnyNull },
      },
      data: {
        statut: StatutCapture.REJETEE,
        motif_rejet: MOTIF_RETRAIT_AUTEUR,
        id_traiteur: moi,
        traitee_le: new Date(),
        resultat: { action: "REJETER", depuis: "CAPTURE" },
      },
    });
    if (maj.count === 0) throw new AppError("Cette photo a déjà été validée ou traitée", 409);
    return NextResponse.json({ message: "Photo retirée" });
  } catch (error) {
    return handleApiError(error);
  }
}
