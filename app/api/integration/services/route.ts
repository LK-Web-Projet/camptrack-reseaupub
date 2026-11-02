import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { verifyIntegrationKeyAsync } from "@/lib/integrationAuth";

// GET /api/integration/services — pour l'app EquiTrack (formulaire de configuration des
// catégories : choix des services CampTrack auxquels une catégorie de matériel est restreinte).
export async function GET(request: NextRequest) {
  const authError = await verifyIntegrationKeyAsync(request, { requiredPermission: "services.lecture" });
  if (authError) return authError;

  try {
    const services = await prisma.service.findMany({
      select: { id_service: true, nom: true },
      orderBy: { nom: "asc" },
    });

    return NextResponse.json(services);
  } catch (error) {
    console.error("Erreur API intégration - liste services:", error);
    return NextResponse.json({ error: "Erreur interne du serveur" }, { status: 500 });
  }
}
