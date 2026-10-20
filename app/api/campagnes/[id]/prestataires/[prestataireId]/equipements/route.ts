import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireCampagneEcriture } from "@/lib/middleware/authMiddleware";
import { ROLES } from "@/lib/permissions";
import { equitrackEquipementAssignSchema } from "@/lib/validation/equitrackSchemas";
import { validateData } from "@/lib/validation/schemas";
import { handleApiError, AppError } from "@/lib/utils/errorHandler";
import { createEquitrackLoan } from "@/lib/integrations/equitrackClient";

// POST /api/campagnes/[id]/prestataires/[prestataireId]/equipements - Attribuer un ou plusieurs
// équipements EquiTrack à cette affectation prestataire/campagne.
export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string; prestataireId: string }> }
) {
  try {
    const { id, prestataireId } = await params;
    const authCheck = await requireCampagneEcriture(request, id, ROLES.prestataires.ecriture);
    if (!authCheck.ok) return authCheck.response;
    const body = await request.json();

    const validation = validateData(equitrackEquipementAssignSchema, body);
    if (!validation.success) {
      throw new AppError(validation.error, 400);
    }
    const { equipment_ids, checkout_notes } = validation.data as { equipment_ids: string[]; checkout_notes?: string | null };

    const affectation = await prisma.prestataireCampagne.findUnique({
      where: { id_campagne_id_prestataire: { id_campagne: id, id_prestataire: prestataireId } },
      include: {
        campagne: { select: { nom_campagne: true, date_fin: true, service: { select: { id_service: true, nom: true } } } },
        prestataire: { select: { nom: true, prenom: true } }
      }
    });

    if (!affectation) {
      throw new AppError("Cette affectation n'existe pas", 404);
    }
    if (!affectation.campagne.service?.id_service) {
      throw new AppError("Cette campagne n'a pas de service associé", 400);
    }

    const now = new Date();

    // 1. Attribution auprès d'EquiTrack AVANT toute écriture locale — EquiTrack reste la source de
    // vérité sur la disponibilité de l'équipement (même règle "remote-first" que pour l'intégration
    // Proforma : on ne trace localement que ce qui a réellement été accepté côté externe).
    const loan = await createEquitrackLoan({
      campagne_id: id,
      campagne_nom: affectation.campagne.nom_campagne,
      prestataire_id: prestataireId,
      prestataire_nom: `${affectation.prestataire.nom} ${affectation.prestataire.prenom}`.trim(),
      service_id: affectation.campagne.service.id_service,
      checkout_date: now.toISOString().slice(0, 10),
      checkout_time: now.toISOString().slice(11, 19),
      expected_return_date: affectation.campagne.date_fin ? new Date(affectation.campagne.date_fin).toISOString().slice(0, 10) : null,
      checkout_notes: checkout_notes || null,
      equipment_ids,
    });

    // 2. Trace locale, une ligne par équipement effectivement attribué par EquiTrack.
    const equipements = await prisma.prestataireCampagneEquipement.createMany({
      data: loan.items.map(item => {
        const nom = item.equipment?.category?.code && item.equipment?.display_number
          ? `${item.equipment.category.code}-${item.equipment.display_number}`
          : item.equipment?.display_number || item.equipment_id;
        return {
          id_campagne: id,
          id_prestataire: prestataireId,
          equitrack_equipment_id: item.equipment_id,
          equitrack_equipment_nom: nom,
          equitrack_loan_id: loan.id,
        };
      })
    });

    return NextResponse.json({
      message: `${equipements.count} équipement(s) attribué(s) avec succès`,
      count: equipements.count
    }, { status: 201 });

  } catch (error) {
    return handleApiError(error);
  }
}
