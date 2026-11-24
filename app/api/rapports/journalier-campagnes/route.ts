import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireRoles } from "@/lib/middleware/authMiddleware";
import { ROLES } from "@/lib/permissions";
import { handleApiError, AppError } from "@/lib/utils/errorHandler";
import { filtreCampagnesVisibles } from "@/lib/rbac/perimetreCampagnes";
import { bornesJourBenin, jourBenin } from "@/lib/utils/dateHeureBenin";

export const dynamic = "force-dynamic";

export interface PrestataireJourItem {
  id_prestataire: string;
  nom: string;
  prenom: string;
  contact: string;
  plaque: string | null;
  id_verification: string | null;
  type_panneau: string | null;
  image_affiche: string | null;
  photos_verification: string[];
  montant_paye: number;
  date_pose: string;
}

export interface CampagneJourItem {
  id_campagne: string;
  nom_campagne: string;
  numero_campagne: string | null;
  client_nom: string;
  service_nom: string;
  service_id: string;
  status: string;
  total_prevu: number;
  fait_avant: number;
  fait_jour: number;
  reste_a_faire: number;
  taux_avancement: number;
  montant_paye_jour: number;
  prestataires_du_jour: PrestataireJourItem[];
}

export interface RapportJournalierData {
  date: string;
  date_formatee: string;
  totaux: {
    nb_campagnes: number;
    total_prevu: number;
    total_fait_avant: number;
    total_fait_jour: number;
    total_reste: number;
    total_paye_jour: number;
    taux_global: number;
  };
  campagnes: CampagneJourItem[];
}

/**
 * GET /api/rapports/journalier-campagnes
 * Génère les données consolidées pour le rapport journalier de toutes les campagnes en cours.
 */
