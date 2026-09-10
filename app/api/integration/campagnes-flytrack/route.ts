import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { verifyIntegrationKey } from "@/lib/integrationAuth";

// GET /api/integration/campagnes-flytrack
// Liste les campagnes dont le service correspond à une collecte de contacts sur le
// terrain (distribution de flyers, animation commerciale), pour l'app FlyTrack —
// qui affiche/synchronise ces campagnes pour que ses agents y collectent des contacts.
const SERVICES_FLYTRACK = ["DISTRIBUTION FLYERS", "ANIMATION COMMERCIALE"];

export async function GET(request: NextRequest) {
  const authError = verifyIntegrationKey(request);
  if (authError) return authError;

  try {
    const campagnes = await prisma.campagne.findMany({
      where: {
        service: { nom: { in: SERVICES_FLYTRACK, mode: "insensitive" } },
      },
      select: {
        id_campagne: true,
        nom_campagne: true,
        numero_campagne: true,
        status: true,
        date_debut: true,
        date_fin: true,
        service: { select: { nom: true } },
        lieu: { select: { nom: true, ville: true } },
        client: { select: { entreprise: true } },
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
        service: c.service.nom,
        lieu: { nom: c.lieu.nom, ville: c.lieu.ville },
        client: c.client.entreprise,
      }))
    );
  } catch (error) {
    console.error("Erreur API intégration - campagnes FlyTrack:", error);
    return NextResponse.json({ error: "Erreur interne du serveur" }, { status: 500 });
  }
}
