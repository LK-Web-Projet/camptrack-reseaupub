import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireCampagneLecture } from "@/lib/middleware/authMiddleware";
import { ROLES } from "@/lib/permissions";
import { handleApiError } from "@/lib/utils/errorHandler";
import { normaliserSaisie } from "@/lib/fiche-suivi";
import { SELECTION_FICHE_GLOBALE, verifierCampagneOrigineSansVehicule } from "@/lib/business/rapportCampagneGlobal";

export const dynamic = "force-dynamic";

/**
 * PUT /api/campagnes/[id]/fiche-suivi-globale
 * Enregistre la fiche de suivi du rapport GLOBAL (campagne d'origine + renouvellements), juste avant
 * sa génération. Distincte de la fiche de chaque période (/fiche-suivi). Même droit que le rapport.
 */
export async function PUT(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
    try {
        const { id } = await params;
        const authCheck = await requireCampagneLecture(request, id, ROLES.statistiques.lecture);
        if (!authCheck.ok) return authCheck.response;

        await verifierCampagneOrigineSansVehicule(id);

        const donnees = { ...normaliserSaisie(await request.json().catch(() => null)), id_utilisateur: authCheck.user?.id_user ?? null };
        const fiche = await prisma.ficheSuiviGlobale.upsert({
            where: { id_campagne: id },
            create: { id_campagne: id, ...donnees },
            update: donnees,
            select: SELECTION_FICHE_GLOBALE,
        });
        return NextResponse.json({ fiche });
    } catch (error) {
        return handleApiError(error);
    }
}