export async function GET(request: NextRequest) {
  try {
    const authCheck = await requireRoles(request, ROLES.campagnes.lecture);
    if (!authCheck.ok) return authCheck.response;

    const { searchParams } = new URL(request.url);
    const dateParam = searchParams.get("date");
    const serviceId = searchParams.get("service_id");

    // Journée demandée (par défaut : aujourd'hui), de 00:00 à 23:59 heure du Bénin. Le serveur tourne en
    // UTC : setHours() couperait la journée à 01:00 au Bénin.
    let jour = dateParam ? dateParam.slice(0, 10) : jourBenin();
    if (dateParam && !bornesJourBenin(jour)) {
      const d = new Date(dateParam);
      if (isNaN(d.getTime())) throw new AppError("Date invalide", 400);
      jour = jourBenin(d);
    }
    const bornes = bornesJourBenin(jour);
    if (!bornes) {
      throw new AppError("Date invalide", 400);
    }
    const startOfDay = bornes.debut;
    const endOfDay = bornes.fin;

    // Récupérer les campagnes actives ou ayant eu des activités à cette date
    const whereCampagne: Record<string, unknown> = {
      OR: [
        {
          date_debut: { lte: endOfDay },
          date_fin: { gte: startOfDay },
          status: { in: ["EN_COURS", "PLANIFIEE", "TERMINEE"] },
        },
        {
          affectations: {
            some: {
              date_creation: { gte: startOfDay, lte: endOfDay },
            },
          },
        },
      ],
    };

    if (serviceId) {
      whereCampagne.id_service = serviceId;
    }

    // Superviseur (rôle restreint) : uniquement ses campagnes, actuelles ou passées
    whereCampagne.AND = [filtreCampagnesVisibles(authCheck.user)];

    const campagnes = await prisma.campagne.findMany({
      where: whereCampagne,
      include: {
        client: {
          select: {
            nom: true,
            prenom: true,
            entreprise: true,
          },
        },
        service: {
          select: {
            id_service: true,
            nom: true,
            famille: true,
          },
        },
        affectations: {
          include: {
            prestataire: {
              select: {
                id_prestataire: true,
                nom: true,
                prenom: true,
                contact: true,
                plaque: true,
                id_verification: true,
                type_panneau: true,
                photos: {
                  select: { url: true },
                  take: 3,
                },
              },
            },
            paiement: {
              include: {
                transactions: true,
              },
            },
          },
        },
        dommages: {
          where: {
            date_creation: { gte: startOfDay, lte: endOfDay },
          },
          select: {
            id_prestataire: true,
            nom_materiel: true,
            etat: true,
            photo_url: true,
            preuve_media: true,
          },
        },
      },
      orderBy: { nom_campagne: "asc" },
    });

    const items: CampagneJourItem[] = [];

    let totalGlobalPrevu = 0;
    let totalGlobalFaitAvant = 0;
    let totalGlobalFaitJour = 0;
    let totalGlobalReste = 0;
    let totalGlobalPayeJour = 0;

    for (const c of campagnes) {
      const totalPrevu = c.nbr_prestataire || c.quantite_service || 0;

      // Affectations faites avant ce jour
      const faitAvant = c.affectations.filter((a) => new Date(a.date_creation) < startOfDay).length;

      // Affectations faites durant cette journée
      const affectationsJour = c.affectations.filter((a) => {
        const d = new Date(a.date_creation);
        return d >= startOfDay && d <= endOfDay;
      });

      const faitJour = affectationsJour.length;

      // Si aucune activité passée ni présente et prévu = 0, ignorer
      if (totalPrevu === 0 && faitAvant === 0 && faitJour === 0) {
        continue;
      }

      const resteAFaire = Math.max(0, totalPrevu - (faitAvant + faitJour));
      const tauxAvancement = totalPrevu > 0 ? Math.round(((faitAvant + faitJour) / totalPrevu) * 100) : 0;

      // Calculer les paiements réglés ce jour sur cette campagne
      let montantPayeJour = 0;
      for (const aff of c.affectations) {
        for (const p of aff.paiement) {
          for (const t of p.transactions) {
            const dTrans = new Date(t.date_transaction);
            if (dTrans >= startOfDay && dTrans <= endOfDay) {
              montantPayeJour += t.montant;
            }
          }
        }
      }

      // Détails des prestataires du jour
      const prestatairesDuJour: PrestataireJourItem[] = affectationsJour.map((aff) => {
        // Photos de vérification du matériel créées ce jour pour ce prestataire
        const preuvesMateriel = c.dommages
          .filter((m) => m.id_prestataire === aff.id_prestataire)
          .map((m) => m.photo_url || m.preuve_media)
          .filter((url): url is string => !!url);

        // Si pas de photos de matériel, prendre les photos d'identification du tricycle/véhicule
        const photosVehicule = aff.prestataire.photos.map((p) => p.url);
        const photosVerif = preuvesMateriel.length > 0 ? preuvesMateriel : photosVehicule;

        // Montant payé à ce prestataire ce jour
        let montantPrestataireJour = 0;
        for (const p of aff.paiement) {
          for (const t of p.transactions) {
            const dTrans = new Date(t.date_transaction);
            if (dTrans >= startOfDay && dTrans <= endOfDay) {
              montantPrestataireJour += t.montant;
            }
          }
        }

        return {
          id_prestataire: aff.prestataire.id_prestataire,
          nom: aff.prestataire.nom,
          prenom: aff.prestataire.prenom,
          contact: aff.prestataire.contact,
          plaque: aff.prestataire.plaque,
          id_verification: aff.prestataire.id_verification,
          type_panneau: aff.prestataire.type_panneau,
          image_affiche: aff.image_affiche || null,
          photos_verification: photosVerif,
          montant_paye: montantPrestataireJour,
          date_pose: aff.date_creation.toISOString(),
        };
      });

      items.push({
        id_campagne: c.id_campagne,
        nom_campagne: c.nom_campagne,
        numero_campagne: c.numero_campagne,
        client_nom: c.client ? `${c.client.nom} ${c.client.prenom || ""}${c.client.entreprise ? ` (${c.client.entreprise})` : ""}`.trim() : "Client anonyme",
        service_nom: c.service?.nom || "Service standard",
        service_id: c.service?.id_service || c.id_service,
        status: c.status || "EN_COURS",
        total_prevu: totalPrevu,
        fait_avant: faitAvant,
        fait_jour: faitJour,
        reste_a_faire: resteAFaire,
        taux_avancement: tauxAvancement,
        montant_paye_jour: montantPayeJour,
        prestataires_du_jour: prestatairesDuJour,
      });

      totalGlobalPrevu += totalPrevu;
      totalGlobalFaitAvant += faitAvant;
      totalGlobalFaitJour += faitJour;
      totalGlobalReste += resteAFaire;
      totalGlobalPayeJour += montantPayeJour;
    }

    const tauxGlobal = totalGlobalPrevu > 0
      ? Math.round(((totalGlobalFaitAvant + totalGlobalFaitJour) / totalGlobalPrevu) * 100)
      : 0;

    const dateFormatee = startOfDay.toLocaleDateString("fr-FR", {
      timeZone: "Africa/Porto-Novo",
      weekday: "long",
      year: "numeric",
      month: "long",
      day: "numeric",
    });

    const responseData: RapportJournalierData = {
      date: jour,
      date_formatee: dateFormatee.charAt(0).toUpperCase() + dateFormatee.slice(1),
      totaux: {
        nb_campagnes: items.length,
        total_prevu: totalGlobalPrevu,
        total_fait_avant: totalGlobalFaitAvant,
        total_fait_jour: totalGlobalFaitJour,
        total_reste: totalGlobalReste,
        total_paye_jour: totalGlobalPayeJour,
        taux_global: tauxGlobal,
      },
      campagnes: items,
    };

    return NextResponse.json(responseData);
  } catch (error) {
    return handleApiError(error);
  }
}

