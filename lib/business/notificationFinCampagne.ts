import { prisma } from "@/lib/prisma";
import { destinatairesCampagne, idsResponsablesCampagnes } from "@/lib/business/responsablesCampagnes";

/**
 * Prévient que des campagnes viennent de passer en TERMINEE : le superviseur, sinon le gestionnaire,
 * sinon les responsables des campagnes. À appeler après la transaction de clôture, avec les seules
 * campagnes qui viennent de changer de statut. Un échec est journalisé, jamais bloquant.
 */
export async function notifierCampagnesTerminees(idsCampagnes: string[]): Promise<void> {
  if (idsCampagnes.length === 0) return;
  try {
    const campagnes = await prisma.campagne.findMany({
      where: { id_campagne: { in: idsCampagnes } },
      select: { id_campagne: true, nom_campagne: true, id_superviseur: true, id_gestionnaire: true },
    });

    let responsables: Promise<string[]> | null = null;
    const chargerResponsables = () => (responsables ??= idsResponsablesCampagnes());

    const data = [];
    for (const c of campagnes) {
      for (const user_id of await destinatairesCampagne(c, chargerResponsables)) {
        data.push({
          type: "CAMPAGNE_TERMINEE" as const,
          user_id,
          entity_type: "CAMPAGNE",
          entity_id: c.id_campagne,
          title: "Campagne terminée",
          message: `La campagne « ${c.nom_campagne} » est terminée.`,
          action_url: `/dashboard/campagnes/${c.id_campagne}`,
        });
      }
    }
    if (data.length > 0) await prisma.notification.createMany({ data });
  } catch (error) {
    console.error("Notification de fin de campagne (non bloquant) :", error);
  }
}
