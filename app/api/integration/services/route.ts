import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { verifyIntegrationKeyAsync } from "@/lib/integrationAuth";

// GET /api/integration/services — pour l'app EquiTrack (formulaire de configuration des
// catégories : choix des services CampTrack auxquels une catégorie de matériel est restreinte) et
// pour Proforma (services de campagne choisis à la validation d'une proforma : CampTrack est la
// seule source de cette liste, Proforma en garde une copie avec nos id_service).
export async function GET(request: NextRequest) {
  const authError = await verifyIntegrationKeyAsync(request, { requiredPermission: "services.lecture" });
  if (authError) return authError;

  try {
    const services = await prisma.service.findMany({
      select: { id_service: true, nom: true, description: true },
      orderBy: { nom: "asc" },
    });

    return NextResponse.json(services);
  } catch (error) {
    console.error("Erreur API intégration - liste services:", error);
    return NextResponse.json({ error: "Erreur interne du serveur" }, { status: 500 });
  }
}
