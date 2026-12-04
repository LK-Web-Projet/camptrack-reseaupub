/**
 * Verrou serveur des comptes « agent IA » (users.est_agent_ia).
 *
 * Un agent IA se connecte comme un utilisateur et a un rôle normal. Ces règles s'ajoutent au rôle et
 * s'appliquent même si un admin coche par erreur un droit sensible dans ce rôle. Appelé par
 * requireAuth, donc par toutes les routes protégées.
 *
 * Limites de vitesse en mémoire, comme lib/auth/loginRateLimit.ts : suffisant pour un conteneur
 * unique ; les compteurs repartent à zéro au redémarrage.
 */

/** Zones où l'agent ne peut que lire (aucun POST/PUT/PATCH/DELETE). */
export const ZONES_LECTURE_SEULE = [
  "/api/paiements",
  "/api/paiements-superviseur",
  "/api/factures",
  "/api/proformas",
  "/api/configurations-paiement",
  "/api/users",
  "/api/roles",
  "/api/permissions",
  "/api/api-keys",
  "/api/admin",
  "/api/auth/change-password",
];

export const MAX_REQUETES_PAR_MINUTE = 30;
export const MAX_ECRITURES_PAR_JOUR = 200;

const MINUTE_MS = 60 * 1000;
const JOUR_MS = 24 * 60 * 60 * 1000;
const METHODES_ECRITURE = new Set(["POST", "PUT", "PATCH", "DELETE"]);

export type VerdictAgent =
  | { ok: true }
  | {
      ok: false;
      status: 403 | 429;
      message: string;
      motif: string;
      reessayerDansSecondes?: number;
      // Faux pour les refus répétés d'une même fenêtre : un agent qui boucle ne remplit pas le journal
      aJournaliser: boolean;
    };

type Fenetre = { n: number; debut: number };
const requetesParMinute = new Map<string, Fenetre>();
const ecrituresParJour = new Map<string, Fenetre>();

function dansZone(chemin: string, zone: string) {
  return chemin === zone || chemin.startsWith(zone + "/");
}

function compter(table: Map<string, Fenetre>, cle: string, dureeMs: number, maintenant: number): Fenetre {
  let f = table.get(cle);
  if (!f || maintenant - f.debut >= dureeMs) {
    f = { n: 0, debut: maintenant };
    table.set(cle, f);
  }
  return f;
}

/** Règles fixes, sans compteur : méthode, zone, export, rôle admin. */
export function verifierRegles(methode: string, chemin: string, estAdmin: boolean): VerdictAgent {
  const m = methode.toUpperCase();
  const refus = (message: string, motif: string): VerdictAgent => ({
    ok: false,
    status: 403,
    message,
    motif,
    aJournaliser: true,
  });

  if (estAdmin) {
    return refus("Un compte agent IA ne peut pas avoir le rôle Administrateur", "ROLE_ADMIN");
  }
  if (m === "DELETE") {
    return refus("Action interdite aux agents IA : suppression", "SUPPRESSION");
  }
  if (chemin.split("/").includes("export")) {
    return refus("Action interdite aux agents IA : export de données", "EXPORT");
  }
  if (METHODES_ECRITURE.has(m) && ZONES_LECTURE_SEULE.some((z) => dansZone(chemin, z))) {
    return refus("Action interdite aux agents IA : cette zone est en lecture seule pour eux", "ZONE_PROTEGEE");
  }
  return { ok: true };
}

/** Règles fixes puis limites de vitesse. Une écriture n'est comptée que si elle est autorisée. */
export function verifierAgentIa(
  idUtilisateur: string,
  methode: string,
  chemin: string,
  estAdmin: boolean,
  maintenant = Date.now()
): VerdictAgent {
  const minute = compter(requetesParMinute, idUtilisateur, MINUTE_MS, maintenant);
  if (minute.n >= MAX_REQUETES_PAR_MINUTE) {
    const premier = minute.n === MAX_REQUETES_PAR_MINUTE;
    minute.n++;
    return {
      ok: false,
      status: 429,
      message: "Trop de requêtes pour un agent IA, réessayez dans un instant",
      motif: "LIMITE_MINUTE",
      reessayerDansSecondes: Math.ceil((minute.debut + MINUTE_MS - maintenant) / 1000),
      aJournaliser: premier,
    };
  }
  minute.n++;

  const regles = verifierRegles(methode, chemin, estAdmin);
  if (!regles.ok) return regles;

  if (METHODES_ECRITURE.has(methode.toUpperCase())) {
    const jour = compter(ecrituresParJour, idUtilisateur, JOUR_MS, maintenant);
    if (jour.n >= MAX_ECRITURES_PAR_JOUR) {
      const premier = jour.n === MAX_ECRITURES_PAR_JOUR;
      jour.n++;
      return {
        ok: false,
        status: 429,
        message: "Plafond journalier de modifications atteint pour cet agent IA",
        motif: "LIMITE_JOUR",
        reessayerDansSecondes: Math.ceil((jour.debut + JOUR_MS - maintenant) / 1000),
        aJournaliser: premier,
      };
    }
    jour.n++;
  }
  return { ok: true };
}

export function estEcriture(methode: string) {
  return METHODES_ECRITURE.has(methode.toUpperCase());
}

/** Taille maximale du corps de requête gardé dans le journal (caractères). */
export const TAILLE_MAX_CORPS_JOURNAL = 4000;
const CLE_SENSIBLE = /pass|mot_de_passe|token|secret|cle_api|api_key|authorization/i;

function masquer(valeur: unknown, profondeur = 0): unknown {
  if (profondeur > 8) return "[…]";
  if (Array.isArray(valeur)) return valeur.map((v) => masquer(v, profondeur + 1));
  if (valeur && typeof valeur === "object") {
    return Object.fromEntries(
      Object.entries(valeur as Record<string, unknown>).map(([k, v]) => [
        k,
        CLE_SENSIBLE.test(k) ? "***" : masquer(v, profondeur + 1),
      ])
    );
  }
  return valeur;
}

/**
 * Ce qu'on garde du corps d'une requête d'agent pour le journal : le JSON avec les champs sensibles
 * masqués (mots de passe, jetons…), tronqué ; pour un autre format (fichier envoyé…), seulement son
 * type et sa taille.
 */
export function corpsPourJournal(typeContenu: string | null, texte: string): { corps?: unknown; format: string; taille: number } {
  const format = (typeContenu || "inconnu").split(";")[0].trim();
  const taille = texte.length;
  if (!format.includes("json") || !texte) return { format, taille };
  try {
    const masque = JSON.stringify(masquer(JSON.parse(texte)));
    return {
      format,
      taille,
      corps: masque.length > TAILLE_MAX_CORPS_JOURNAL ? masque.slice(0, TAILLE_MAX_CORPS_JOURNAL) + "…[tronqué]" : JSON.parse(masque),
    };
  } catch {
    return { format, taille, corps: "[JSON illisible]" };
  }
}

/** Réservé aux tests. */
export function reinitialiserCompteursAgents() {
  requetesParMinute.clear();
  ecrituresParJour.clear();
}
