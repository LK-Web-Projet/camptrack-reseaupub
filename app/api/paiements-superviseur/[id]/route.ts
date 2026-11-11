import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAuth, requireRoles } from "@/lib/middleware/authMiddleware";
import { ROLES } from "@/lib/permissions";
import { getUserPermissionContext } from "@/lib/rbac/service";
import { handleApiError, AppError } from "@/lib/utils/errorHandler";
import { StatutPaiement, UserType } from "@prisma/client";

// GET /api/paiements-superviseur/[id]
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const authResult = await requireAuth(request);
    if (!authResult.ok || !authResult.user) return authResult.response!;

    const { id } = await params;
    const user = authResult.user;
    const permCtx = await getUserPermissionContext(user.id_user);

    const isPaiementManager = permCtx.isAdmin || permCtx.hasPermission("paiements.lecture");
    const isSupervisor = user.type_user === UserType.SUPERVISEUR_CAMPAGNE;

    if (!isPaiementManager && !isSupervisor) {
      return NextResponse.json(
        { error: "Accès refusé - Rôle ou permissions insuffisants" },
        { status: 403 }
      );
    }

    const paiement = await prisma.paiementSuperviseur.findUnique({
      where: { id_paiement_superviseur: id },
      include: {
        superviseur: {
          select: {
            id_user: true,
            nom: true,
            prenom: true,
            email: true,
            contact: true,
          },
        },
        campagne: {
          select: {
            id_campagne: true,
            nom_campagne: true,
            date_debut: true,
            date_fin: true,
            status: true,
            service: {
              select: {
                id_service: true,
                nom: true,
                tarif_journalier_superviseur: true,
              },
            },
            client: {
              select: {
                id_client: true,
                nom: true,
                prenom: true,
                entreprise: true,
              },
            },
          },
        },
        facture: true,
      },
    });

    if (!paiement) {
      throw new AppError("Paiement superviseur introuvable", 404);
    }

    // Le superviseur ne peut voir que son propre paiement
    if (!isPaiementManager && isSupervisor && paiement.id_superviseur !== user.id_user) {
      return NextResponse.json(
        { error: "Accès refusé - Ce paiement ne vous appartient pas" },
        { status: 403 }
      );
    }

    return NextResponse.json({ paiement });
  } catch (error) {
    return handleApiError(error);
  }
}

// PATCH /api/paiements-superviseur/[id] - Mettre à jour statut/date paiement
export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const authCheck = await requireRoles(request, ROLES.paiements.ecriture);
    if (!authCheck.ok) return authCheck.response;

    const { id } = await params;
    const body = await request.json();

    const existing = await prisma.paiementSuperviseur.findUnique({
      where: { id_paiement_superviseur: id },
    });

    if (!existing) {
      throw new AppError("Paiement superviseur introuvable", 404);
    }

    const dataToUpdate: Record<string, unknown> = {};

    if (body.statut !== undefined) {
      if (!Object.values(StatutPaiement).includes(body.statut)) {
        throw new AppError("Statut de paiement invalide", 400);
      }
      dataToUpdate.statut = body.statut;
      dataToUpdate.statut_paiement = body.statut === StatutPaiement.PAYE;

      if (body.statut === StatutPaiement.PAYE && !body.date_paiement && !existing.date_paiement) {
        dataToUpdate.date_paiement = new Date();
      }
    }

    if (body.date_paiement !== undefined) {
      dataToUpdate.date_paiement = body.date_paiement ? new Date(body.date_paiement) : null;
    }

    if (body.description !== undefined) {
      dataToUpdate.description = body.description;
    }

    const updated = await prisma.paiementSuperviseur.update({
      where: { id_paiement_superviseur: id },
      data: dataToUpdate,
      include: {
        superviseur: {
          select: {
            id_user: true,
            nom: true,
            prenom: true,
            email: true,
          },
        },
        campagne: {
          select: {
            id_campagne: true,
            nom_campagne: true,
          },
        },
        facture: true,
      },
    });

    return NextResponse.json({
      message: "Paiement superviseur mis à jour avec succès",
      paiement: updated,
    });
  } catch (error) {
    return handleApiError(error);
  }
}

