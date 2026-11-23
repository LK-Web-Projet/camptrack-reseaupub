import { prisma } from "@/lib/prisma";
import { AppError } from "@/lib/utils/errorHandler";
import { filtreCampagnesVisibles } from "@/lib/rbac/perimetreCampagnes";
import { construireRapportCampagne } from "@/lib/business/rapportCampagne";
import { fusionnerRapportGlobal } from "@/lib/business/fusionRapportGlobal";
import type { FicheSaisie } from "@/lib/fiche-suivi";

/** Champs de la fiche globale renvoyés au front (pré-remplissage + « dernière modification »). */
export const SELECTION_FICHE_GLOBALE = {
    heure_debut: true,
    heure_fin: true,
    itineraire: true,
    materiel: true,
    etat_avant: true,
    etat_apres: true,
    flux: true,
    visibilite: true,
    reaction_public: true,
    incidents: true,
    recommandations: true,
    retards: true,
    commentaire: true,
    updated_at: true,
    utilisateur: { select: { nom: true, prenom: true } },
} as const;

/**
 * Vérifie que la campagne est une campagne d'origine d'un service sans véhicule : seules celles-là
 * ont un rapport global. Lève une AppError explicite sinon.
 */
export async function verifierCampagneOrigineSansVehicule(idCampagne: string) {
    const campagne = await prisma.campagne.findUnique({
        where: { id_campagne: idCampagne },
        select: { id_campagne: true, id_campagne_parent: true, service: { select: { necessite_vehicule: true } } },
    });
    if (!campagne) throw new AppError("Campagne non trouvée", 404);
    if (campagne.id_campagne_parent) {
        throw new AppError("Le rapport global se génère depuis la campagne d'origine, pas depuis un renouvellement", 400);
    }
    if (campagne.service?.necessite_vehicule !== false) {
        throw new AppError("Le rapport global est réservé aux services sans véhicule", 400);
    }
    return campagne;
}

/**
 * Identifiants de tous les renouvellements d'une campagne, y compris les renouvellements de
 * renouvellements (un renouvellement peut lui-même être renouvelé).
 */
export async function idsRenouvellements(idOrigine: string): Promise<string[]> {
    const vus = new Set<string>([idOrigine]);
    let niveau = [idOrigine];
    while (niveau.length > 0) {
        const enfants = await prisma.campagne.findMany({
            where: { id_campagne_parent: { in: niveau } },
            select: { id_campagne: true },
        });
        // Garde-fou contre une boucle dans les données (parent qui pointerait vers un descendant)
        niveau = enfants.map((e) => e.id_campagne).filter((id) => !vus.has(id));
        niveau.forEach((id) => vus.add(id));
    }
    vus.delete(idOrigine);
    return [...vus];
}

/**
 * Données du rapport global : la campagne d'origine puis ses renouvellements par date de début.
 * Renouvellements annulés exclus. Un rôle restreint (superviseur) doit voir TOUS les renouvellements
 * retenus : un rapport client global partiel serait faux sans que rien ne le signale, il est refusé.
 * L'accès à la campagne d'origine est vérifié par la route (requireCampagneLecture).
 */
export async function construireRapportGlobal(
    idOrigine: string,
    baseUrl: string,
    user: Parameters<typeof filtreCampagnesVisibles>[0]
) {
    await verifierCampagneOrigineSansVehicule(idOrigine);

    const idsEnfants = await idsRenouvellements(idOrigine);
    if (idsEnfants.length === 0) {
        throw new AppError("Cette campagne n'a pas encore de renouvellement : utilisez le rapport client habituel", 400);
    }
    const ordre = [{ date_debut: "asc" as const }, { date_creation: "asc" as const }];
    const nonAnnules = { id_campagne: { in: idsEnfants }, status: { not: "ANNULEE" as const } };
    const [renouvellements, nbVisibles] = await Promise.all([
        prisma.campagne.findMany({ where: nonAnnules, select: { id_campagne: true }, orderBy: ordre }),
        prisma.campagne.count({ where: { AND: [nonAnnules, filtreCampagnesVisibles(user)] } }),
    ]);
    if (renouvellements.length === 0) {
        throw new AppError("Tous les renouvellements de cette campagne sont annulés : utilisez le rapport client habituel", 400);
    }
    if (nbVisibles < renouvellements.length) {
        throw new AppError(
            "Certains renouvellements de cette campagne sont suivis par un autre superviseur : le rapport global doit être généré par un administrateur",
            403
        );
    }

    // Une période après l'autre : chaque construction lance déjà plusieurs requêtes en parallèle.
    const periodes = [];
    for (const id of [idOrigine, ...renouvellements.map((r) => r.id_campagne)]) {
        periodes.push(await construireRapportCampagne(id, baseUrl, { avecSaisie: false }));
    }

    const saisie = await prisma.ficheSuiviGlobale.findUnique({
        where: { id_campagne: idOrigine },
        select: SELECTION_FICHE_GLOBALE,
    });

    // flux est validé à l'écriture (normaliserSaisie) : la valeur lue est bien un Flux
    return fusionnerRapportGlobal(periodes, saisie as FicheSaisie | null);
}
