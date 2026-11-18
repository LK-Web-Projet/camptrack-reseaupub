import type { Prisma } from "@prisma/client";

const contient = (valeur: string) => ({ contains: valeur, mode: "insensitive" as const });

/**
 * Recherche libre de la page Paiements (liste ET export, pour qu'ils restent identiques).
 * Chaque mot doit être trouvé dans au moins un champ : "kouassi jean" trouve le prestataire
 * Jean KOUASSI, "VTC 2024" combine service et numéro de campagne.
 */
export function conditionsRecherchePaiement(search: string): Prisma.PaiementPrestataireWhereInput[] {
  const mots = search.trim().split(/\s+/).filter(Boolean).slice(0, 6);
  return mots.map((mot) => ({
    OR: [
      { affectation: { prestataire: { nom: contient(mot) } } },
      { affectation: { prestataire: { prenom: contient(mot) } } },
      { affectation: { prestataire: { contact: contient(mot) } } },
      { affectation: { prestataire: { plaque: contient(mot) } } },
      { affectation: { campagne: { nom_campagne: contient(mot) } } },
      { affectation: { campagne: { numero_campagne: contient(mot) } } },
      { affectation: { campagne: { service: { nom: contient(mot) } } } },
      { affectation: { campagne: { client: { nom: contient(mot) } } } },
      { affectation: { campagne: { client: { entreprise: contient(mot) } } } },
      { facture: { numero_facture: contient(mot) } },
      { description: contient(mot) },
    ],
  }));
}
