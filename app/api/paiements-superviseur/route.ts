import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAuth, requirePermission } from "@/lib/middleware/authMiddleware";
import { getUserPermissionContext } from "@/lib/rbac/service";
import { handleApiError, AppError } from "@/lib/utils/errorHandler";
import { StatutPaiement, UserType } from "@prisma/client";
import { actualiserCumulSuperviseur, creerPaiementTiersSuperviseur, joursPrevus } from "@/lib/business/paiementSuperviseur";

// GET /api/paiements-superviseur - Lister les paiements des superviseurs
export async function GET(request: NextRequest) {
  try {
    const authResult = await requireAuth(request);
    if (!authResult.ok || !authResult.user) return authResult.response!;

    const user = authResult.user;
    const permCtx = await getUserPermissionContext(user.id_user);

    // Seuls ADMIN, COMPTABLE (ou ayant la permission paiements.lecture)
    // et SUPERVISEUR_CAMPAGNE (pour ses propres paiements) peuvent accéder.
    const isPaiementManager = permCtx.isAdmin || permCtx.hasPermission("paiements.lecture");
    const isSupervisor = user.type_user === UserType.SUPERVISEUR_CAMPAGNE;

    if (!isPaiementManager && !isSupervisor) {
      return NextResponse.json(
        { error: "Accès refusé - Rôle ou permissions insuffisants" },
        { status: 403 }
      );
    }

    const { searchParams } = new URL(request.url);
    const page = Math.max(1, parseInt(searchParams.get("page") || "1", 10));
    const limit = Math.max(1, Math.min(100, parseInt(searchParams.get("limit") || "20", 10)));
    const skip = (page - 1) * limit;

    const idCampagne = searchParams.get("id_campagne") || undefined;
    const statutParam = searchParams.get("statut") || undefined;
    const search = searchParams.get("search")?.trim() || "";

    // Filtre WHERE de base
    const where: Record<string, unknown> = {};

    if (idCampagne) where.id_campagne = idCampagne;

    // Si superviseur simple : restriction stricte à son propre id
    if (!isPaiementManager && isSupervisor) {
      where.id_superviseur = user.id_user;
    } else {
      const idSuperviseur = searchParams.get("id_superviseur") || undefined;
      if (idSuperviseur) where.id_superviseur = idSuperviseur;
    }

    if (statutParam && statutParam !== "all" && Object.values(StatutPaiement).includes(statutParam as StatutPaiement)) {
      where.statut = statutParam as StatutPaiement;
    }

    if (search) {
      where.OR = [
        { superviseur: { nom: { contains: search, mode: "insensitive" } } },
        { superviseur: { prenom: { contains: search, mode: "insensitive" } } },
        { campagne: { nom_campagne: { contains: search, mode: "insensitive" } } },
      ];
    }

    // Montants des paiements en attente au niveau des jours acquis (un jour de plus à chaque minuit)
    await actualiserCumulSuperviseur(prisma);

    const [total, paiements, aggregate] = await Promise.all([
      prisma.paiementSuperviseur.count({ where }),
      prisma.paiementSuperviseur.findMany({
        where,
        include: {
          superviseur: {
            select: {
              id_user: true,
              nom: true,
              prenom: true,
              email: true,
              contact: true,
            },
          },
          campagne: {
            select: {
              id_campagne: true,
              nom_campagne: true,
              date_debut: true,
              date_fin: true,
              status: true,
              service: {
                select: {
                  id_service: true,
                  nom: true,
                  tarif_journalier_superviseur: true,
                },
              },
              client: {
                select: {
                  id_client: true,
                  nom: true,
                  prenom: true,
                  entreprise: true,
                },
              },
            },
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
        },
        orderBy: { created_at: "desc" },
        skip,
        take: limit,
      }),
      prisma.paiementSuperviseur.aggregate({
        where,
        _sum: {
          montant_total: true,
        },
      }),
    ]);

    const totalMontant = aggregate._sum.montant_total ?? 0;

    return NextResponse.json({
      paiements: paiements.map((p) => ({ ...p, nb_jours_prevus: joursPrevus(p) })),
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
      totaux: {
        totalMontant,
        count: total,
      },
    });
  } catch (error) {
    return handleApiError(error);
  }
}

// POST /api/paiements-superviseur - Créer un paiement tiers (montant fixe) pour un superviseur
// de la campagne. Même droit que le paiement tiers prestataire.
export async function POST(request: NextRequest) {
  try {
    const authCheck = await requirePermission(request, "paiements.creation");
    if (!authCheck.ok) return authCheck.response;

    const body = await request.json().catch(() => ({}));
    const { id_campagne, id_superviseur, montant, description } = body ?? {};
    if (typeof id_campagne !== "string" || !id_campagne) throw new AppError("Campagne obligatoire", 400);
    if (typeof id_superviseur !== "string" || !id_superviseur) throw new AppError("Superviseur obligatoire", 400);
    if (typeof description !== "string") throw new AppError("Le motif est obligatoire", 400);

    const paiement = await creerPaiementTiersSuperviseur(prisma, {
      idCampagne: id_campagne,
      idSuperviseur: id_superviseur,
      montant: Number(montant),
      description,
    });

    await prisma.auditLog
      .create({
        data: {
          user_id: authCheck.user!.id_user,
          action: "PAIEMENT_SUPERVISEUR_TIERS_CREE",
          ressource: "PAIEMENT",
          details: {
            id_paiement_superviseur: paiement.id_paiement_superviseur,
            id_campagne,
            id_superviseur,
            montant_total: paiement.montant_total,
            description: paiement.description,
          },
        },
      })
      .catch((e: unknown) => console.error("[PAIEMENT_SUPERVISEUR] Échec de l'audit", e));

    return NextResponse.json({ message: "Paiement tiers créé avec succès", paiement }, { status: 201 });
  } catch (error) {
    return handleApiError(error);
  }
}

