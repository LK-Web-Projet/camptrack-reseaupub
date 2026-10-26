/**
 * Limitation des tentatives de connexion (anti brute-force).
 *
 * Stockage en mémoire : suffisant tant que l'app tourne en une seule instance (conteneur unique sur
 * le VPS). Les compteurs repartent à zéro au redémarrage. Passer à une table ou à Redis si l'app est
 * un jour déployée sur plusieurs instances.
 *
 * Deux compteurs d'échecs, sur une fenêtre glissante :
 *  - par IP + email : bloque l'attaque ciblée d'un compte ;
 *  - par IP seule (seuil plus haut) : bloque l'essai d'une liste d'emails depuis une même machine.
 * Une connexion réussie remet à zéro le compteur IP + email.
 */

const FENETRE_MS = 15 * 60 * 1000;
const MAX_ECHECS_COMPTE = 5;
const MAX_ECHECS_IP = 20;
// Borne la mémoire si quelqu'un fait défiler des milliers d'emails ou d'IP.
const MAX_ENTREES = 10_000;

type Compteur = { echecs: number; debut: number };

const compteurs = new Map<string, Compteur>();

function cleCompte(ip: string, email: string) {
  return `compte:${ip}:${email.trim().toLowerCase()}`;
}

function cleIp(ip: string) {
  return `ip:${ip}`;
}

function lire(cle: string, maintenant: number): Compteur | undefined {
  const c = compteurs.get(cle);
  if (c && maintenant - c.debut > FENETRE_MS) {
    compteurs.delete(cle);
    return undefined;
  }
  return c;
}

function nettoyer(maintenant: number) {
  if (compteurs.size < MAX_ENTREES) return;
  for (const [cle, c] of compteurs) {
    if (maintenant - c.debut > FENETRE_MS) compteurs.delete(cle);
  }
  // Toujours plein : on retire les plus anciennes (ordre d'insertion de la Map).
  for (const cle of compteurs.keys()) {
    if (compteurs.size < MAX_ENTREES) break;
    compteurs.delete(cle);
  }
}

/** IP du client : première adresse de x-forwarded-for (posée par le reverse proxy), sinon x-real-ip. */
export function ipDuClient(req: Request): string {
  const forwarded = req.headers.get("x-forwarded-for");
  if (forwarded) return forwarded.split(",")[0].trim();
  return req.headers.get("x-real-ip") || "inconnue";
}

/** Secondes avant de pouvoir réessayer, ou null si la tentative est autorisée. */
export function verifierBlocage(ip: string, email: string, maintenant = Date.now()): number | null {
  const bloquants = [
    { c: lire(cleCompte(ip, email), maintenant), max: MAX_ECHECS_COMPTE },
    { c: lire(cleIp(ip), maintenant), max: MAX_ECHECS_IP },
  ];
  let attente: number | null = null;
  for (const { c, max } of bloquants) {
    if (c && c.echecs >= max) {
      const restant = Math.ceil((c.debut + FENETRE_MS - maintenant) / 1000);
      attente = Math.max(attente ?? 0, restant);
    }
  }
  return attente;
}

export function enregistrerEchec(ip: string, email: string, maintenant = Date.now()) {
  nettoyer(maintenant);
  for (const cle of [cleCompte(ip, email), cleIp(ip)]) {
    const c = lire(cle, maintenant);
    if (c) c.echecs++;
    else compteurs.set(cle, { echecs: 1, debut: maintenant });
  }
}

export function enregistrerSucces(ip: string, email: string) {
  compteurs.delete(cleCompte(ip, email));
}

/** Réservé aux tests. */
export function reinitialiserCompteurs() {
  compteurs.clear();
}
