import { useEffect, useRef, useState } from "react"

const CONSTANTE_TEMPS_MS = 9000 // vitesse de montée du décompte fictif (asymptotique)
const PLAFOND = 0.96
const DUREE_REVELATION_MS = 650

/**
 * Décompte fictif de progression pendant qu'une analyse est EN_ATTENTE/EN_COURS : aucune progression
 * réelle n'est disponible avant la fin (AnalyseVideo.progression existe en base pour un futur worker
 * avec heartbeat, mais rien ne l'écrit aujourd'hui — voir CAMPRACK_ANALYSE_VIDEO.md §7.4). Monte vite
 * puis ralentit (courbe 1 - e^-t/τ), plafonne à 96% en attendant la vraie réponse plutôt que de
 * prétendre savoir combien de temps il reste.
 *
 * `revelation` passe à true pendant DUREE_REVELATION_MS quand `enCours` retombe à false (fin détectée
 * par le polling du composant appelant, voir usePollWhileActive) — à utiliser pour piloter la
 * transition d'affichage (fondu de l'anneau de progression vers la vidéo) sans recharger la page.
 */
export function useAnalyseProgress(enCours: boolean) {
  const [progress, setProgress] = useState(0)
  const [revelation, setRevelation] = useState(false)
  const debutRef = useRef<number | null>(null)

  useEffect(() => {
    if (!enCours) return
    debutRef.current = Date.now()
    setProgress(0)
    const id = window.setInterval(() => {
      const elapsed = Date.now() - (debutRef.current ?? Date.now())
      setProgress(Math.min(PLAFOND, 1 - Math.exp(-elapsed / CONSTANTE_TEMPS_MS)))
    }, 120)
    return () => window.clearInterval(id)
  }, [enCours])

  useEffect(() => {
    if (enCours) return
    if (debutRef.current === null) return // jamais démarré pendant ce montage : rien à révéler
    debutRef.current = null
    setProgress(1)
    setRevelation(true)
    const t = window.setTimeout(() => setRevelation(false), DUREE_REVELATION_MS)
    return () => window.clearTimeout(t)
  }, [enCours])

  return { progress, revelation }
}
