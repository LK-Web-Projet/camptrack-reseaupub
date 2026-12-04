import { NextRequest, NextResponse } from "next/server";
import { confirmUninstallation } from "@/lib/business/uninstallation";
import { AppError } from "@/lib/utils/errorHandler";
import { requireRoles, requireCampagneEcriture } from "@/lib/middleware/authMiddleware";
import { ROLES } from "@/lib/permissions";
import { z } from "zod";

const uninstallationSchema = z.object({
    id_campagne: z.string().min(1, "ID Campagne requis"),
    id_prestataire: z.string().min(1, "ID Prestataire requis"),
    mode: z.enum(["STANDARD", "REASSIGNATION"]).optional().default("STANDARD")
});

export async function POST(req: NextRequest) {
    try {
        const authCheck = await requireRoles(req, ROLES.desinstallation.ecriture);
        if (!authCheck.ok) return authCheck.response;

        const body = await req.json();
        const validation = uninstallationSchema.safeParse(body);

        if (!validation.success) {
            return NextResponse.json(
                { message: "Données invalides", errors: validation.error.issues },
                { status: 400 }
            );
        }

        const { id_campagne, id_prestataire, mode } = validation.data;

        // Superviseur (rôle restreint) : seulement sur la campagne qu'il supervise
        const accesCampagne = await requireCampagneEcriture(req, id_campagne, ROLES.desinstallation.ecriture);
        if (!accesCampagne.ok) return accesCampagne.response;

        const result = await confirmUninstallation(id_campagne, id_prestataire, mode);

        return NextResponse.json(
            {
                message: result.paiement
                    ? "Désinstallation confirmée et paiement généré"
                    : result.paiementDejaFaitSurLaSerie
                        ? "Désinstallation confirmée — paiement déjà créé sur une autre campagne de la même série"
                        : "Désinstallation confirmée",
                data: result
            },
            { status: 200 }
        );

    } catch (error) {
        if (error instanceof AppError) {
            return NextResponse.json(
                { message: error.message },
                { status: error.statusCode }
            );
        }
        console.error("Erreur lors de la confirmation de désinstallation:", error);
        return NextResponse.json(
            { message: "Une erreur interne est survenue" },
            { status: 500 }
        );
    }
}
