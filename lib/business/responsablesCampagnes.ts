import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";

type Db = typeof prisma | Prisma.TransactionClient;

/** Droit qui fait d'un compte un « responsable des campagnes » (création de campagnes). */
export const DROIT_RESPONSABLE_CAMPAGNES = "campagnes.ecriture";

/**
 * Comptes actifs qui gèrent les campagnes : administrateurs, et rôles actifs qui ont le droit « Créer
 * une campagne ». Ce sont eux qui reçoivent les campagnes arrivées de Proforma (« à planifier »), et les
 * rappels d'une campagne qui n'a encore ni superviseur ni gestionnaire.
 */
export async function idsResponsablesCampagnes(db: Db = prisma): Promise<string[]> {
  const comptes = await db.user.findMany({
    where: {
      is_active: true,
      est_agent_ia: false,
      role: {
        is_active: true,
        OR: [{ code: "ADMIN" }, { permissions: { some: { permission: { code: DROIT_RESPONSABLE_CAMPAGNES } } } }],
      },
    },
    select: { id_user: true },
  });
  return comptes.map((c) => c.id_user);
}

/**
 * Qui prévenir pour une campagne : son superviseur, sinon son gestionnaire, sinon (campagne venue de
 * Proforma, encore sans l'un ni l'autre) les responsables des campagnes. `responsables` est chargé une
 * seule fois par l'appelant, seulement s'il en a besoin.
 */
export async function destinatairesCampagne(
  campagne: { id_superviseur: string | null; id_gestionnaire: string | null },
  responsables: () => Promise<string[]>
): Promise<string[]> {
  const direct = campagne.id_superviseur || campagne.id_gestionnaire;
  return direct ? [direct] : responsables();
}
