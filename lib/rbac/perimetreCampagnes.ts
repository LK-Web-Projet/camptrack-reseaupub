/**
 * Périmètre des campagnes d'un utilisateur dont le rôle est « restreint à ses campagnes »
 * (profil superviseur, réglage `restreindre_campagnes` du rôle).
 *
 *  - Lecture : les campagnes dont il est le superviseur actuel, plus celles qu'il a réellement
 *    supervisées avant un changement de superviseur (il garde un paiement superviseur non annulé
 *    sur la campagne : jours effectués). Les autres campagnes lui sont invisibles.
 *  - Écriture : uniquement les campagnes dont il est le superviseur actuel (requireCampagneEcriture).
 *
 * Les autres rôles (admin, contrôleur, opérationnel…) ne sont pas restreints : leurs permissions
 * suffisent.
 */
import { Prisma, StatutPaiement } from "@prisma/client";
import { prisma } from "@/lib/prisma";

interface UtilisateurAuth {
    id_user: string;
    type_user?: string | null;
    role?: { code?: string | null; restreindre_campagnes?: boolean | null } | null;
}

/** Vrai si l'utilisateur ne doit voir / modifier que ses propres campagnes. */
export function estRestreintASesCampagnes(user: UtilisateurAuth | null | undefined): boolean {
    if (!user) return true;
    const roleCode = user.role?.code || user.type_user;
    if (roleCode === "ADMIN") return false;
    return user.role?.restreindre_campagnes ?? user.type_user === "SUPERVISEUR_CAMPAGNE";
}

/** Condition Prisma « campagnes que ce superviseur a le droit de voir ». */
export function campagnesSuperviseesPar(idUser: string): Prisma.CampagneWhereInput {
    return {
        OR: [
            { id_superviseur: idUser },
            {
                paiements_superviseur: {
                    some: { id_superviseur: idUser, statut: { not: StatutPaiement.ANNULE } },
                },
            },
        ],
    };
}

/**
 * Filtre à ajouter au `where` d'une requête sur les campagnes : `{}` si l'utilisateur voit tout.
 * À combiner avec `AND` pour ne pas écraser un `OR` de recherche existant.
 */
export function filtreCampagnesVisibles(user: UtilisateurAuth | null | undefined): Prisma.CampagneWhereInput {
    if (!estRestreintASesCampagnes(user)) return {};
    if (!user) return { id_campagne: "__aucune__" };
    return campagnesSuperviseesPar(user.id_user);
}

/** Vrai si l'utilisateur peut consulter cette campagne précise. */
export async function peutVoirCampagne(user: UtilisateurAuth | null | undefined, idCampagne: string): Promise<boolean> {
    if (!estRestreintASesCampagnes(user)) return true;
    if (!user) return false;
    const trouvee = await prisma.campagne.findFirst({
        where: { id_campagne: idCampagne, ...campagnesSuperviseesPar(user.id_user) },
        select: { id_campagne: true },
    });
    return !!trouvee;
}
