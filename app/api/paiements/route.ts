import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requirePermission, requireRoles } from "@/lib/middleware/authMiddleware";
import { ROLES } from "@/lib/permissions";
import {
  paiementCreateSchema,
  paiementQuerySchema,
  validateData,
  type PaiementPrestataire,
  type PaiementQueryParams,
} from "@/lib/validation/paiementSchemas";
import { handleApiError, AppError } from "@/lib/utils/errorHandler";
import type { Prisma } from "@prisma/client";
import { conditionsRecherchePaiement } from "@/lib/business/paiementRecherche";
import { idsRegroupables } from "@/lib/business/cumulRoles";
import { trouverPrestationGroupee } from "@/lib/business/prestationGroupee";
import { TYPES_PAIEMENT_VERIFICATION, calculerPaiementFinal, totalPenalites } from "@/lib/business/verificationMateriel";

// GET /api/paiements - Lister tous les paiements avec filtres
export async function GET(request: NextRequest) {
  try {
    const authCheck = await requireRoles(request, ROLES.paiements.lecture);
    if (!authCheck.ok) return authCheck.response;

    // Récupérer et valider les query params
    const { searchParams } = new URL(request.url);
    const queryParams: Record<string, string | undefined> = {
      page: searchParams.get("page") || undefined,
      limit: searchParams.get("limit") || undefined,
      id_campagne: searchParams.get("id_campagne") || undefined,
      id_prestataire: searchParams.get("id_prestataire") || undefined,
      statut_paiement: searchParams.get("statut_paiement") || undefined,
      statut: searchParams.get("statut") || undefined,
    };

    // Supprimer les clés avec des valeurs nulles (paramètres non fournis)
    Object.keys(queryParams).forEach(key => {
      if (queryParams[key] === null || queryParams[key] === undefined || queryParams[key] === "") {
        delete queryParams[key];
      }
    });

    const validation = validateData(paiementQuerySchema, queryParams);
    if (!validation.success) {
      throw new AppError(validation.error, 400);
    }

    const { page, limit, id_campagne, id_prestataire, statut_paiement, statut } =
      validation.data as PaiementQueryParams;
    const skip = (page - 1) * limit;

    // Paramètres de filtre supplémentaires (hors schema Zod)
    const search = searchParams.get("search")?.trim() || "";
    const campagneSearch = searchParams.get("campagne")?.trim() || "";
    const dateDebut = searchParams.get("date_debut") || "";
    const dateFin = searchParams.get("date_fin") || "";

    // Construire le filtre WHERE
    const baseWhere: Record<string, unknown> = {};
    if (id_campagne) baseWhere.id_campagne = id_campagne;
    if (id_prestataire) baseWhere.id_prestataire = id_prestataire;
    if (statut_paiement !== undefined) baseWhere.statut_paiement = statut_paiement;
    if (statut && statut !== 'all') baseWhere.statut = statut;

    const avecFacture = searchParams.get("avec_facture");
    if (avecFacture === "true") {
      baseWhere.id_facture = { not: null };
    } else if (avecFacture === "false") {
      baseWhere.id_facture = null;
    }

    // Filtre sur la date de création du paiement
    if (dateDebut || dateFin) {
      baseWhere.created_at = {
        ...(dateDebut ? { gte: new Date(dateDebut) } : {}),
        ...(dateFin ? { lte: new Date(`${dateFin}T23:59:59.999Z`) } : {}),
      };
    }

    // Construire les critères OR de recherche (texte libre + campagne)
    // Recherche libre (mot par mot, partagée avec l'export) + ancien filtre campagne par nom
    const conditions: Prisma.PaiementPrestataireWhereInput[] = conditionsRecherchePaiement(search);
    if (campagneSearch) {
      conditions.push(
        { affectation: { campagne: { nom_campagne: { contains: campagneSearch, mode: 'insensitive' as const } } } }
      );
    }

    const where: Prisma.PaiementPrestataireWhereInput = conditions.length > 0
      ? { ...baseWhere, AND: conditions }
      : baseWhere;

    // Compter le total et récupérer les paiements paginés en parallèle
    const [total, paiements] = await Promise.all([
      prisma.paiementPrestataire.count({ where }),
      prisma.paiementPrestataire.findMany({
        where,
        include: {
          transactions: {
            orderBy: { date_transaction: 'desc' }
          },
          facture: {
            select: {
              id_facture: true,
              numero_facture: true,
              fichier_url: true,
              montant_total: true,
              date_facture: true,
            },
          },
          // Paiement groupé en attente qui verrouille ce paiement (badge et actions masquées à l'écran)
          lignes_lot: {
            where: { lot: { statut: 'EN_ATTENTE' } },
            select: { lot: { select: { id_lot: true, reference: true } } },
            take: 1,
          },
          // Tentative à vérifier (anti-double-paiement) : bloque l'ajout d'une nouvelle transaction
          tentatives: {
            where: { statut: 'EN_ATTENTE' },
            select: { id_tentative: true, donnees_proforma: true, motif: true, created_at: true },
            take: 1,
          },
          affectation: {
            select: {
              id_campagne: true,
              id_prestataire: true,
              date_creation: true,
              date_fin: true,
              status: true,
              campagne: {
                select: {
                  id_campagne: true,
                  nom_campagne: true,
                  date_debut: true,
                  date_fin: true,
                  client: {
                    select: {
                      id_client: true,
                      nom: true,
                      type_client: true,
                    },
                  },
                },
              },
              prestataire: {
                select: {
                  id_prestataire: true,
                  nom: true,
                  prenom: true,
                  contact: true,
                },
              },
            },
          },
        },
        orderBy: { created_at: "desc" },
        skip,
        take: limit,
      })
    ]);

    // Calculer les totaux agrégés sur TOUS les résultats (sans pagination)
    // Pour totalAPayer : somme de paiement_final
    const aggregatePaiement = await prisma.paiementPrestataire.aggregate({
      where,
      _sum: {
        paiement_final: true,
        sanction_montant: true,
      },
    });

    // Pour totalPaye : somme des transactions liées
    const allPaiementIds = await prisma.paiementPrestataire.findMany({
      where,
      select: { id_paiement: true },
    });
    const ids = allPaiementIds.map(p => p.id_paiement);

    const aggregateTransactions = await prisma.transaction.aggregate({
      where: { id_paiement: { in: ids } },
      _sum: { montant: true },
    });

    const totalAPayer = aggregatePaiement._sum.paiement_final ?? 0;
    const totalPaye = aggregateTransactions._sum.montant ?? 0;
    const totalReste = Math.max(0, totalAPayer - totalPaye);

    // Superviseurs aussi prestataires dont la prestation peut encore rejoindre leur paiement de supervision
    const regroupables = await idsRegroupables(prisma, paiements);

    return NextResponse.json({
      paiements: paiements.map((p) => ({ ...p, regroupable: regroupables.has(p.id_paiement) })),
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
      totaux: {
        totalAPayer,
        totalPaye,
        totalReste,
        count: total,
      },
    });
  } catch (error) {
    return handleApiError(error);
  }
}

