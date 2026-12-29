import type { PrismaClient } from "@prisma/client";
import { AppError } from "@/lib/utils/errorHandler";
import { reconcilierApresLien } from "@/lib/business/cumulRoles";

/**
 * Même lien que lienSuperviseur, réglé depuis le compte utilisateur : « cette personne est aussi le
 * prestataire … ». Le lien est porté par la fiche prestataire (Prestataire.id_utilisateur).
 */

/** Refuse une fiche introuvable ou déjà reliée à un autre superviseur. */
export async function verifierFicheLibre(prisma: Pick<PrismaClient, "prestataire">, idPrestataire: string, idUtilisateur?: string): Promise<void> {
  const fiche = await prisma.prestataire.findUnique({
    where: { id_prestataire: idPrestataire },
    select: { id_utilisateur: true, utilisateur: { select: { nom: true, prenom: true } } },
  });
  if (!fiche) throw new AppError("Prestataire non trouvé", 404);
  if (fiche.id_utilisateur && fiche.id_utilisateur !== idUtilisateur) {
    throw new AppError(`Ce prestataire est déjà relié au superviseur ${fiche.utilisateur?.nom} ${fiche.utilisateur?.prenom}`, 409);
  }
}

/**
 * Relie le compte à une fiche prestataire (null = retirer le lien), puis regroupe ou sépare ses paiements
 * en attente des campagnes non terminées. Renvoie les cas à régulariser à la main.
 */
export async function relierFiche(
  prisma: PrismaClient,
  idUtilisateur: string,
  idPrestataire: string | null,
  idAuteur: string
): Promise<string[]> {
  const actuelle = await prisma.prestataire.findUnique({ where: { id_utilisateur: idUtilisateur }, select: { id_prestataire: true } });
  const ancienne = actuelle?.id_prestataire ?? null;
  if (ancienne === idPrestataire) return [];
  if (idPrestataire) await verifierFicheLibre(prisma, idPrestataire, idUtilisateur);

  // L'ancien lien d'abord : un compte n'est relié qu'à une seule fiche
  await prisma.$transaction([
    ...(ancienne ? [prisma.prestataire.update({ where: { id_prestataire: ancienne }, data: { id_utilisateur: null } })] : []),
    ...(idPrestataire ? [prisma.prestataire.update({ where: { id_prestataire: idPrestataire }, data: { id_utilisateur: idUtilisateur } })] : []),
  ]);

  await prisma.auditLog
    .create({
      data: {
        user_id: idAuteur,
        action: "PRESTATAIRE_LIEN_SUPERVISEUR",
        ressource: `utilisateur:${idUtilisateur}`,
        details: { ancienne_fiche: ancienne, nouvelle_fiche: idPrestataire },
      },
    })
    .catch((e: unknown) => console.error("[UTILISATEUR] Échec de l'audit du lien prestataire", e));

  return [...new Set([
    ...(ancienne ? await reconcilierApresLien(prisma, ancienne, idUtilisateur) : []),
    ...(idPrestataire ? await reconcilierApresLien(prisma, idPrestataire, null) : []),
  ])];
}
