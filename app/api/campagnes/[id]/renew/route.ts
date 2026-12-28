import { NextRequest, NextResponse } from "next/server";
import { requireRoles, requireCampagneEcriture } from "@/lib/middleware/authMiddleware";
import { ROLES } from "@/lib/permissions";
import { handleApiError, AppError } from "@/lib/utils/errorHandler";
import { renewCampaign } from "@/lib/business/renewal";
import { prisma } from "@/lib/prisma";
import { reconcilierSansBloquer } from "@/lib/business/cumulRoles";
import { genererPaiementSuperviseurCampagne, actualiserCumulSuperviseur, tarifJournalierEffectif } from "@/lib/business/paiementSuperviseur";
import { z } from "zod";

// Schéma de validation pour le renouvellement
const renewSchema = z.object({
    date_debut: z.string().datetime(),
    date_fin: z.string().datetime(),
    prestataire_ids: z.array(z.string()).optional()
}).refine(data => new Date(data.date_fin) > new Date(data.date_debut), {
    message: "La date de fin doit être après la date de début"
});

/**
 * POST /api/campagnes/[id]/renew
 * Renouvelle une campagne terminée ou en cours (admin ou superviseur de la campagne)
 */
export async function POST(
    request: NextRequest,
    { params }: { params: Promise<{ id: string }> }
) {
    try {
        const { id } = await params;
        const authCheck = await requireCampagneEcriture(request, id, ROLES.campagnes.renouvellement);
        if (!authCheck.ok) return authCheck.response;

        const body = await request.json();

        // Validation des données
        const validation = renewSchema.safeParse(body);
        if (!validation.success) {
            throw new AppError(
                `Validation échouée: ${validation.error.issues.map((e: { message: string }) => e.message).join(", ")}`,
                400
            );
        }

        const { date_debut, date_fin, prestataire_ids } = validation.data;

        // Appeler la logique métier
        const result = await renewCampaign({
            id_campagne: id,
            date_debut: new Date(date_debut),
            date_fin: new Date(date_fin),
            prestataire_ids
        });

        // Si la campagne a un superviseur assigné, générer son paiement pour la nouvelle période
        const supId = result.nouvelle_campagne?.id_superviseur;
        if (supId) {
            try {
                const [serviceForTarif, superviseurForTarif] = await Promise.all([
                    prisma.service.findUnique({
                        where: { id_service: result.nouvelle_campagne.id_service },
                        select: { tarif_journalier_superviseur: true }
                    }),
                    prisma.user.findUnique({ where: { id_user: supId }, select: { tarif_journalier: true } }),
                ]);
                await genererPaiementSuperviseurCampagne(
                    prisma,
                    result.nouvelle_campagne.id_campagne,
                    supId,
                    new Date(date_debut),
                    new Date(date_fin),
                    // Tarif personnel du superviseur s'il en a un, sinon celui du service
                    tarifJournalierEffectif(superviseurForTarif?.tarif_journalier, serviceForTarif?.tarif_journalier_superviseur)
                );
                // Montant au niveau des jours acquis (la période prévue reste sur le paiement)
                await actualiserCumulSuperviseur(prisma, { idCampagne: result.nouvelle_campagne.id_campagne });
            } catch (err) {
                console.error("Erreur génération paiement superviseur renouvellement:", err);
            }
            await reconcilierSansBloquer(prisma, result.nouvelle_campagne.id_campagne);
        }

        return NextResponse.json({
            message: "Campagne renouvelée avec succès",
            data: {
                nouvelle_campagne: result.nouvelle_campagne,
                nb_prestataires_affectes: result.nb_prestataires_affectes,
                prestataires_non_disponibles: result.prestataires_non_disponibles
            }
        }, { status: 201 });

    } catch (error) {
        return handleApiError(error);
    }
}
