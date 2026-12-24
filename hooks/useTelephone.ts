import { useSyncExternalStore } from "react"

// Pointeur principal = le doigt : téléphones et tablettes, quelle que soit l'orientation. Un ordinateur
// à écran tactile garde la souris comme pointeur principal.
const REQUETE = "(pointer: coarse)"

// matchMedia absent (tests jsdom) : considéré comme un ordinateur
const requete = () => (typeof window.matchMedia === "function" ? window.matchMedia(REQUETE) : null)

function abonner(prevenir: () => void) {
  const mql = requete()
  mql?.addEventListener("change", prevenir)
  return () => mql?.removeEventListener("change", prevenir)
}

/** Vrai sur un téléphone ou une tablette (faux pendant le rendu serveur). */
export function useTelephone(): boolean {
  return useSyncExternalStore(abonner, () => requete()?.matches ?? false, () => false)
}