// POST /api/paiements - Créer un paiement
export async function POST(request: NextRequest) {
  try {
    const authCheck = await requirePermission(request, "paiements.creation");
    if (!authCheck.ok) return authCheck.response;

    const body = await request.json();

    // Valider les données d'entrée
    const validation = validateData(paiementCreateSchema, body);
    if (!validation.success) {
      throw new AppError(validation.error, 400);
    }

    const { id_campagne, id_prestataire, paiement_base, type, description } =
      validation.data as PaiementPrestataire;
    const typePaiement = type || "INSTALLATION";

    // 1. Vérifier que l'affectation existe
    const affectation = await prisma.prestataireCampagne.findUnique({
      where: {
        id_campagne_id_prestataire: {
          id_campagne,
          id_prestataire,
        },
      },
      select: { id_campagne: true },
    });

    if (!affectation) {
      throw new AppError("Affectation prestataire-campagne non trouvée", 404);
    }

    // 2. Installation, désinstallation et renouvellement : un seul par affectation (le type AUTRE
    // « tiers » est répétable). L'écran le filtre déjà ; on le garantit ici aussi.
    if (typePaiement !== "AUTRE") {
      if ((TYPES_PAIEMENT_VERIFICATION as readonly string[]).includes(typePaiement)) {
        const { incluse, porteur } = await trouverPrestationGroupee(prisma, id_campagne, id_prestataire);
        if (incluse) throw new AppError("La prestation de cette personne est déjà dans son paiement de supervision", 409);
        if (porteur) {
          throw new AppError("Cette personne supervise aussi la campagne : sa prestation s'ajoute à son paiement de supervision quand son matériel est vérifié", 409);
        }
      }
      const existant = await prisma.paiementPrestataire.findFirst({
        where: { id_campagne, id_prestataire, type: typePaiement },
        select: { id_paiement: true },
      });
      if (existant) {
        throw new AppError("Ce prestataire a déjà un paiement de ce type sur cette campagne", 409);
      }
    }

    // 3. Les pénalités matériel ne concernent que le paiement d'installation / renouvellement (même
    // règle que la vérification matériel) : pas un paiement tiers ni une désinstallation.
    const sanction_montant = (TYPES_PAIEMENT_VERIFICATION as readonly string[]).includes(typePaiement)
      ? await totalPenalites(prisma, id_campagne, id_prestataire)
      : 0;
    const paiement_final = calculerPaiementFinal(paiement_base, sanction_montant);

    // 4. Toujours EN_ATTENTE : un paiement se règle ensuite par un versement (dépense en caisse
    // Finance) ou par un paiement groupé, jamais directement à la création.
    const paiement = await prisma.paiementPrestataire.create({
      data: {
        id_campagne,
        id_prestataire,
        paiement_base,
        paiement_final,
        sanction_montant,
        type: typePaiement,
        description: description || null,
        statut_paiement: false,
        statut: "EN_ATTENTE",
      },
      include: {
        transactions: true,
        affectation: {
          select: {
            campagne: {
              select: {
                nom_campagne: true,
                client: {
                  select: {
                    nom: true,
                  },
                },
              },
            },
            prestataire: {
              select: {
                nom: true,
                prenom: true,
              },
            },
          },
        },
      },
    });

    return NextResponse.json(
      {
        message: "Paiement créé avec succès",
        paiement,
      },
      { status: 201 }
    );
  } catch (error) {
    return handleApiError(error);
  }
}
