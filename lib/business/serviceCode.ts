import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";

type Client = typeof prisma | Prisma.TransactionClient;

export const PREFIXE_CODE_SERVICE = "SRV-";

/** Prochain code à partir du plus grand numéro déjà attribué (même raison que numeroCampagne.ts : un
 *  count()+1 réattribuerait un code encore pris après une suppression). */
export function prochainCodeService(codesExistants: (string | null | undefined)[]): string {
  const dernier = codesExistants.reduce<number>((max, code) => {
    const suffixe = code?.startsWith(PREFIXE_CODE_SERVICE) ? code.slice(PREFIXE_CODE_SERVICE.length) : "";
    return /^\d+$/.test(suffixe) ? Math.max(max, parseInt(suffixe, 10)) : max;
  }, 0);
  return `${PREFIXE_CODE_SERVICE}${String(dernier + 1).padStart(3, "0")}`;
}

export async function genererCodeService(client: Client): Promise<string> {
  const services = await client.service.findMany({
    where: { code: { startsWith: PREFIXE_CODE_SERVICE } },
    select: { code: true },
  });
  return prochainCodeService(services.map((s) => s.code));
}

/** Retente la création si deux services ont calculé le même code en même temps. */
export async function creerAvecCodeServiceUnique<T>(tenter: () => Promise<T>, maxEssais = 3): Promise<T> {
  for (let essai = 1; essai <= maxEssais; essai++) {
    try {
      return await tenter();
    } catch (error) {
      const collision =
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === "P2002" &&
        (error.meta?.target as string[] | undefined)?.includes("code");
      if (!collision || essai === maxEssais) throw error;
    }
  }
  throw new Error("unreachable");
}
