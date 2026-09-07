import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";

type Client = typeof prisma | Prisma.TransactionClient;

// Se base sur le plus grand numéro DÉJÀ ATTRIBUÉ cette année (pas sur un count()) : une suppression
// de campagne au milieu de la séquence laisse un trou, et un simple count()+1 réattribue alors un
// numéro encore utilisé par une campagne plus récente → violation de la contrainte unique sur
// numero_campagne (voir HISTORIQUE.md).
export async function genererNumeroMere(client: Client, dateCreation: Date): Promise<string> {
  const annee = dateCreation.getFullYear();
  const prefix = `RP-CAMP-${annee}-`;
  const existantes = await client.campagne.findMany({
    where: { numero_campagne: { startsWith: prefix }, id_campagne_parent: null },
    select: { numero_campagne: true },
  });
  const dernierIndex = existantes.reduce((max, { numero_campagne }) => {
    const suffixe = numero_campagne?.slice(prefix.length);
    const valeur = suffixe && /^\d+$/.test(suffixe) ? parseInt(suffixe, 10) : 0;
    return Math.max(max, valeur);
  }, 0);
  return `${prefix}${String(dernierIndex + 1).padStart(4, "0")}`;
}

function numeroRacine(numero: string): string {
  return numero.replace(/-R\d+$/, "");
}

// Retourne le numéro formaté ET l'index brut (réutilisé pour numéroter le nom de la campagne
// renouvelée, cf. lib/business/renewal.ts — même comptage, une seule source de vérité).
export async function genererNumeroRenouvellement(
  client: Client,
  numeroOriginal: string
): Promise<{ numero: string; index: number }> {
  const racine = numeroRacine(numeroOriginal);
  const existants = await client.campagne.findMany({
    where: { numero_campagne: { startsWith: `${racine}-R` } },
    select: { numero_campagne: true },
  });
  const dernierIndex = existants.reduce((max, { numero_campagne }) => {
    const match = numero_campagne?.match(/-R(\d+)$/);
    const valeur = match ? parseInt(match[1], 10) : 0;
    return Math.max(max, valeur);
  }, 0);
  const index = dernierIndex + 1;
  return { numero: `${racine}-R${index}`, index };
}

// Filet de sécurité pour le cas résiduel de deux créations concurrentes calculant le même
// "dernier numéro + 1" avant que l'une des deux n'ait validé sa transaction : on retente le calcul
// (qui verra alors le numéro fraîchement pris) plutôt que de remonter l'erreur générique
// "Un enregistrement avec ces données existe déjà" à l'utilisateur.
export async function creerAvecNumeroUnique<T>(tenter: () => Promise<T>, maxEssais = 3): Promise<T> {
  for (let essai = 1; essai <= maxEssais; essai++) {
    try {
      return await tenter();
    } catch (error) {
      const collisionNumero =
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === "P2002" &&
        (error.meta?.target as string[] | undefined)?.includes("numero_campagne");
      if (!collisionNumero || essai === maxEssais) throw error;
    }
  }
  throw new Error("unreachable");
}
