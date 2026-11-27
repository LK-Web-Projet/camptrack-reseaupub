import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requirePermission } from "@/lib/middleware/authMiddleware";
import { handleApiError, AppError } from "@/lib/utils/errorHandler";
import { creerLot } from "@/lib/business/lotPaiementService";
import { estFormatExport, prendreVerrouLot, libererVerrouLot } from "@/lib/business/lotPaiement";

const STATUTS = ["EN_ATTENTE", "PAYE", "ANNULE"] as const;

// GET /api/paiements/lots - Historique des paiements groupés (filtres : statut, id_campagne)
export async function GET(request: NextRequest) {
  try {
    const authCheck = await requirePermission(request, "paiements.lecture");
    if (!authCheck.ok) return authCheck.response;

    const { searchParams } = new URL(request.url);
    const statut = searchParams.get("statut");
    const idCampagne = searchParams.get("id_campagne");
    const page = Math.max(1, parseInt(searchParams.get("page") || "1", 10) || 1);
    const limit = Math.min(100, Math.max(1, parseInt(searchParams.get("limit") || "20", 10) || 20));

    // Recherche : référence du lot, référence opérateur, campagne, bénéficiaire ou numéro MoMo d'une ligne.
    const recherche = (searchParams.get("search") || "").trim().slice(0, 100);
    const contient = { contains: recherche, mode: "insensitive" as const };

    const where = {
      ...(statut && (STATUTS as readonly string[]).includes(statut) ? { statut: statut as (typeof STATUTS)[number] } : {}),
      ...(idCampagne ? { id_campagne: idCampagne } : {}),
      ...(recherche ? {
        OR: [
          { reference: contient },
          { reference_operateur: contient },
          { campagne: { nom_campagne: contient } },
          { lignes: { some: { OR: [{ beneficiaire: contient }, { numero_momo: contient }, { nom_compte_momo: contient }] } } },
        ],
      } : {}),
    };

    const [total, lots, enAttente] = await Promise.all([
      prisma.lotPaiement.count({ where }),
      prisma.lotPaiement.findMany({
        where,
        orderBy: { created_at: "desc" },
        skip: (page - 1) * limit,
        take: limit,
        include: { campagne: { select: { id_campagne: true, nom_campagne: true } } },
      }),
      prisma.lotPaiement.aggregate({
        where: { statut: "EN_ATTENTE" },
        _count: true,
        _sum: { montant_total: true },
      }),
    ]);

    // Noms des auteurs (created_by / valide_par sont des id utilisateur, sans relation Prisma)
    const ids = [...new Set(lots.flatMap((l) => [l.created_by, l.valide_par, l.annule_par]).filter(Boolean))] as string[];
    const users = ids.length
      ? await prisma.user.findMany({ where: { id_user: { in: ids } }, select: { id_user: true, nom: true, prenom: true } })
      : [];
    const nom = (id: string | null) => {
      const u = users.find((x) => x.id_user === id);
      return u ? `${u.prenom} ${u.nom}` : null;
    };

    return NextResponse.json({
      lots: lots.map((l) => ({
        ...l,
        cree_par_nom: nom(l.created_by),
        valide_par_nom: nom(l.valide_par),
        annule_par_nom: nom(l.annule_par),
      })),
      en_attente: { nombre: enAttente._count, montant: enAttente._sum.montant_total ?? 0 },
      pagination: { page, limit, total, totalPages: Math.max(1, Math.ceil(total / limit)) },
    });
  } catch (error) {
    return handleApiError(error);
  }
}

// POST /api/paiements/lots - Créer un paiement groupé à partir des paiements choisis dans l'aperçu
export async function POST(request: NextRequest) {
  try {
    const authCheck = await requirePermission(request, "paiements.lots_export");
    if (!authCheck.ok) return authCheck.response;

    const body = await request.json().catch(() => ({}));
    const { id_campagne, ids_paiement, format, note } = body as {
      id_campagne?: unknown;
      ids_paiement?: unknown;
      format?: unknown;
      note?: unknown;
    };

    if (typeof id_campagne !== "string" || !id_campagne) throw new AppError("Choisissez une campagne", 400);
    if (!Array.isArray(ids_paiement) || ids_paiement.length === 0 || ids_paiement.some((id) => typeof id !== "string")) {
      throw new AppError("Sélectionnez au moins un paiement", 400);
    }
    if (ids_paiement.length > 1000) throw new AppError("Un lot est limité à 1000 paiements", 400);
    if (!estFormatExport(format)) throw new AppError("Format d'export inconnu", 400);
    if (note !== undefined && typeof note !== "string") throw new AppError("Note invalide", 400);

    // Un seul lot à la fois par campagne : deux exports simultanés pourraient prendre les mêmes paiements
    const cle = `campagne:${id_campagne}`;
    if (!prendreVerrouLot(cle)) {
      throw new AppError("Un paiement groupé est déjà en cours de création pour cette campagne. Patientez puis rechargez.", 409);
    }

    try {
      const lot = await creerLot({
        idCampagne: id_campagne,
        idsPaiement: [...new Set(ids_paiement as string[])],
        format,
        note,
        userId: authCheck.user!.id_user,
      });

      await prisma.auditLog
        .create({
          data: {
            user_id: authCheck.user!.id_user,
            action: "LOT_PAIEMENT_CREE",
            ressource: "PAIEMENT",
            details: { id_lot: lot.id_lot, reference: lot.reference, id_campagne, nb_lignes: lot.nb_lignes, montant_total: lot.montant_total },
          },
        })
        .catch(() => {});

      return NextResponse.json({ lot }, { status: 201 });
    } finally {
      libererVerrouLot(cle);
    }
  } catch (error) {
    return handleApiError(error);
  }
}
