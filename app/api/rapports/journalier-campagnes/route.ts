import { NextRequest, NextResponse } from "next/server";
import { Prisma, TypePaiement } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { requireRoles } from "@/lib/middleware/authMiddleware";
import { ROLES } from "@/lib/permissions";
import { handleApiError, AppError } from "@/lib/utils/errorHandler";
import { filtreCampagnesVisibles } from "@/lib/rbac/perimetreCampagnes";
import { bornesJourBenin, jourBenin } from "@/lib/utils/dateHeureBenin";

export const dynamic = "force-dynamic";

/**
 * Où en est le paiement d'un conducteur affecté ce jour :
 * - A_PAYER : paiement créé, reste un montant à verser (compté dans le décompte) ;
 * - DEJA_PAYE : paiement soldé (affiché, pas compté) ;
 * - NON_GENERE : aucun paiement encore créé, la vérification du matériel n'est pas faite (pas compté).
 */
export type StatutDecompte = "A_PAYER" | "DEJA_PAYE" | "NON_GENERE";

export interface PrestataireJourItem {
  id_prestataire: string;
  nom: string;
  prenom: string;
  plaque: string | null;
  date_pose: string;
  statut_decompte: StatutDecompte;
  /** Reste à verser (0 si DEJA_PAYE ou NON_GENERE). */
  montant_a_payer: number;
}

export interface CampagneJourItem {
  id_campagne: string;
  nom_campagne: string;
  numero_campagne: string | null;
  service_nom: string;
  /** Renouvellement d'une campagne précédente. */
  est_renouvellement: boolean;
  total_prevu: number;
  fait_avant: number;
  fait_jour: number;
  reste_a_faire: number;
  montant_a_payer: number;
  prestataires_du_jour: PrestataireJourItem[];
}

export interface RapportJournalierData {
  /** Jour du passage terrain (AAAA-MM-JJ). */
  date: string;
  date_formatee: string;
  /** Paiement prévu : le lendemain du passage (AAAA-MM-JJ). */
  date_paiement: string;
  date_paiement_formatee: string;
  totaux: {
    nb_campagnes: number;
    nb_conducteurs: number;
    nb_a_payer: number;
    nb_non_generes: number;
    total_prevu: number;
    total_fait: number;
    total_a_payer: number;
  };
  campagnes: CampagneJourItem[];
}

const TYPES_PAIEMENT_POSE: TypePaiement[] = [TypePaiement.INSTALLATION, TypePaiement.RENOUVELLEMENT];
const TOLERANCE = 0.5;

// Statut d'affectation facultatif : `not: "ANNULE"` seul écarterait aussi les affectations sans statut
// (en SQL, NULL <> 'ANNULE' n'est pas vrai).
const AFFECTATION_NON_ANNULEE: Prisma.PrestataireCampagneWhereInput = {
  OR: [{ status: null }, { status: { not: "ANNULE" } }],
};

function formaterJour(debut: Date) {
  const texte = debut.toLocaleDateString("fr-FR", {
    timeZone: "Africa/Porto-Novo",
    weekday: "long",
    year: "numeric",
    month: "long",
    day: "numeric",
  });
  return texte.charAt(0).toUpperCase() + texte.slice(1);
}

