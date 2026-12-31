/**
 * Dernier profil confirmé par le serveur, gardé sur l'appareil pour entrer dans l'application sans
 * réseau. Il ne donne aucun accès aux données : chaque appel à /api reste contrôlé par le serveur.
 */
const CLE_PROFIL = "session.profil";
const CLE_DECONNEXION = "session.deconnexionEnAttente";

// Même durée que le refresh token : au-delà, le serveur refuserait la session de toute façon
const VALIDITE_MS = 7 * 24 * 60 * 60 * 1000;

function sansErreur<T>(action: () => T): T | null {
  try {
    return action();
  } catch {
    return null; // stockage refusé (navigation privée) ou contenu illisible
  }
}

export function garderProfil(profil: { id_user: string }) {
  sansErreur(() => localStorage.setItem(CLE_PROFIL, JSON.stringify({ le: Date.now(), profil })));
}

export function oublierProfil() {
  sansErreur(() => localStorage.removeItem(CLE_PROFIL));
}

export function lireProfil<T>(maintenant = Date.now()): T | null {
  return sansErreur(() => {
    const garde = JSON.parse(localStorage.getItem(CLE_PROFIL) ?? "null") as { le: number; profil: T } | null;
    if (!garde?.profil || !(maintenant - garde.le < VALIDITE_MS)) return null;
    return garde.profil;
  });
}

// Déconnexion faite sans réseau : le cookie de session, illisible d'ici, est toujours là. Sans cette
// marque, le compte se rouvrirait tout seul au retour du réseau (téléphone partagé).
export function marquerDeconnexion() {
  sansErreur(() => localStorage.setItem(CLE_DECONNEXION, "1"));
}

export function oublierDeconnexion() {
  sansErreur(() => localStorage.removeItem(CLE_DECONNEXION));
}

export function deconnexionEnAttente(): boolean {
  return sansErreur(() => localStorage.getItem(CLE_DECONNEXION)) === "1";
}
