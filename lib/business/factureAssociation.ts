import type { Prisma } from "@prisma/client";
import { AppError } from "@/lib/utils/errorHandler";

/**
 * Vérifie, avant de les rattacher à la facture `idFacture` (null = facture en cours de création), que
 * les paiements existent et ne sont pas déjà sur une AUTRE facture. Sans ce contrôle, l'association
 * déplaçait le paiement d'une facture à l'autre sans prévenir, et la première perdait sa pièce.
 * Pour changer de facture : retirer d'abord le paiement de l'ancienne.
 */
export async function verifierPaiementsAssociables(
  tx: Prisma.TransactionClient,
  idFacture: string | null,
  idsPrestataire: unknown,
  idsSuperviseur: unknown
) {
  const prestataires = listeIds(idsPrestataire, "paiements prestataires");
  const superviseurs = listeIds(idsSuperviseur, "paiements superviseurs");

  if (prestataires.length > 0) {
    const trouves = await tx.paiementPrestataire.findMany({
      where: { id_paiement: { in: prestataires } },
      select: {
        id_paiement: true,
        id_facture: true,
        facture: { select: { numero_facture: true } },
        affectation: { select: { prestataire: { select: { nom: true, prenom: true } } } },
      },
    });
    if (trouves.length !== prestataires.length) {
      throw new AppError(`${prestataires.length - trouves.length} paiement(s) prestataire introuvable(s). Rechargez la page.`, 400);
    }
    const ailleurs = trouves.filter((p) => p.id_facture && p.id_facture !== idFacture);
    if (ailleurs.length > 0) {
      const detail = ailleurs
        .slice(0, 5)
        .map((p) => `${p.affectation.prestataire.nom} ${p.affectation.prestataire.prenom} (facture ${p.facture?.numero_facture})`)
        .join(", ");
      throw new AppError(
        `${ailleurs.length} paiement(s) sont déjà rattachés à une autre facture : ${detail}${ailleurs.length > 5 ? "…" : ""}. Retirez-les d'abord de cette facture.`,
        409
      );
    }
  }

  if (superviseurs.length > 0) {
    const trouves = await tx.paiementSuperviseur.findMany({
      where: { id_paiement_superviseur: { in: superviseurs } },
      select: {
        id_paiement_superviseur: true,
        id_facture: true,
        facture: { select: { numero_facture: true } },
        superviseur: { select: { nom: true, prenom: true } },
      },
    });
    if (trouves.length !== superviseurs.length) {
      throw new AppError(`${superviseurs.length - trouves.length} paiement(s) superviseur introuvable(s). Rechargez la page.`, 400);
    }
    const ailleurs = trouves.filter((p) => p.id_facture && p.id_facture !== idFacture);
    if (ailleurs.length > 0) {
      const detail = ailleurs
        .slice(0, 5)
        .map((p) => `${p.superviseur.nom} ${p.superviseur.prenom} (facture ${p.facture?.numero_facture})`)
        .join(", ");
      throw new AppError(
        `${ailleurs.length} paiement(s) superviseur sont déjà rattachés à une autre facture : ${detail}${ailleurs.length > 5 ? "…" : ""}. Retirez-les d'abord de cette facture.`,
        409
      );
    }
  }

  return { prestataires, superviseurs };
}

function listeIds(valeur: unknown, libelle: string): string[] {
  if (valeur === undefined || valeur === null) return [];
  if (!Array.isArray(valeur) || valeur.some((id) => typeof id !== "string")) {
    throw new AppError(`Liste de ${libelle} invalide`, 400);
  }
  return [...new Set(valeur as string[])];
}
