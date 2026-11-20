import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireCampagneEcriture, requireCampagneLecture } from "@/lib/middleware/authMiddleware";
import { ROLES } from "@/lib/permissions";
import { couvreService } from "@/lib/business/servicesPrestataire";
import { handleApiError, AppError } from "@/lib/utils/errorHandler";

// Helper utilitaire pour calculer la date de fin d'une affectation en fonction de la période de la campagne
export function computeAssignmentEndDate(campagneDateDebut?: Date | string | null, campagneDateFin?: Date | string | null, nowDate?: Date): string | null {
    // Si les dates de campagne sont manquantes, retourner la date de fin fournie (ou null)
    if (!campagneDateDebut || !campagneDateFin) {
        return campagneDateFin ? new Date(campagneDateFin).toISOString() : null;
    }

    const now = nowDate ? new Date(nowDate) : new Date();
    try {
        const msPerDay = 24 * 60 * 60 * 1000;
        const start = new Date(campagneDateDebut);
        const end = new Date(campagneDateFin);
        // Normaliser à minuit pour éviter problèmes d'heures
        start.setHours(0, 0, 0, 0);
        end.setHours(0, 0, 0, 0);
        const diffDays = Math.round((end.getTime() - start.getTime()) / msPerDay) + 1; // inclusif
        if (!isNaN(diffDays) && diffDays > 0) {
            const calculatedEnd = new Date(now);
            calculatedEnd.setDate(calculatedEnd.getDate() + diffDays);
            return calculatedEnd.toISOString();
        }
    } catch (e) {
        // En cas d'erreur, retomber sur la date de fin de campagne
    }

    return campagneDateFin ? new Date(campagneDateFin).toISOString() : null;
}

// GET /api/campagnes/[id]/prestataires - Lister les prestataires d'une campagne
export async function GET(
    request: NextRequest,
    { params }: { params: Promise<{ id: string }> }
) {
    try {
        const { id } = await params;
        const authCheck = await requireCampagneLecture(request, id, ROLES.campagnes.lecture);
        if (!authCheck.ok) return authCheck.response;

        const campagneId = id;

        // Vérifier que la campagne existe
        const campagne = await prisma.campagne.findUnique({
            where: { id_campagne: campagneId },
            select: {
                id_campagne: true,
                nom_campagne: true,
                nbr_prestataire: true
            }
        });

        if (!campagne) {
            throw new AppError("Campagne non trouvée", 404);
        }

        const affectations = await prisma.prestataireCampagne.findMany({
            where: { id_campagne: campagneId },
            select: {
                prestataire: {
                    select: {
                        id_prestataire: true,
                        nom: true,
                        prenom: true,
                        contact: true,
                        disponible: true,
                        type_panneau: true,
                        marque: true,
                        modele: true,
                        plaque: true,
                        couleur: true,
                        id_verification: true,
                        service: {
                            select: {
                                nom: true
                            }
                        }
                    }
                },
                date_creation: true,
                date_fin: true,
                status: true,
                image_affiche: true,
                paiement: {
                    select: {
                        paiement_base: true,
                        paiement_final: true,
                        statut_paiement: true
                    }
                }
            },
            orderBy: { date_creation: 'desc' }
        });

        return NextResponse.json({
            campagne: {
                id_campagne: campagne.id_campagne,
                nom_campagne: campagne.nom_campagne,
                nbr_prestataire: campagne.nbr_prestataire,
                // Ajout du comptage des affectations actives
                affectations_actuelles: affectations.filter(a => a.status === "ACTIF").length
            },
            affectations
        });

    } catch (error) {
        return handleApiError(error);
    }
}

