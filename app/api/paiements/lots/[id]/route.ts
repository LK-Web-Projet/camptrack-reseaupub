import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requirePermission } from "@/lib/middleware/authMiddleware";
import { handleApiError, AppError } from "@/lib/utils/errorHandler";

// GET /api/paiements/lots/[id] - Détail d'un paiement groupé et de ses lignes
export async function GET(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const authCheck = await requirePermission(request, "paiements.lecture");
    if (!authCheck.ok) return authCheck.response;

    const { id } = await params;
    const lot = await prisma.lotPaiement.findUnique({
      where: { id_lot: id },
      include: {
        campagne: { select: { id_campagne: true, nom_campagne: true, client: { select: { nom: true } } } },
        lignes: {
          orderBy: { numero: "asc" },
          include: {
            paiement: {
              select: {
                id_paiement: true,
                statut: true,
                affectation: { select: { prestataire: { select: { id_prestataire: true } } } },
              },
            },
          },
        },
      },
    });
    if (!lot) throw new AppError("Lot non trouvé", 404);

    const ids = [lot.created_by, lot.valide_par, lot.annule_par].filter(Boolean) as string[];
    const users = await prisma.user.findMany({
      where: { id_user: { in: ids } },
      select: { id_user: true, nom: true, prenom: true },
    });
    const nom = (idUser: string | null) => {
      const u = users.find((x) => x.id_user === idUser);
      return u ? `${u.prenom} ${u.nom}` : null;
    };

    return NextResponse.json({
      lot: {
        ...lot,
        cree_par_nom: nom(lot.created_by),
        valide_par_nom: nom(lot.valide_par),
        annule_par_nom: nom(lot.annule_par),
      },
    });
  } catch (error) {
    return handleApiError(error);
  }
}
