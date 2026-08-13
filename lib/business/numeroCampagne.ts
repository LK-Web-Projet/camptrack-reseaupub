import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";

type Client = typeof prisma | Prisma.TransactionClient;

export async function genererNumeroMere(client: Client, dateCreation: Date): Promise<string> {
  const annee = dateCreation.getFullYear();
  const prefix = `RP-CAMP-${annee}-`;
  const count = await client.campagne.count({
    where: { numero_campagne: { startsWith: prefix }, id_campagne_parent: null },
  });
  return `${prefix}${String(count + 1).padStart(4, "0")}`;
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
  const count = await client.campagne.count({
    where: { numero_campagne: { startsWith: `${racine}-R` } },
  });
  const index = count + 1;
  return { numero: `${racine}-R${index}`, index };
}
