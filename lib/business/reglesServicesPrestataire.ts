// Règles pures des services d'un prestataire (sans accès base) : partagées entre l'API
// (lib/business/servicesPrestataire.ts) et les formulaires côté navigateur.
import { famillesCompatibles } from "@/lib/business/familleService";
import type { ChampDynamiqueLike } from "@/lib/validation/champsDynamiquesSchemas";

export interface ServiceFamille {
  id_service: string;
  nom: string;
  famille: string;
}

// Statuts d'affectation « en cours » : ceux qui bloquent le retrait d'un service.
export const STATUTS_AFFECTATION_EN_COURS = ["ACTIF", "INACTIF"] as const;

/** Erreurs de compatibilité entre le service principal et les services secondaires demandés. */
export function erreursCompatibilite(principal: ServiceFamille, secondaires: ServiceFamille[]): string[] {
  const erreurs: string[] = [];
  for (const s of secondaires) {
    if (s.id_service === principal.id_service) {
      erreurs.push(`« ${s.nom} » est déjà le service principal`);
    } else if (!famillesCompatibles(principal.famille, s.famille)) {
      erreurs.push(
        `« ${s.nom} » (famille ${s.famille}) n'est pas compatible avec le service principal « ${principal.nom} » (famille ${principal.famille})`
      );
    }
  }
  return erreurs;
}

/** Champs personnalisés de plusieurs services réunis : une même clé présente sur deux services n'est
 *  gardée qu'une fois, obligatoire si elle l'est sur au moins un des deux. */
export function fusionnerChamps<T extends ChampDynamiqueLike>(listes: T[][]): T[] {
  const parCle = new Map<string, T>();
  for (const champ of listes.flat()) {
    if (!champ.actif) continue;
    const existant = parCle.get(champ.cle);
    if (!existant) parCle.set(champ.cle, champ);
    else if (champ.obligatoire && !existant.obligatoire) parCle.set(champ.cle, { ...existant, obligatoire: true });
  }
  return [...parCle.values()];
}

/** Ne garde que les valeurs des champs déclarés (les autres feraient échouer la validation, qui rejette
 *  les clés inconnues — ex. valeur d'un service secondaire retiré). */
export function filtrerDonnees(donnees: Record<string, unknown> | null | undefined, champs: { cle: string }[]) {
  const cles = new Set(champs.map((c) => c.cle));
  return Object.fromEntries(Object.entries(donnees ?? {}).filter(([cle]) => cles.has(cle)));
}

/** Le prestataire couvre-t-il ce service ? */
export function couvreService(
  prestataire: { id_service: string; services_secondaires?: { id_service: string }[] },
  idService: string
): boolean {
  return (
    prestataire.id_service === idService ||
    (prestataire.services_secondaires ?? []).some((s) => s.id_service === idService)
  );
}
