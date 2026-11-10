import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { verifyIntegrationKeyAsync } from "@/lib/integrationAuth";

// GET /api/integration/campagnes?id_proforma=xxx
// Liste les campagnes liées à une proforma donnée, pour l'app proforma (une proforma peut être
// référencée par plusieurs campagnes ; chaque campagne ne référence qu'une seule proforma).
export async function GET(request: NextRequest) {
  const authError = await verifyIntegrationKeyAsync(request, { requiredPermission: "campagnes.lecture" });
  if (authError) return authError;

  const { searchParams } = new URL(request.url);
  const id_proforma = searchParams.get("id_proforma");

  if (!id_proforma) {
    return NextResponse.json({ error: "Paramètre id_proforma requis" }, { status: 400 });
  }

  try {
    const campagnes = await prisma.campagne.findMany({
      where: { id_proforma },
      select: {
        id_campagne: true,
        nom_campagne: true,
        numero_campagne: true,
        status: true,
        date_debut: true,
        date_fin: true,
      },
      orderBy: { date_debut: "desc" },
    });

    return NextResponse.json(
      campagnes.map((c) => ({
        id: c.id_campagne,
        nom: c.nom_campagne,
        numero: c.numero_campagne,
        statut: c.status,
        dateDebut: c.date_debut,
        dateFin: c.date_fin,
      }))
    );
  } catch (error) {
    console.error("Erreur API intégration - liste campagnes par proforma:", error);
    return NextResponse.json({ error: "Erreur interne du serveur" }, { status: 500 });
  }
}
