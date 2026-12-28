/**
 * Fiche client CampTrack d'un client Proforma (Proforma est la source des clients).
 *
 * À la création d'une campagne, quand on choisit la proforma, le client se remplit tout seul :
 * - fiche déjà reliée à ce client Proforma : elle est prise ;
 * - sinon, fiches non reliées qui lui ressemblent (même e-mail, ou nom d'entreprise proche) : on demande
 *   si c'est bien la même, puis on la relie ;
 * - sinon (ou si ce n'est aucune d'elles) : une fiche est créée depuis Proforma et reliée.
 */

import { Prisma } from "@prisma/client";
import { AppError } from "@/lib/utils/errorHandler";
import { normaliserTexte, type ClientProforma } from "@/lib/business/campagnesProformaRegles";

type Db = Prisma.TransactionClient;

export const SELECT_CLIENT_RESUME = {
  id_client: true,
  nom: true,
  prenom: true,
  entreprise: true,
  mail: true,
  contact: true,
  type_client: true,
  id_client_proforma: true,
} as const;

export type ClientResume = Prisma.ClientGetPayload<{ select: typeof SELECT_CLIENT_RESUME }>;
export type RaisonCandidat = "EMAIL" | "NOM";

/** Nombre maximal de fiches proposées. */
const CANDIDATS_MAX = 5;

/** Les deux noms se ressemblent : identiques une fois simplifiés, ou l'un contient l'autre (4 lettres au moins). */
export function nomsProches(a: string | null | undefined, b: string | null | undefined): boolean {
  const x = normaliserTexte(a);
  const y = normaliserTexte(b);
  if (!x || !y) return false;
  if (x === y) return true;
  const [court, long] = x.length <= y.length ? [x, y] : [y, x];
  return court.length >= 4 && long.includes(court);
}

/**
 * Fiche reliée au client Proforma, ou fiches non reliées qui lui ressemblent : même e-mail d'abord, puis
 * nom d'entreprise proche (5 au plus).
 */
export async function chercherClientPourProforma(
  db: Db,
  client: ClientProforma
): Promise<{ relie: ClientResume | null; candidats: (ClientResume & { raison: RaisonCandidat })[] }> {
  const relie = await db.client.findUnique({ where: { id_client_proforma: client.id }, select: SELECT_CLIENT_RESUME });
  if (relie) return { relie, candidats: [] };

  const candidats: (ClientResume & { raison: RaisonCandidat })[] = [];
  const email = client.email?.trim().toLowerCase() || null;
  if (email) {
    const parEmail = await db.client.findMany({
      where: { id_client_proforma: null, mail: { equals: email, mode: "insensitive" } },
      select: SELECT_CLIENT_RESUME,
      take: CANDIDATS_MAX,
    });
    candidats.push(...parEmail.map((c) => ({ ...c, raison: "EMAIL" as const })));
  }
  const nonRelies = await db.client.findMany({ where: { id_client_proforma: null }, select: SELECT_CLIENT_RESUME });
  const nom = normaliserTexte(client.nom);
  const parNom = nonRelies
    .filter((c) => !candidats.some((x) => x.id_client === c.id_client) && nomsProches(c.entreprise, client.nom))
    // Nom identique d'abord.
    .sort((a, b) => Number(normaliserTexte(b.entreprise) === nom) - Number(normaliserTexte(a.entreprise) === nom));
  candidats.push(...parNom.map((c) => ({ ...c, raison: "NOM" as const })));
  return { relie: null, candidats: candidats.slice(0, CANDIDATS_MAX) };
}

/**
 * Relie une fiche existante au client Proforma (le nom d'entreprise suit Proforma). Refusé si la fiche
 * est déjà reliée à un autre client Proforma, ou si ce client Proforma l'est déjà à une autre fiche.
 */
export async function relierClientProforma(db: Db, idClient: string, client: ClientProforma): Promise<ClientResume> {
  const fiche = await db.client.findUnique({ where: { id_client: idClient }, select: SELECT_CLIENT_RESUME });
  if (!fiche) throw new AppError("Client non trouvé", 404);
  if (fiche.id_client_proforma && fiche.id_client_proforma !== client.id) {
    throw new AppError(`La fiche « ${fiche.entreprise} » est déjà reliée à un autre client de Proforma.`, 409);
  }
  const dejaRelie = await db.client.findUnique({ where: { id_client_proforma: client.id }, select: { id_client: true, entreprise: true } });
  if (dejaRelie && dejaRelie.id_client !== idClient) {
    throw new AppError(`Ce client de Proforma est déjà relié à la fiche « ${dejaRelie.entreprise} ».`, 409);
  }
  return db.client.update({
    where: { id_client: idClient },
    data: { id_client_proforma: client.id, entreprise: client.nom },
    select: SELECT_CLIENT_RESUME,
  });
}

/**
 * Crée la fiche d'un client Proforma, reliée à lui (type externe). Un e-mail déjà pris par une autre fiche
 * n'est pas repris (il est unique dans CampTrack). Si une fiche est déjà reliée, elle est renvoyée.
 */
export async function creerClientDepuisProforma(db: Db, client: ClientProforma): Promise<ClientResume> {
  const relie = await db.client.findUnique({ where: { id_client_proforma: client.id }, select: SELECT_CLIENT_RESUME });
  if (relie) return relie;
  return creerFicheProforma(db, client);
}

/** Création seule (aucune fiche reliée n'existe) : aussi utilisée à la réception d'une campagne. */
export async function creerFicheProforma(db: Db, client: ClientProforma): Promise<ClientResume> {
  const email = client.email?.trim().toLowerCase() || null;
  const emailLibre = email ? !(await db.client.findFirst({ where: { mail: { equals: email, mode: "insensitive" } }, select: { id_client: true } })) : false;
  return db.client.create({
    data: {
      entreprise: client.nom,
      mail: emailLibre ? email : null,
      contact: client.telephone,
      adresse: client.adresse,
      type_client: "EXTERNE",
      id_client_proforma: client.id,
    },
    select: SELECT_CLIENT_RESUME,
  });
}
