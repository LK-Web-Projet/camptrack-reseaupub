import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireCampagneLecture } from "@/lib/middleware/authMiddleware";
import { ROLES } from "@/lib/permissions";
import { handleApiError, AppError } from "@/lib/utils/errorHandler";
import { toItinerairePdfSafe } from "@/lib/utils/itineraireFormat";

// Heures stockées en DateTime dont l'heure UTC porte la valeur saisie (voir lib/utils/plageHoraire).
const minutesUTC = (d: Date) => d.getUTCHours() * 60 + d.getUTCMinutes();
const fmtMinutes = (m: number) => `${String(Math.floor(m / 60)).padStart(2, "0")}h${String(m % 60).padStart(2, "0")}`;
const sansDoublon = (valeurs: (string | null | undefined)[]) => {
    const vus = new Map<string, string>();
    for (const v of valeurs) {
        const t = v?.trim();
        if (t && !vus.has(t.toLowerCase())) vus.set(t.toLowerCase(), t);
    }
    return [...vus.values()];
};

export const dynamic = "force-dynamic";

/**
 * GET /api/rapports/campagne/[id]
 * Retourne les données agrégées d'une campagne pour la génération du rapport PDF client.
 */
export async function GET(
    request: NextRequest,
    { params }: { params: Promise<{ id: string }> }
) {
    try {
        const { id } = await params;
        const authCheck = await requireCampagneLecture(request, id, ROLES.statistiques.lecture);
        if (!authCheck.ok) return authCheck.response;

        // Construire l'URL de base pour les images (react-pdf nécessite des URLs absolues)
        const protocol = request.headers.get("x-forwarded-proto") || "http";
        const host = request.headers.get("x-forwarded-host") || request.headers.get("host") || "localhost:3000";
        const baseUrl = `${protocol}://${host}`;

        const campagne = await prisma.campagne.findUnique({
            where: { id_campagne: id },
            select: {
                id_campagne: true,
                nom_campagne: true,
                description: true,
                objectif: true,
                quantite_service: true,
                nbr_prestataire: true,
                type_campagne: true,
                date_debut: true,
                date_fin: true,
                status: true,
                date_creation: true,
                image_couverture: true,
                client: {
                    select: {
                        id_client: true,
                        nom: true,
                        prenom: true,
                        entreprise: true,
                        domaine_entreprise: true,
                        contact: true,
                        mail: true,
                        type_client: true,
                    },
                },
                lieu: { select: { nom: true, ville: true } },
                service: { select: { nom: true, description: true, image_couverture: true, necessite_vehicule: true } },
                gestionnaire: { select: { nom: true, prenom: true, email: true } },
                superviseur: { select: { nom: true, prenom: true, email: true, contact: true } },
                affectations: {
                    select: {
                        date_creation: true,
                        date_fin: true,
                        status: true,
                        image_affiche: true,
                        equipements: { select: { equitrack_equipment_nom: true, return_condition: true } },
                        prestataire: {
                            select: {
                                id_prestataire: true,
                                nom: true,
                                prenom: true,
                                contact: true,
                                id_verification: true,
                                type_panneau: true,
                                plaque: true,
                                couleur: true,
                                marque: true,
                                modele: true,
                                score: true,
                                service: { select: { nom: true } },
                            },
                        },
                        paiement: {
                            select: {
                                id_paiement: true,
                                paiement_base: true,
                                paiement_final: true,
                                sanction_montant: true,
                                statut: true,
                                date_paiement: true,
                                type: true,
                                transactions: {
                                    select: { montant: true, date_transaction: true, moyen_paiement: true },
                                },
                            },
                        },
                    },
                    orderBy: { date_creation: "asc" },
                },
                _count: { select: { affectations: true, fichiers: true, dommages: true } },
            },
        });

        if (!campagne) throw new AppError("Campagne non trouvée", 404);

        const absolue = (url: string) =>
            url.startsWith("http") || url.startsWith("data:") ? url : `${baseUrl}${url.startsWith("/") ? "" : "/"}${url}`;
        const necessiteVehicule = campagne.service?.necessite_vehicule ?? true;

        // Fiche de suivi terrain : uniquement pour le format sans véhicule (requêtes en plus inutiles sinon).
        // Ce que la plateforme ne connaît pas est saisi dans le formulaire de génération (`saisie`, enregistré
        // en base) ; un champ laissé vide reste une ligne à compléter à la main dans le PDF.
        let fiche = null;
        if (!necessiteVehicule) {
            const [rapports, nbPhotosTerrain, nbVideos, saisie] = await Promise.all([
                prisma.rapports_journaliers.findMany({
                    where: { id_campagne: id },
                    select: {
                        heure_debut: true,
                        heure_fin: true,
                        itineraire: true,
                        itineraire_lieux: { select: { ordre: true, lieu: { select: { nom: true } } }, orderBy: { ordre: "asc" } },
                        rapport_journalier_arrets: { select: { lieu_nom: true, urls: true } },
                    },
                    orderBy: { date_rapport: "asc" },
                }),
                prisma.photoTerrain.count({ where: { id_campagne: id } }),
                prisma.video.count({ where: { id_campagne: id, statut_upload: "TERMINE" } }),
                // Saisie faite lors d'une génération précédente (pré-remplit le formulaire)
                prisma.ficheSuiviCampagne.findUnique({
                    where: { id_campagne: id },
                    select: {
                        heure_debut: true, heure_fin: true, itineraire: true, materiel: true,
                        etat_avant: true, etat_apres: true, flux: true, visibilite: true,
                        reaction_public: true, incidents: true, recommandations: true,
                        retards: true, commentaire: true, updated_at: true,
                        utilisateur: { select: { nom: true, prenom: true } },
                    },
                }),
            ]);

            const debuts = rapports.map((r) => r.heure_debut).filter((d): d is Date => !!d).map(minutesUTC);
            const fins = rapports.map((r) => r.heure_fin).filter((d): d is Date => !!d).map(minutesUTC);
            const arrets = rapports.flatMap((r) => r.rapport_journalier_arrets);
            const affectationsRealisees = campagne.affectations.filter((a) => a.status !== "ANNULE");
            const equipements = affectationsRealisees.flatMap((a) => a.equipements);

            fiche = {
                client:
                    campagne.client?.entreprise ||
                    [campagne.client?.nom, campagne.client?.prenom].filter(Boolean).join(" ") ||
                    null,
                lieux: sansDoublon([
                    campagne.lieu ? [campagne.lieu.nom, campagne.lieu.ville].filter(Boolean).join(", ") : null,
                    ...rapports.flatMap((r) => r.itineraire_lieux.map((l) => l.lieu.nom)),
                    ...arrets.map((a) => a.lieu_nom),
                ]),
                // Plus tôt / plus tard sur l'ensemble des jours (campagne sur une journée : ses heures exactes)
                heureDebut: debuts.length ? fmtMinutes(Math.min(...debuts)) : null,
                heureFin: fins.length ? fmtMinutes(Math.max(...fins)) : null,
                superviseur: campagne.superviseur
                    ? {
                          nom: [campagne.superviseur.prenom, campagne.superviseur.nom].filter(Boolean).join(" "),
                          contact: campagne.superviseur.contact || null,
                      }
                    : null,
                nbAgents: affectationsRealisees.length,
                materiel: sansDoublon(equipements.map((e) => e.equitrack_equipment_nom)),
                etatApres: sansDoublon(equipements.map((e) => e.return_condition)),
                quantite: campagne.quantite_service ?? null,
                itineraires: sansDoublon(rapports.map((r) => (r.itineraire ? toItinerairePdfSafe(r.itineraire) : null))),
                photos:
                    affectationsRealisees.some((a) => !!a.image_affiche) ||
                    nbPhotosTerrain > 0 ||
                    arrets.some((a) => Array.isArray(a.urls) && a.urls.length > 0),
                videos: nbVideos > 0,
                saisie,
            };
        }

        const affectations = campagne.affectations ?? [];
        const totalPrestataires = affectations.length;

        const budgetTotal = affectations.reduce((sum, a) => sum + (a.paiement?.[0]?.paiement_final ?? 0), 0);
        const totalPaye = affectations.reduce((sum, a) => {
            const txTotal = a.paiement?.[0]?.transactions?.reduce((s, t) => s + t.montant, 0) ?? 0;
            return sum + txTotal;
        }, 0);
        const totalPenalites = affectations.reduce((sum, a) => sum + (a.paiement?.[0]?.sanction_montant ?? 0), 0);

        const dateDebut = campagne.date_debut ? new Date(campagne.date_debut) : null;
        const dateFin = campagne.date_fin ? new Date(campagne.date_fin) : null;
        const dureejours =
            dateDebut && dateFin
                ? Math.ceil((dateFin.getTime() - dateDebut.getTime()) / (1000 * 60 * 60 * 24))
                : null;

        // Preuves visuelles : uniquement la photo finale après affichage de chaque affectation.
        // Les photos du dossier du prestataire (photo du prestataire / du véhicule) ne sont PAS des
        // preuves d'affichage et ne doivent pas apparaître dans le rapport client.
        // Les URLs sont converties en absolues pour react-pdf
        const visualEvidence: Array<{ url: string; caption: string; date: string | null; prestataire: string; plaque: string | null }> = [];
        for (const a of affectations) {
            const nomComplet = `${a.prestataire.prenom || ""} ${a.prestataire.nom || ""}`.trim();
            const numPlaque = a.prestataire.plaque || null;
            if (a.image_affiche) {
                const url = a.image_affiche.startsWith("http")
                    ? a.image_affiche
                    : `${baseUrl}${a.image_affiche.startsWith("/") ? "" : "/"}${a.image_affiche}`;
                visualEvidence.push({
                    url,
                    caption: `Affiche — ${nomComplet}`,
                    date: a.date_creation ? new Date(a.date_creation).toLocaleDateString("fr-FR") : null,
                    prestataire: nomComplet,
                    plaque: numPlaque,
                });
            }
        }

        const reportData = {
            campagne: {
                id: campagne.id_campagne,
                nom: campagne.nom_campagne,
                description: campagne.description,
                objectif: campagne.objectif,
                type: campagne.type_campagne,
                status: campagne.status,
                dateDebut: campagne.date_debut,
                dateFin: campagne.date_fin,
                imageCouverture: campagne.image_couverture || null,
                dateGeneration: new Date().toISOString(),
            },
            serviceNom: campagne.service?.nom ?? "",
            // Services avec véhicule (tricycle, mini bus, VTC…) : rapport avec immatriculations + une photo
            // par page. Les autres (vélos, moving board, hôtesses…) : tableau des prestataires.
            necessiteVehicule,
            fiche,
            imageCouverture: campagne.image_couverture || campagne.service?.image_couverture || null,
            imageCouvertureCampagne: campagne.image_couverture || null,
            imageCouvertureService: campagne.service?.image_couverture || null,
            client: campagne.client,
            lieu: campagne.lieu,
            service: campagne.service,
            gestionnaire: campagne.gestionnaire,
            superviseur: campagne.superviseur,
            kpis: {
                totalPrestataires,
                nbPrestatairesCible: campagne.nbr_prestataire,
                tauxCouverture:
                    campagne.nbr_prestataire && campagne.nbr_prestataire > 0
                        ? Math.round((totalPrestataires / campagne.nbr_prestataire) * 100)
                        : null,
                budgetTotal,
                totalPaye,
                resteAPayer: Math.max(0, budgetTotal - totalPaye),
                totalPenalites,
                dureejours,
                totalDommages: campagne._count.dommages,
                totalFichiers: campagne._count.fichiers,
            },
            prestataires: affectations.map((a) => ({
                nom: a.prestataire.nom,
                prenom: a.prestataire.prenom,
                contact: a.prestataire.contact,
                idVerification: a.prestataire.id_verification,
                typePanneau: a.prestataire.type_panneau,
                plaque: a.prestataire.plaque,
                vehicule: [a.prestataire.couleur, a.prestataire.marque, a.prestataire.modele].filter(Boolean).join(" "),
                score: a.prestataire.score,
                service: a.prestataire.service?.nom,
                dateAssignation: a.date_creation,
                dateFin: a.date_fin,
                statut: a.status,
                paiementBase: a.paiement?.[0]?.paiement_base ?? 0,
                paiementFinal: a.paiement?.[0]?.paiement_final ?? 0,
                // Tous les paiements de l'affectation (installation, bonus…), sauf les annulés —
                // `paiementFinal` ne lit que le premier.
                photo: a.image_affiche ? absolue(a.image_affiche) : null,
                montantAPayer: (a.paiement ?? [])
                    .filter((p) => p.statut !== "ANNULE")
                    .reduce((s, p) => s + (p.paiement_final ?? 0), 0),
                sanction: a.paiement?.[0]?.sanction_montant ?? 0,
                statutPaiement: a.paiement?.[0]?.statut ?? null,
            })),
            visualEvidence: visualEvidence,
        };

        return NextResponse.json({ reportData });
    } catch (error) {
        return handleApiError(error);
    }
}
