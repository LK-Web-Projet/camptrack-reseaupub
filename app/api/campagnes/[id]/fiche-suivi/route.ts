import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireCampagneLecture } from "@/lib/middleware/authMiddleware";
import { ROLES } from "@/lib/permissions";
import { handleApiError, AppError } from "@/lib/utils/errorHandler";
import { normaliserSaisie } from "@/lib/fiche-suivi";

export const dynamic = "force-dynamic";

const selection = {
    heure_debut: true,
    heure_fin: true,
    itineraire: true,
    materiel: true,
    etat_avant: true,
    etat_apres: true,
    flux: true,
    visibilite: true,
    reaction_public: true,
    incidents: true,
    recommandations: true,
    retards: true,
    commentaire: true,
    updated_at: true,
    utilisateur: { select: { nom: true, prenom: true } },
} as const;

/**
 * GET /api/campagnes/[id]/fiche-suivi
 * Fiche de suivi terrain enregistrée pour la campagne (null si jamais remplie).
 * Même droit que la génération du rapport client.
 */
export async function GET(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
    try {
        const { id } = await params;
        const authCheck = await requireCampagneLecture(request, id, ROLES.statistiques.lecture);
        if (!authCheck.ok) return authCheck.response;

        const fiche = await prisma.ficheSuiviCampagne.findUnique({ where: { id_campagne: id }, select: selection });
        return NextResponse.json({ fiche });
    } catch (error) {
        return handleApiError(error);
    }
}

/**
 * PUT /api/campagnes/[id]/fiche-suivi
 * Enregistre (crée ou remplace) la fiche, juste avant la génération du rapport client.
 * Ouvert à ceux qui peuvent générer le rapport : c'est eux qui la remplissent.
 */
export async function PUT(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
    try {
        const { id } = await params;
        const authCheck = await requireCampagneLecture(request, id, ROLES.statistiques.lecture);
        if (!authCheck.ok) return authCheck.response;

        const campagne = await prisma.campagne.findUnique({ where: { id_campagne: id }, select: { id_campagne: true } });
        if (!campagne) throw new AppError("Campagne non trouvée", 404);

        const donnees = { ...normaliserSaisie(await request.json().catch(() => null)), id_utilisateur: authCheck.user?.id_user ?? null };
        const fiche = await prisma.ficheSuiviCampagne.upsert({
            where: { id_campagne: id },
            create: { id_campagne: id, ...donnees },
            update: donnees,
            select: selection,
        });
        return NextResponse.json({ fiche });
    } catch (error) {
        return handleApiError(error);
    }
}
