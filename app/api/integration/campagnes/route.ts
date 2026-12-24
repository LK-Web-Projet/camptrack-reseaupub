import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { verifyIntegrationKeyAsync } from "@/lib/integrationAuth";
import { handleApiError } from "@/lib/utils/errorHandler";
import { envoiCampagneSchema } from "@/lib/business/campagnesProformaRegles";
import { annulerCampagneProforma, recevoirCampagneProforma } from "@/lib/business/campagnesProforma";

const SELECT_CAMPAGNE = {
  id_campagne: true,
  nom_campagne: true,
  numero_campagne: true,
  status: true,
  date_debut: true,
  date_fin: true,
  id_proforma: true,
  cle_integration: true,
  quantite_service: true,
  nbr_prestataire: true,
  type_campagne: true,
  duree_prevue: true,
  unite_duree: true,
  service: { select: { id_service: true, nom: true } },
} as const;

// GET /api/integration/campagnes?id_proforma=xxx
//   Campagnes liées à une proforma (une proforma peut être référencée par plusieurs campagnes ; chaque
//   campagne ne référence qu'une seule proforma). `avec_a_planifier=1` : ajoute les campagnes encore
//   « à planifier » de cette proforma (sans dates, `a_planifier: true`).
// GET /api/integration/campagnes?id_client_proforma=xxx
//   Campagnes du client Proforma (fiche CampTrack reliée), pour « Joindre à une campagne existante ».
// GET /api/integration/campagnes?recherche=texte
//   Campagnes non annulées dont le numéro ou le nom contient le texte (20 au plus), pour joindre une
//   campagne dont la fiche client n’est pas encore reliée à Proforma.
export async function GET(request: NextRequest) {
  const authError = await verifyIntegrationKeyAsync(request, { requiredPermission: "campagnes.lecture" });
  if (authError) return authError;

  const { searchParams } = new URL(request.url);
  const id_proforma = searchParams.get("id_proforma");
  const id_client_proforma = searchParams.get("id_client_proforma");
  const avecAPlanifier = searchParams.get("avec_a_planifier") === "1";
  const recherche = (searchParams.get("recherche") ?? "").trim().slice(0, 100);

  if (!id_proforma && !id_client_proforma && recherche.length < 2) {
    return NextResponse.json({ error: "Paramètre id_proforma, id_client_proforma ou recherche (2 caractères au moins) requis" }, { status: 400 });
  }

  try {
    const campagnes = await prisma.campagne.findMany({
      where: id_proforma
        ? { id_proforma }
        : id_client_proforma
          ? { client: { id_client_proforma } }
          : {
              status: { not: "ANNULEE" },
              OR: [
                { numero_campagne: { contains: recherche, mode: "insensitive" } },
                { nom_campagne: { contains: recherche, mode: "insensitive" } },
              ],
            },
      select: SELECT_CAMPAGNE,
      orderBy: { date_debut: "desc" },
      take: id_proforma ? undefined : id_client_proforma ? 100 : 20,
    });

    const liste: Record<string, unknown>[] = campagnes.map((c) => ({
      id: c.id_campagne,
      nom: c.nom_campagne,
      numero: c.numero_campagne,
      statut: c.status,
      dateDebut: c.date_debut,
      dateFin: c.date_fin,
      idProforma: c.id_proforma,
      cle: c.cle_integration,
      service: c.service ? { id: c.service.id_service, nom: c.service.nom } : null,
      quantite: c.quantite_service,
      nbPrestataires: c.nbr_prestataire,
      type: c.type_campagne,
      duree: c.duree_prevue && c.unite_duree ? { valeur: c.duree_prevue, unite: c.unite_duree } : null,
      a_planifier: false,
    }));

    if (avecAPlanifier && id_proforma) {
      const enAttente = await prisma.campagneAPlanifier.findMany({
        where: { id_proforma },
        include: { service: { select: { id_service: true, nom: true } } },
        orderBy: { date_creation: "asc" },
      });
      liste.push(
        ...enAttente.map((a) => ({
          id: a.id_a_planifier,
          nom: a.nom_campagne,
          numero: null,
          statut: "A_PLANIFIER",
          dateDebut: null,
          dateFin: null,
          idProforma: a.id_proforma,
          cle: a.cle_integration,
          service: { id: a.service.id_service, nom: a.service.nom },
          quantite: a.quantite_service,
          nbPrestataires: a.nbr_prestataire,
          type: a.type_campagne,
          duree: a.duree_prevue && a.unite_duree ? { valeur: a.duree_prevue, unite: a.unite_duree } : null,
          a_planifier: true,
        }))
      );
    }

    return NextResponse.json(liste);
  } catch (error) {
    console.error("Erreur API intégration - liste campagnes:", error);
    return NextResponse.json({ error: "Erreur interne du serveur" }, { status: 500 });
  }
}

// POST /api/integration/campagnes — campagne envoyée par Proforma à la validation d'une proforma (une
// par service et par durée). Datée → créée ; sans date → « à planifier ». La même `cle` renvoyée met à
// jour ce qui peut l'être (jamais deux campagnes). Réponse : `resultat` CREEE | A_PLANIFIER |
// MISE_A_JOUR | INCHANGEE | NON_APPLIQUEE (campagne déjà commencée : responsables prévenus).
export async function POST(request: NextRequest) {
  const authError = await verifyIntegrationKeyAsync(request, { requiredPermission: "campagnes.ecriture" });
  if (authError) return authError;

  try {
    const validation = envoiCampagneSchema.safeParse(await request.json().catch(() => null));
    if (!validation.success) {
      const premier = validation.error.issues[0];
      return NextResponse.json(
        { error: `Campagne invalide${premier?.path.length ? ` (${premier.path.join(".")})` : ""} : ${premier?.message ?? "données manquantes"}` },
        { status: 400 }
      );
    }
    const resultat = await recevoirCampagneProforma(validation.data);
    return NextResponse.json(resultat, { status: resultat.resultat === "CREEE" || resultat.resultat === "A_PLANIFIER" ? 201 : 200 });
  } catch (error) {
    return handleApiError(error);
  }
}

// DELETE /api/integration/campagnes?cle=xxx&motif=... — proforma annulée (ou service retiré) : retire
// la campagne à planifier, ou annule la campagne encore « Planifiée » sans prestataire. Sinon rien ne
// change (`NON_APPLIQUEE`) et les responsables sont prévenus. Toujours sans erreur si la clé est inconnue.
export async function DELETE(request: NextRequest) {
  const authError = await verifyIntegrationKeyAsync(request, { requiredPermission: "campagnes.ecriture" });
  if (authError) return authError;

  const { searchParams } = new URL(request.url);
  const cle = searchParams.get("cle")?.trim();
  if (!cle) return NextResponse.json({ error: "Paramètre cle requis" }, { status: 400 });

  try {
    const resultat = await annulerCampagneProforma(cle, searchParams.get("motif")?.slice(0, 300) || null);
    return NextResponse.json(resultat);
  } catch (error) {
    return handleApiError(error);
  }
}
