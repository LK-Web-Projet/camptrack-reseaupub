import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { verifyIntegrationKeyAsync } from "@/lib/integrationAuth";

// GET /api/integration/campagnes-flytrack
// Liste les campagnes dont le service correspond à une collecte de contacts sur le
// terrain (distribution de flyers, animation commerciale), pour l'app FlyTrack —
// qui affiche/synchronise ces campagnes pour que ses agents y collectent des contacts.
const SERVICES_FLYTRACK = ["DISTRIBUTION FLYERS", "ANIMATION COMMERCIALE"];

export async function GET(request: NextRequest) {
  const authError = await verifyIntegrationKeyAsync(request, { requiredPermission: "campagnes.lecture" });
  if (authError) return authError;

  try {
    // Uniquement les campagnes mères (pas de campagne parent) : les renouvellements
    // (cf. lib/business/renewal.ts) sont de simples prolongations de la même
    // campagne, pas des campagnes distinctes du point de vue de FlyTrack.
    const racines = await prisma.campagne.findMany({
      where: {
        id_campagne_parent: null,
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

    // Un renouvellement peut lui-même être renouvelé (chaîne à plusieurs niveaux,
    // pas seulement des enfants directs de la mère — voir app/api/campagnes/tree
    // qui gère le même cas). On récupère donc tous les id_campagne_parent du même
    // service pour compter récursivement toute la descendance de chaque racine.
    const toutes = await prisma.campagne.findMany({
      where: { service: { nom: { in: SERVICES_FLYTRACK, mode: "insensitive" } } },
      select: { id_campagne: true, id_campagne_parent: true },
    });
    const enfantsParParent = new Map<string, string[]>();
    for (const c of toutes) {
      if (!c.id_campagne_parent) continue;
      const liste = enfantsParParent.get(c.id_campagne_parent) ?? [];
      liste.push(c.id_campagne);
      enfantsParParent.set(c.id_campagne_parent, liste);
    }
    function compterDescendants(id: string): number {
      const enfants = enfantsParParent.get(id) ?? [];
      return enfants.reduce((total, enfantId) => total + 1 + compterDescendants(enfantId), 0);
    }

    return NextResponse.json(
      racines.map((c) => ({
        id: c.id_campagne,
        nom: c.nom_campagne,
        numero: c.numero_campagne,
        statut: c.status,
        dateDebut: c.date_debut,
        dateFin: c.date_fin,
        service: c.service.nom,
        lieu: { nom: c.lieu.nom, ville: c.lieu.ville },
        client: c.client.entreprise,
        // Campagne mère + tous ses renouvellements = nombre de jours réalisés.
        joursRealises: 1 + compterDescendants(c.id_campagne),
      }))
    );
  } catch (error) {
    console.error("Erreur API intégration - campagnes FlyTrack:", error);
    return NextResponse.json({ error: "Erreur interne du serveur" }, { status: 500 });
  }
}
