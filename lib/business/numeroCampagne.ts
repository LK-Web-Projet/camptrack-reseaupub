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

export async function genererNumeroRenouvellement(client: Client, numeroOriginal: string): Promise<string> {
  const racine = numeroRacine(numeroOriginal);
  const count = await client.campagne.count({
    where: { numero_campagne: { startsWith: `${racine}-R` } },
  });
  return `${racine}-R${count + 1}`;
}
