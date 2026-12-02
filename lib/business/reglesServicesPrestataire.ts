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

// --- Champs communs à plusieurs services ---------------------------------------------------------
// Une même information demandée par plusieurs services (« Niveaux d'étude » et « Niveau d'études ») n'est
// saisie qu'une fois, même si sa clé technique diffère. La réponse est enregistrée sous la clé de CHAQUE
// service : elle reste donc disponible si un service est retiré ou si le principal change.

/** Champ affiché une fois, avec les champs d'origine (un par clé) qu'il représente ; le premier est
 *  celui dont il porte la clé. */
export type ChampFusionne<T> = T & { equivalents: T[] };

type ChampComparable = ChampDynamiqueLike & { unite?: string | null };

/** Accents, casse, ponctuation et singulier/pluriel ignorés : « Niveau d'étude » = « Niveaux d'études ». */
export const normaliserLibelle = (label: string) =>
  label.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim()
    .split(" ").map((mot) => (mot.length > 3 ? mot.replace(/[sx]$/, "") : mot)).join(" ");

/** Même libellé et même type. Pour un nombre, deux unités différentes (ans / mois) ne désignent pas la
 *  même valeur ; ailleurs l'unité n'est qu'un texte d'aide. */
function memeInformation(a: ChampComparable, b: ChampComparable): boolean {
  const libelle = normaliserLibelle(a.label);
  if (!libelle || a.type_champ !== b.type_champ || libelle !== normaliserLibelle(b.label)) return false;
  const [uniteA, uniteB] = [normaliserLibelle(a.unite ?? ""), normaliserLibelle(b.unite ?? "")];
  return a.type_champ !== "NOMBRE" || !uniteA || !uniteB || uniteA === uniteB;
}

const estVide = (valeur: unknown) => valeur === undefined || valeur === null || valeur === "";
const optionsDe = (champ: ChampDynamiqueLike) => (Array.isArray(champ.options) ? (champ.options as unknown[]) : []);
/** La valeur peut-elle être rangée sous ce champ ? (une liste n'accepte que ses propres options) */
const accepte = (champ: ChampDynamiqueLike, valeur: unknown) =>
  champ.type_champ !== "LISTE_CHOIX" || optionsDe(champ).includes(valeur);

/** Réunit les champs actifs de plusieurs services (une liste par service, le principal d'abord). Les
 *  champs de même clé, ou demandant la même information dans deux services différents, n'en font qu'un :
 *  obligatoire si l'un l'est, avec les options de toutes les clés réunies. Deux champs d'un même service
 *  ne sont jamais réunis. */
export function fusionnerChamps<T extends ChampComparable>(listes: T[][]): ChampFusionne<T>[] {
  const groupes: { membres: T[]; services: Set<number>; obligatoire: boolean }[] = [];
  listes.forEach((liste, service) => {
    const actifs = liste.filter((c) => c.actif);
    const parCle = (champ: T) => groupes.find((g) => g.membres.some((m) => m.cle === champ.cle));
    const restants: T[] = [];
    // Les clés identiques d'abord : elles ont priorité sur les libellés.
    for (const champ of actifs) {
      const groupe = parCle(champ);
      if (!groupe) { restants.push(champ); continue; }
      groupe.services.add(service);
      groupe.obligatoire ||= champ.obligatoire;
    }
    for (const champ of restants) {
      const groupe = groupes.find((g) => !g.services.has(service) && g.membres.some((m) => memeInformation(m, champ)));
      if (groupe) {
        groupe.membres.push(champ);
        groupe.services.add(service);
        groupe.obligatoire ||= champ.obligatoire;
      } else {
        groupes.push({ membres: [champ], services: new Set([service]), obligatoire: champ.obligatoire });
      }
    }
  });
  return groupes.map(({ membres, obligatoire }) => ({
    ...membres[0],
    obligatoire,
    ...(membres[0].type_champ === "LISTE_CHOIX" && membres.length > 1
      ? { options: [...new Set(membres.flatMap(optionsDe))] }
      : {}),
    equivalents: membres,
  }));
}

/** Réponse à un champ, quelle que soit la clé sous laquelle elle est rangée (celle du champ d'abord). */
export function valeurChamp<T extends ChampDynamiqueLike>(champ: ChampFusionne<T>, donnees: Record<string, unknown>): unknown {
  const presentes = champ.equivalents.filter((m) => donnees[m.cle] !== undefined).map((m) => donnees[m.cle]);
  const remplies = presentes.filter((v) => !estVide(v));
  return remplies.find((v) => accepte(champ, v)) ?? remplies[0] ?? presentes[0];
}

/** Ramène des données à une seule valeur par champ, sous la clé du champ. Les clés inconnues sont
 *  gardées : c'est la validation qui les refuse. */
