import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { reconcilierSansBloquer } from "@/lib/business/cumulRoles";
import { requireCampagneEcriture } from "@/lib/middleware/authMiddleware";
import { ROLES } from "@/lib/permissions";
import { campagneStatusSchema, validateData } from "@/lib/validation/campagneSchemas";
import { handleApiError, AppError } from "@/lib/utils/errorHandler";
import { libererPrestataires } from "@/lib/business/uninstallation";
import { recalculerPaiementsSuperviseur, actualiserCumulSuperviseur } from "@/lib/business/paiementSuperviseur";
import { appliquerAnnulationCampagne } from "@/lib/business/annulationCampagne";
import { notifierCampagnesTerminees } from "@/lib/business/notificationFinCampagne";

// PUT /api/campagnes/[id]/status - Changer le statut d'une campagne
export async function PUT(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const authCheck = await requireCampagneEcriture(request, id, ROLES.campagnes.modification);
    if (!authCheck.ok) return authCheck.response;
    const campagneId = id;

    const body = await request.json();
    
    const validation = validateData(campagneStatusSchema, body);
    if (!validation.success) {
      throw new AppError(validation.error, 400);
    }

    const { status, confirmation_annulation } = validation.data as { status: string; confirmation_annulation?: string };

    const existingCampagne = await prisma.campagne.findUnique({
      where: { id_campagne: campagneId }
    });

    if (!existingCampagne) {
      throw new AppError("Campagne non trouvée", 404);
    }

    // Logique métier : validation des transitions de statut
    const transitionsValides = {
      'PLANIFIEE': ['EN_COURS', 'ANNULEE'],
      'EN_COURS': ['TERMINEE', 'ANNULEE'],
      'TERMINEE': [], // Une fois terminée, on ne peut plus changer
      'ANNULEE': [] // Une fois annulée, on ne peut plus changer
    };

    if (!(transitionsValides[existingCampagne.status] as string[]).includes(status)) {
      throw new AppError(
        `Transition de statut non autorisée: ${existingCampagne.status} → ${status}`,
        400
      );
    }

    // Vérifications supplémentaires selon le statut
    if (status === 'EN_COURS') {
      // Vérifier qu'il y a au moins un prestataire ACTIF affecté
      const countPrestataires = await prisma.prestataireCampagne.count({
        where: { id_campagne: campagneId, status: "ACTIF" }
      });

      if (countPrestataires === 0) {
        throw new AppError(
          "Impossible de démarrer une campagne sans prestataires actifs affectés",
          400
        );
      }
    }

    let updatedCampagne;
    let prestatairesLiberes = 0;

    if (status === 'TERMINEE') {
      // Transaction atomique : mise à jour statut + libération prestataires ensemble
      const txResult = await prisma.$transaction(async (tx) => {
        const campagne = await tx.campagne.update({
          where: { id_campagne: campagneId },
          data: { status: status as any },
          select: {
            id_campagne: true,
            nom_campagne: true,
            status: true,
            date_debut: true,
            date_fin: true,
            updated_at: true
          }
        });
        const count = await libererPrestataires(campagneId, tx);
        return { campagne, count };
      });
      updatedCampagne = txResult.campagne;
      prestatairesLiberes = txResult.count;
      await notifierCampagnesTerminees([campagneId]);
    } else if (status === 'ANNULEE') {
      // Annulation : garde-fous + confirmation, puis affectations/paiements/prestataires et statut
      // dans la même transaction (lib/business/annulationCampagne.ts)
      const txResult = await prisma.$transaction(async (tx) => {
        const effets = await appliquerAnnulationCampagne(tx, campagneId, confirmation_annulation);
        const campagne = await tx.campagne.update({
          where: { id_campagne: campagneId },
          data: { status: 'ANNULEE' },
          select: {
            id_campagne: true,
            nom_campagne: true,
            status: true,
            date_debut: true,
            date_fin: true,
            updated_at: true
          }
        });
        return { campagne, effets };
      });
      updatedCampagne = txResult.campagne;
      prestatairesLiberes = txResult.effets.prestatairesLiberes;
    } else {
      updatedCampagne = await prisma.campagne.update({
        where: { id_campagne: campagneId },
        data: { status: status as any },
        select: {
          id_campagne: true,
          nom_campagne: true,
          status: true,
          date_debut: true,
          date_fin: true,
          updated_at: true
        }
      });
    }

    // Campagne annulée : les paiements superviseur en attente sont annulés
    if (status === 'ANNULEE') {
      await recalculerPaiementsSuperviseur(prisma, campagneId);
      await actualiserCumulSuperviseur(prisma, { idCampagne: campagneId });
    } else {
      await reconcilierSansBloquer(prisma, campagneId);
    }

    return NextResponse.json({
      message: "Statut de la campagne modifié avec succès",
      campagne: updatedCampagne,
      prestatairesLiberes,
    });

  } catch (error) {
    return handleApiError(error);
  }
}