// POST /api/campagnes/[id]/prestataires - Ajouter un ou plusieurs prestataires à une campagne
export async function POST(
    request: NextRequest,
    { params }: { params: Promise<{ id: string }> }
) {
    try {
        const { id } = await params;
        const authCheck = await requireCampagneEcriture(request, id, ROLES.prestataires.ecriture);
        if (!authCheck.ok) return authCheck.response;
        const campagneId = id;

        const body = await request.json();

        // Support single or multiple IDs
        let prestataireIds: string[] = [];
        if (body.id_prestataires && Array.isArray(body.id_prestataires)) {
            prestataireIds = body.id_prestataires;
        } else if (body.id_prestataire) {
            prestataireIds = [body.id_prestataire];
        }

        if (prestataireIds.length === 0) {
            throw new AppError("Aucun prestataire sélectionné", 400);
        }

        // Remove duplicates
        prestataireIds = Array.from(new Set(prestataireIds));

        // 1. Vérifier la campagne
        const campagne = await prisma.campagne.findUnique({
            where: { id_campagne: campagneId },
            select: {
                nbr_prestataire: true,
                id_campagne: true,
                id_service: true,
                nom_campagne: true,
                status: true
            }
        });

        if (!campagne) {
            throw new AppError("Campagne non trouvée", 404);
        }

        if (campagne.status === 'TERMINEE' || campagne.status === 'ANNULEE') {
            throw new AppError(
                `Impossible d'affecter des prestataires à une campagne ${campagne.status.toLowerCase()}`,
                400
            );
        }

        // 2. Récupérer tous les prestataires demandés
        const prestataires = await prisma.prestataire.findMany({
            where: {
                id_prestataire: { in: prestataireIds }
            },
            include: {
                service: true,
                services_secondaires: { select: { id_service: true } }
            }
        });

        // Vérifier que tous les IDs existent
        if (prestataires.length !== prestataireIds.length) {
            throw new AppError("Certains prestataires demandés sont introuvables", 404);
        }

        // 3. Validations par prestataire
        const errors: string[] = [];
        const prestatairesToAssign: string[] = [];

        for (const p of prestataires) {
            // Service : principal ou secondaire
            if (!couvreService(p, campagne.id_service)) {
                errors.push(`Prestataire ${p.nom} ${p.prenom}: ne couvre pas le service de la campagne (ni en principal, ni en secondaire)`);
                continue;
            }

            prestatairesToAssign.push(p.id_prestataire);
        }

        if (errors.length > 0) {
            // Si on veut être strict (tout ou rien), on rejette. 
            // Ici on rejette si UN SEUL est invalide pour garder la cohérence simple.
            throw new AppError(`Validation échouée:\n${errors.join('\n')}`, 400);
        }

        // 4-7. Transaction atomique : vérifications + insertion
        // Les checks de doublon et de capacité sont réalisés DANS la transaction
        // pour éviter toute race condition entre deux requêtes simultanées.
        const { created, warnings } = await prisma.$transaction(async (tx) => {
            // Vérifier les affectations existantes (déjà dans CETTE campagne)
            const existingInCampaign = await tx.prestataireCampagne.findMany({
                where: {
                    id_campagne: campagneId,
                    id_prestataire: { in: prestatairesToAssign }
                }
            });

            if (existingInCampaign.length > 0) {
                throw new AppError("Certains prestataires sont déjà affectés à cette campagne", 409);
            }

            // Récupérer toutes les affectations des prestataires concernés dans d'autres campagnes
            const otherAssignments = await tx.prestataireCampagne.findMany({
                where: {
                    id_prestataire: { in: prestatairesToAssign },
                    id_campagne: { not: campagneId }
                },
                include: { prestataire: true, campagne: true }
            });

            // 1. Si le prestataire a un statut ACTIF dans la relation, on lève une erreur (mission active)
            const activeAssignments = otherAssignments.filter(a => a.status === 'ACTIF');
            if (activeAssignments.length > 0) {
                const details = activeAssignments.map(a => `${a.prestataire.nom} ${a.prestataire.prenom} (${a.campagne.nom_campagne})`).join(', ');
                throw new AppError(`Certains prestataires sont déjà sur une mission active : ${details}`, 409);
            }

            // 2. Dans le cas contraire (relation inactive/terminée/annulée ou non disponible), on met un avertissement et on assigne
            const warnings: string[] = [];

            // Avertissement pour les prestataires non disponibles dans la table prestataire
            prestataires.forEach(p => {
                if (!p.disponible) {
                    warnings.push(`Le prestataire ${p.nom} ${p.prenom} est marqué comme non disponible mais assigner a une campagne cours.`);
                }
            });

            const inactiveAssignments = otherAssignments.filter(a => a.status !== 'ACTIF');
            if (inactiveAssignments.length > 0) {
                inactiveAssignments.forEach(a => {
                    const statusStr = a.status ? a.status.toLowerCase() : 'indéfini';
                    warnings.push(`Le prestataire ${a.prestataire.nom} ${a.prestataire.prenom} a déjà une mission ${statusStr} dans la campagne "${a.campagne.nom_campagne}".`);
                });
            }

            // Vérifier la capacité de la campagne
            const campagneWithDates = await tx.campagne.findUnique({
                where: { id_campagne: campagneId },
                select: { date_debut: true, date_fin: true, nbr_prestataire: true }
            });

            if (!campagneWithDates) {
                throw new Error("Campagne introuvable");
            }

            if (campagneWithDates.nbr_prestataire !== null) {
                const currentCount = await tx.prestataireCampagne.count({
                    where: { id_campagne: campagneId, status: "ACTIF" }
                });

                if (currentCount + prestatairesToAssign.length > campagneWithDates.nbr_prestataire) {
                    throw new AppError(
                        `Capacité insuffisante. Places restantes : ${campagneWithDates.nbr_prestataire - currentCount}. Demandées : ${prestatairesToAssign.length}`,
                        400
                    );
                }
            }

            const dateCreationIso = new Date().toISOString();
            // Calculer la date de fin en se basant sur la durée de la campagne (inclusif)
            const dateFinPrestataire = computeAssignmentEndDate((campagneWithDates as any).date_debut, (campagneWithDates as any).date_fin, new Date()) ?? campagneWithDates.date_fin;

            const created = await tx.prestataireCampagne.createMany({
                data: prestatairesToAssign.map(pid => ({
                    id_campagne: campagneId,
                    id_prestataire: pid,
                    status: "ACTIF",
                    date_creation: dateCreationIso,
                    date_fin: dateFinPrestataire
                }))
            });

            await tx.prestataire.updateMany({
                where: { id_prestataire: { in: prestatairesToAssign } },
                data: { disponible: false }
            });

            return { created, warnings };
        });

        return NextResponse.json({
            message: `${created.count} prestataire(s) affecté(s) avec succès`,
            count: created.count,
            warnings: warnings.length > 0 ? warnings : undefined
        }, { status: 201 });

    } catch (error) {
        return handleApiError(error);
    }
}