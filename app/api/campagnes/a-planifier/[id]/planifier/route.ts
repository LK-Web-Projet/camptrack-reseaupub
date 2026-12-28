import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireRoles } from "@/lib/middleware/authMiddleware";
import { ROLES } from "@/lib/permissions";
import { handleApiError } from "@/lib/utils/errorHandler";
import { planifierCampagne } from "@/lib/business/campagnesProforma";

const planifierSchema = z.object({
  date_debut: z.string().datetime({ offset: true }),
  // Obligatoire pour une durée en jours ; sinon déduite de la durée (semaines, mois) si absente.
  date_fin: z.string().datetime({ offset: true }).nullish(),
  id_lieu: z.string().trim().min(1).nullish(),
  id_gestionnaire: z.string().trim().min(1).nullish(),
});

// POST /api/campagnes/a-planifier/[id]/planifier — « Planifier » : crée la vraie campagne (numéro,
// statut selon les dates) avec la date, le lieu et le gestionnaire choisis, et retire la ligne.
export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const authCheck = await requireRoles(request, ROLES.campagnes.ecriture);
    if (!authCheck.ok) return authCheck.response;

    const { id } = await params;
    const validation = planifierSchema.safeParse(await request.json().catch(() => null));
    if (!validation.success) {
      return NextResponse.json({ error: "Date de début obligatoire (date et heure)." }, { status: 400 });
    }
    const v = validation.data;
    const campagne = await planifierCampagne(id, {
      date_debut: new Date(v.date_debut),
      date_fin: v.date_fin ? new Date(v.date_fin) : null,
      id_lieu: v.id_lieu ?? null,
      id_gestionnaire: v.id_gestionnaire ?? null,
    });
    return NextResponse.json({ message: "Campagne planifiée.", campagne }, { status: 201 });
  } catch (error) {
    return handleApiError(error);
  }
}
