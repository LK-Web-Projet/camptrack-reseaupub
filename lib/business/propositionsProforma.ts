import type { PrismaClient } from "@prisma/client";

/**
 * Campagnes proposées par Proforma pour une proforma (une par service et par durée), reçues avec la
 * liste des proformas : elles pré-remplissent « Nouvelle campagne ». Chacune porte la même clé que
 * l'envoi automatique de Proforma : la campagne créée à la main la garde, et Proforma ne la recrée pas.
 */
export interface PropositionProforma {
  cle: string;
  service: { id: string; nom: string };
  nomCampagne: string;
  duree: { valeur: number; unite: "JOUR" | "SEMAINE" | "MOIS" } | null;
  quantite: number | null;
  nbPrestataires: number | null;
  typeCampagne: "MASSE" | "PROXIMITE" | null;
  dateDebut: string | null; // « AAAA-MM-JJ »
  dateFin: string | null;
  /** Déjà dans CampTrack : campagne créée (son numéro) ou en attente dans « À planifier ». */
  existante?: { type: "CAMPAGNE"; numero: string } | { type: "A_PLANIFIER" } | null;
}

/** La clé correspond bien à cette proforma et à ce service (sinon elle n'est pas gardée). */
export function cleCoherente(cle: string | null | undefined, idProforma: string, idService: string): boolean {
  return !!cle && cle.startsWith(`${idProforma}:${idService}:`);
}

type Db = Pick<PrismaClient, "campagne" | "campagneAPlanifier">;
type ProformaAvecPropositions = { campagnesProposees?: unknown };

/** Marque, sur chaque proforma, les campagnes proposées qui existent déjà dans CampTrack (deux requêtes). */
export async function marquerPropositionsExistantes<P extends object>(db: Db, proformas: P[]): Promise<P[]> {
  const listes = proformas.map((p) => {
    const c = (p as ProformaAvecPropositions).campagnesProposees;
    return Array.isArray(c) ? (c as PropositionProforma[]) : [];
  });
  const cles = [...new Set(listes.flat().map((c) => c?.cle).filter((c): c is string => typeof c === "string" && c.length > 0))];
  if (cles.length === 0) return proformas;
  const [campagnes, enAttente] = await Promise.all([
    db.campagne.findMany({ where: { cle_integration: { in: cles } }, select: { cle_integration: true, numero_campagne: true } }),
    db.campagneAPlanifier.findMany({ where: { cle_integration: { in: cles } }, select: { cle_integration: true } }),
  ]);
  const numeros = new Map(campagnes.map((c) => [c.cle_integration, c.numero_campagne]));
  const attente = new Set(enAttente.map((c) => c.cle_integration));
  return proformas.map((p, i) =>
    listes[i].length === 0
      ? p
      : {
          ...p,
          campagnesProposees: listes[i].map((c) => ({
            ...c,
            existante: numeros.has(c.cle)
              ? { type: "CAMPAGNE" as const, numero: numeros.get(c.cle) ?? "" }
              : attente.has(c.cle)
                ? { type: "A_PLANIFIER" as const }
                : null,
          })),
        }
  );
}