/**
 * GET /api/rapports/journalier-campagnes
 * Décompte à payer du jour : conducteurs affectés ce jour-là, montant de leur paiement, paiement prévu
 * le lendemain.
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

    // Lendemain : +24 h depuis minuit au Bénin (pas d'heure d'été au Bénin)
    const lendemain = jourBenin(new Date(startOfDay.getTime() + 24 * 60 * 60 * 1000));
    const bornesLendemain = bornesJourBenin(lendemain)!;

    // Campagnes avec au moins un conducteur affecté ce jour (affectation non annulée)
    const whereCampagne: Record<string, unknown> = {
      status: { not: "ANNULEE" },
      affectations: {
        some: {
          date_creation: { gte: startOfDay, lte: endOfDay },
          ...AFFECTATION_NON_ANNULEE,
        },
      },
      // Superviseur (rôle restreint) : uniquement ses campagnes, actuelles ou passées
      AND: [filtreCampagnesVisibles(authCheck.user)],
    };
    if (serviceId) {
      whereCampagne.id_service = serviceId;
    }

    const campagnes = await prisma.campagne.findMany({
      where: whereCampagne,
      select: {
        id_campagne: true,
        nom_campagne: true,
        numero_campagne: true,
        id_campagne_parent: true,
        nbr_prestataire: true,
        quantite_service: true,
        service: { select: { nom: true } },
        affectations: {
          where: AFFECTATION_NON_ANNULEE,
          select: {
            date_creation: true,
            prestataire: {
              select: { id_prestataire: true, nom: true, prenom: true, plaque: true },
            },
            paiement: {
              where: { type: { in: TYPES_PAIEMENT_POSE }, statut: { not: "ANNULE" } },
              select: {
                paiement_final: true,
                statut: true,
                transactions: { select: { montant: true } },
              },
            },
          },
        },
      },
      orderBy: { nom_campagne: "asc" },
    });

    const items: CampagneJourItem[] = [];
    const totaux = {
      nb_campagnes: 0,
      nb_conducteurs: 0,
      nb_a_payer: 0,
      nb_non_generes: 0,
      total_prevu: 0,
      total_fait: 0,
      total_a_payer: 0,
    };

    for (const c of campagnes) {
      const totalPrevu = c.nbr_prestataire || c.quantite_service || 0;
      const faitAvant = c.affectations.filter((a) => a.date_creation < startOfDay).length;
      const affectationsJour = c.affectations
        .filter((a) => a.date_creation >= startOfDay && a.date_creation <= endOfDay)
        .sort((a, b) => a.date_creation.getTime() - b.date_creation.getTime());
      if (affectationsJour.length === 0) continue;

      const prestataires: PrestataireJourItem[] = affectationsJour.map((aff) => {
        let statut: StatutDecompte = "NON_GENERE";
        let montant = 0;
        if (aff.paiement.length > 0) {
          let reste = 0;
          for (const p of aff.paiement) {
            if (p.statut === "PAYE") continue;
            const verse = p.transactions.reduce((s, t) => s + t.montant, 0);
            reste += Math.max(0, p.paiement_final - verse);
          }
          if (reste > TOLERANCE) {
            statut = "A_PAYER";
            montant = Math.round(reste);
          } else {
            statut = "DEJA_PAYE";
          }
        }
        return {
          id_prestataire: aff.prestataire.id_prestataire,
          nom: aff.prestataire.nom,
          prenom: aff.prestataire.prenom,
          plaque: aff.prestataire.plaque,
          date_pose: aff.date_creation.toISOString(),
          statut_decompte: statut,
          montant_a_payer: montant,
        };
      });

      const faitJour = affectationsJour.length;
      const montantCampagne = prestataires.reduce((s, p) => s + p.montant_a_payer, 0);

      items.push({
        id_campagne: c.id_campagne,
        nom_campagne: c.nom_campagne,
        numero_campagne: c.numero_campagne,
        service_nom: c.service?.nom || "",
        est_renouvellement: !!c.id_campagne_parent,
        total_prevu: totalPrevu,
        fait_avant: faitAvant,
        fait_jour: faitJour,
        reste_a_faire: Math.max(0, totalPrevu - (faitAvant + faitJour)),
        montant_a_payer: montantCampagne,
        prestataires_du_jour: prestataires,
      });

      totaux.nb_campagnes += 1;
      totaux.nb_conducteurs += faitJour;
      totaux.nb_a_payer += prestataires.filter((p) => p.statut_decompte === "A_PAYER").length;
      totaux.nb_non_generes += prestataires.filter((p) => p.statut_decompte === "NON_GENERE").length;
      totaux.total_prevu += totalPrevu;
      totaux.total_fait += faitAvant + faitJour;
      totaux.total_a_payer += montantCampagne;
    }

    const responseData: RapportJournalierData = {
      date: jour,
      date_formatee: formaterJour(startOfDay),
      date_paiement: lendemain,
      date_paiement_formatee: formaterJour(bornesLendemain.debut),
      totaux,
      campagnes: items,
    };

    return NextResponse.json(responseData);
  } catch (error) {
    return handleApiError(error);
  }
}
