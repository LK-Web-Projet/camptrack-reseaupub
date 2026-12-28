import { UserType, type Prisma, type PrismaClient } from "@prisma/client";
import { AppError } from "@/lib/utils/errorHandler";

/**
 * Lien entre une fiche prestataire et le compte superviseur de la même personne (chef d'équipe qui
 * supervise des campagnes et y participe). Un compte n'est relié qu'à une seule fiche.
 */

type Db = Pick<PrismaClient, "user"> | Pick<Prisma.TransactionClient, "user">;

/** Refuse un compte introuvable, désactivé, qui n'est pas superviseur, ou déjà relié à une autre fiche. */
export async function verifierLienSuperviseur(db: Db, idUtilisateur: string, idPrestataire?: string): Promise<void> {
  const user = await db.user.findUnique({
    where: { id_user: idUtilisateur },
    select: {
      type_user: true,
      is_active: true,
      fiche_prestataire: { select: { id_prestataire: true, nom: true, prenom: true } },
    },
  });
  if (!user) throw new AppError("Superviseur non trouvé", 404);
  if (user.type_user !== UserType.SUPERVISEUR_CAMPAGNE) {
    throw new AppError("Le compte choisi n'est pas un superviseur de campagne", 400);
  }
  if (!user.is_active) throw new AppError("Ce superviseur est désactivé", 400);
  const fiche = user.fiche_prestataire;
  if (fiche && fiche.id_prestataire !== idPrestataire) {
    throw new AppError(`Ce superviseur est déjà relié à la fiche de ${fiche.nom} ${fiche.prenom}`, 409);
  }
}

/** Lien à garder quand deux fiches sont fusionnées. Refuse si elles désignent deux superviseurs différents. */
export function lienApresFusion(garde: string | null, doublon: string | null): string | null {
  if (garde && doublon && garde !== doublon) {
    throw new AppError(
      "Fusion impossible : les deux fiches sont reliées à deux superviseurs différents. Retirez d'abord l'un des deux liens.",
      409
    );
  }
  return garde ?? doublon;
}
