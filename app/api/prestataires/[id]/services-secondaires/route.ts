import { NextRequest, NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { requireRoles } from "@/lib/middleware/authMiddleware";
import { ROLES } from "@/lib/permissions";
import { handleApiError, AppError } from "@/lib/utils/errorHandler";
import { champsACompleter, validateDonnees } from "@/lib/validation/champsDynamiquesSchemas";
import { preparerServicesPrestataire, filtrerDonnees, champsOrigine, regrouperDonnees, repartirDonnees } from "@/lib/business/servicesPrestataire";

// POST /api/prestataires/[id]/services-secondaires — ajoute UN service secondaire à un prestataire
// existant (utilisé depuis l'affectation à une campagne : « ajouter ce service et affecter »).
// Mêmes règles que la fiche : même famille que le service principal, champs personnalisés
// obligatoires renseignés. S'il en manque, la réponse 400 les liste (details.code =
// "CHAMPS_A_COMPLETER") et le même appel peut être renvoyé avec leurs valeurs dans `donnees`. Seuls ces
// champs sont acceptés : modifier une valeur déjà valide reste réservé à la fiche (prestataires.modification).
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

    // Une information déjà donnée pour un autre service n'est pas redemandée (champs regroupés).
    const existantes = (prestataire.donnees as Record<string, unknown> | null) ?? {};
    const donnees = regrouperDonnees(champs, filtrerDonnees(existantes, champsOrigine(champs)));
    const manquants = champsACompleter(champs, donnees);
    const saisie = body?.donnees && typeof body.donnees === "object" && !Array.isArray(body.donnees) ? body.donnees : {};
    const complements = filtrerDonnees(saisie, manquants.map((m) => m.champ));
    const validation = validateDonnees(champs, { ...donnees, ...complements });
    if (!validation.success) {
      throw new AppError(
        `Informations à compléter pour ${prestataire.nom} ${prestataire.prenom} : ${validation.error}`,
        400,
        {
          code: "CHAMPS_A_COMPLETER",
          champs: manquants.map(({ champ, valeur_proposee }) => ({
            id_champ_prestataire: champ.id_champ_prestataire,
            cle: champ.cle,
            label: champ.label,
            type_champ: champ.type_champ,
            unite: champ.unite,
            obligatoire: champ.obligatoire,
            ordre: champ.ordre,
            options: champ.options,
            actif: champ.actif,
            valeur_proposee,
          })),
        }
      );
    }

    // Fiche complétée et service ajouté ensemble, ou rien. Les autres valeurs de `donnees` sont conservées.
    const aEnregistrer = repartirDonnees(champs, existantes, validation.data, Object.keys(complements));
    const donneesModifiees = Object.keys(aEnregistrer).length !== Object.keys(existantes).length
      || Object.entries(aEnregistrer).some(([cle, valeur]) => existantes[cle] !== valeur);
    await prisma.$transaction(async (tx) => {
      if (donneesModifiees) {
        await tx.prestataire.update({
          where: { id_prestataire: id },
          data: { donnees: aEnregistrer as Prisma.InputJsonValue },
        });
      }
      await tx.prestataireServiceSecondaire.create({
        data: { id_prestataire: id, id_service: idService },
      });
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
