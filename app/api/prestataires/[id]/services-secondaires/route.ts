import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireRoles } from "@/lib/middleware/authMiddleware";
import { ROLES } from "@/lib/permissions";
import { handleApiError, AppError } from "@/lib/utils/errorHandler";
import { validateDonnees } from "@/lib/validation/champsDynamiquesSchemas";
import { preparerServicesPrestataire, filtrerDonnees } from "@/lib/business/servicesPrestataire";

// POST /api/prestataires/[id]/services-secondaires — ajoute UN service secondaire à un prestataire
// existant (utilisé depuis l'affectation à une campagne : « ajouter ce service et affecter »).
// Mêmes règles que la fiche : même famille que le service principal, champs personnalisés
// obligatoires du service ajouté déjà renseignés (sinon il faut passer par la fiche).
export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const authCheck = await requireRoles(request, ROLES.prestataires.ecriture);
    if (!authCheck.ok) return authCheck.response;

    const { id } = await params;
    const body = await request.json().catch(() => ({}));
    const idService = typeof body?.id_service === "string" ? body.id_service : "";
    if (!idService) throw new AppError("Service requis", 400);

    const prestataire = await prisma.prestataire.findUnique({
      where: { id_prestataire: id },
      include: { services_secondaires: { select: { id_service: true } } },
    });
    if (!prestataire) throw new AppError("Prestataire non trouvé", 404);

    const dejaCouvert =
      prestataire.id_service === idService ||
      prestataire.services_secondaires.some((s) => s.id_service === idService);
    if (dejaCouvert) {
      return NextResponse.json({ message: "Le prestataire couvre déjà ce service" });
    }

    const idsSecondaires = [...prestataire.services_secondaires.map((s) => s.id_service), idService];
    const { secondaires, champs } = await preparerServicesPrestataire(prisma, prestataire.id_service, idsSecondaires);

    const donnees = filtrerDonnees(prestataire.donnees as Record<string, unknown> | null, champs);
    const validation = validateDonnees(champs, donnees);
    if (!validation.success) {
      throw new AppError(
        `Complétez d'abord la fiche de ${prestataire.nom} ${prestataire.prenom} : ${validation.error}`,
        400
      );
    }

    await prisma.prestataireServiceSecondaire.create({
      data: { id_prestataire: id, id_service: idService },
    });

    const service = secondaires.find((s) => s.id_service === idService);
    return NextResponse.json(
      { message: `Service « ${service?.nom} » ajouté à ${prestataire.nom} ${prestataire.prenom}` },
      { status: 201 }
    );
  } catch (error) {
    return handleApiError(error);
  }
}
