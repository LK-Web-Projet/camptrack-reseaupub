import { useEffect, useRef } from "react"

// Paliers croissants : le worker IA externe n'a aucun délai garanti (de quelques secondes à plusieurs
// minutes selon la charge) — interroger vite au début, puis de moins en moins souvent, évite à la fois
// une attente perçue trop longue et une rafale de requêtes indéfinie sur une analyse lente.
const PALIERS_MS = [4000, 4000, 6000, 8000, 10000, 15000, 20000, 30000]

/**
 * Interroge `onTick` à intervalles croissants tant que `actif` est vrai, sans requête tant qu'aucune
 * vidéo n'est EN_ATTENTE/EN_COURS. C'est le mécanisme qui permet au statut (et donc à la vidéo) de se
 * mettre à jour sans que l'utilisateur recharge la page.
 */
export function usePollWhileActive(actif: boolean, onTick: () => void | Promise<void>) {
  const indexRef = useRef(0)
  const onTickRef = useRef(onTick)
  useEffect(() => { onTickRef.current = onTick })

  useEffect(() => {
    if (!actif) {
      indexRef.current = 0
      return
    }
    let annule = false
    let timeoutId: number

    function programmer() {
      const delai = PALIERS_MS[Math.min(indexRef.current, PALIERS_MS.length - 1)]
      indexRef.current += 1
      timeoutId = window.setTimeout(async () => {
        if (annule) return
        await onTickRef.current()
        if (!annule) programmer()
      }, delai)
    }
    programmer()

    return () => { annule = true; window.clearTimeout(timeoutId) }
  }, [actif])
}