export function regrouperDonnees<T extends ChampDynamiqueLike>(
  champs: ChampFusionne<T>[],
  donnees: Record<string, unknown> | null | undefined
): Record<string, unknown> {
  const source = donnees ?? {};
  const cles = new Set(champs.flatMap((c) => c.equivalents.map((m) => m.cle)));
  const resultat = Object.fromEntries(Object.entries(source).filter(([cle]) => !cles.has(cle)));
  for (const champ of champs) {
    const valeur = valeurChamp(champ, source);
    if (valeur !== undefined) resultat[champ.cle] = valeur;
  }
  return resultat;
}

/** Données à enregistrer. Un champ saisi (`clesSaisies`) est écrit sous toutes ses clés ; pour les autres,
 *  seules les clés vides sont complétées, sans jamais remplacer une réponse existante. */
export function repartirDonnees<T extends ChampDynamiqueLike>(
  champs: ChampFusionne<T>[],
  existantes: Record<string, unknown> | null | undefined,
  valeurs: Record<string, unknown>,
  clesSaisies: string[]
): Record<string, unknown> {
  const resultat = { ...(existantes ?? {}) };
  const saisies = new Set(clesSaisies);
  for (const champ of champs) {
    const valeur = valeurs[champ.cle];
    if (valeur === undefined) continue;
    for (const membre of champ.equivalents) {
      if (saisies.has(champ.cle)) {
        if (estVide(valeur) || accepte(membre, valeur)) resultat[membre.cle] = valeur;
        else delete resultat[membre.cle]; // ancienne réponse, plus à jour
      } else if (!estVide(valeur) && estVide(resultat[membre.cle]) && accepte(membre, valeur)) {
        resultat[membre.cle] = valeur;
      }
    }
  }
  return resultat;
}

/** Saisie en cours dans un formulaire quand les services changent : la réponse affichée avant est
 *  reprise pour la même information demandée par les nouveaux services. */
export function reporterSaisie<T extends ChampComparable, V>(
  avant: ChampFusionne<T>[],
  apres: ChampFusionne<T>[],
  valeurs: Record<string, V>
): Record<string, V> {
  const cles = (champs: ChampFusionne<T>[]) => new Set(champs.flatMap((c) => c.equivalents.map((m) => m.cle)));
  const [clesAvant, clesApres] = [cles(avant), cles(apres)];
  const resultat = { ...valeurs };
  for (const champ of apres) {
    const source =
      avant.find((a) => a.equivalents.some((x) => champ.equivalents.some((m) => m.cle === x.cle))) ??
      avant.find((a) =>
        a.equivalents.every((x) => !clesApres.has(x.cle)) &&
        a.equivalents.some((x) => champ.equivalents.some((m) => memeInformation(x, m)))
      );
    const valeur = source && valeurChamp(source, valeurs);
    if (estVide(valeur)) continue;
    for (const membre of champ.equivalents) {
      if ((!clesAvant.has(membre.cle) || estVide(resultat[membre.cle])) && accepte(membre, valeur)) {
        resultat[membre.cle] = valeur as V;
      }
    }
  }
  return resultat;
}

/** Saisie d'un champ dans un formulaire : écrite sous toutes ses clés (vide là où elle n'est pas admise). */
export function saisirValeur<T extends ChampDynamiqueLike, V>(champ: ChampFusionne<T>, valeur: V): Record<string, V | ""> {
  return Object.fromEntries(champ.equivalents.map((m) => [m.cle, accepte(m, valeur) ? valeur : ""]));
}

const memeReponse = (a: unknown, b: unknown) =>
  String(a).trim().toLowerCase() === String(b).trim().toLowerCase();

/** Réponses enregistrées sous une autre clé et différentes de celle affichée (saisies séparément avant
 *  le regroupement) : à signaler, car enregistrer le formulaire les remplace. */
export function reponsesDifferentes<T extends ChampDynamiqueLike>(
  champ: ChampFusionne<T>,
  donnees: Record<string, unknown> | null | undefined
): unknown[] {
  const source = donnees ?? {};
  const affichee = valeurChamp(champ, source);
  const autres = champ.equivalents.map((m) => source[m.cle]).filter((v) => !estVide(v) && !memeReponse(v, affichee));
  return autres.filter((v, i) => autres.findIndex((x) => memeReponse(x, v)) === i);
}

/** Cette clé répète-t-elle une réponse déjà affichée sous une autre clé du même champ ? */
export function estReponseRepetee<T extends ChampDynamiqueLike>(
  champs: ChampFusionne<T>[],
  donnees: Record<string, unknown>,
  cle: string
): boolean {
  const membres = champs.find((c) => c.equivalents.some((m) => m.cle === cle))?.equivalents ?? [];
  const precedents = membres.slice(0, Math.max(0, membres.findIndex((m) => m.cle === cle)));
  return precedents.some((m) => !estVide(donnees[m.cle]) && memeReponse(donnees[m.cle], donnees[cle]));
}

/** Toutes les clés que couvrent ces champs. */
export const champsOrigine = <T>(champs: ChampFusionne<T>[]): T[] => champs.flatMap((c) => c.equivalents);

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
