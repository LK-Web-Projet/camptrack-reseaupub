import { NextRequest, NextResponse } from "next/server";
import { confirmUninstallationSerie, planUninstallationSerie } from "@/lib/business/uninstallation";
import { AppError } from "@/lib/utils/errorHandler";
import { requireRoles, requireCampagneEcriture } from "@/lib/middleware/authMiddleware";
import { ROLES } from "@/lib/permissions";
import { z } from "zod";

// Fin de mission d'un prestataire sur plusieurs campagnes d'une même série (origine + renouvellements),
// en une seule fois. Voir confirmUninstallationSerie (décision du 2026-12-07).
const schema = z.object({
    id_campagne: z.string().min(1, "ID Campagne requis"), // n'importe quelle campagne de la série
    id_prestataire: z.string().min(1, "ID Prestataire requis"),
    // Campagnes affichées à l'écran et confirmées par l'utilisateur : rien d'autre n'est touché.
    ids_campagnes: z.array(z.string().min(1)).min(1, "Au moins une campagne").max(100),
    mode: z.enum(["STANDARD", "REASSIGNATION"]).optional().default("STANDARD"),
});

const erreur = (message: string, status: number) => NextResponse.json({ message, error: message }, { status });

export async function POST(req: NextRequest) {
    try {
        const authCheck = await requireRoles(req, ROLES.desinstallation.ecriture);
        if (!authCheck.ok) return authCheck.response;

        const validation = schema.safeParse(await req.json().catch(() => null));
        if (!validation.success) {
            return NextResponse.json(
                { message: "Données invalides", error: "Données invalides", errors: validation.error.issues },
                { status: 400 }
            );
        }
        const { id_campagne, id_prestataire, ids_campagnes, mode } = validation.data;

        // Superviseur (rôle restreint) : chaque campagne touchée doit être une des siennes.
        const plan = await planUninstallationSerie(id_campagne, id_prestataire, ids_campagnes);
        for (const a of plan.aDesinstaller) {
            const acces = await requireCampagneEcriture(req, a.id_campagne, ROLES.desinstallation.ecriture);
            if (!acces.ok) return acces.response;
        }

        const result = await confirmUninstallationSerie(id_campagne, id_prestataire, ids_campagnes, mode);
        const n = result.campagnesDesinstallees.length;

        return NextResponse.json(
            {
                message: `Fin de mission enregistrée sur ${n} campagne${n > 1 ? "s" : ""}` + (
                    result.paiement
                        ? " — paiement de désinstallation généré"
                        : result.paiementDejaFaitSurLaSerie
                            ? " — paiement déjà créé sur une autre campagne de la série"
                            : ""
                ),
                data: result,
            },
            { status: 200 }
        );
    } catch (error) {
        if (error instanceof AppError) return erreur(error.message, error.statusCode);
        console.error("Erreur lors de la désinstallation sur la série:", error);
        return erreur("Une erreur interne est survenue", 500);
    }
}
