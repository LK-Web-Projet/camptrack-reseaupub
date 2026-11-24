"use client"

import { depuisSaisieBenin, nbJoursTravailles } from "@/lib/utils/dateHeureBenin"

/**
 * Sous les champs début / fin d'une campagne : nombre de jours qui seront payés au superviseur (chaque
 * jour du calendrier touché compte). Rien tant que les deux dates-heures ne sont pas valides.
 */
export default function JoursSuperviseur({ debut, fin }: { debut: string; fin: string }) {
  const d = depuisSaisieBenin(debut)
  const f = depuisSaisieBenin(fin)
  if (!d || !f || new Date(f) <= new Date(d)) return null
  const nb = nbJoursTravailles(d, f)
  return (
    <p className="sm:col-span-2 text-xs text-gray-500 dark:text-gray-400 -mt-1">
      Durée payée au superviseur : <span className="font-semibold text-[#d61353]">{nb} jour{nb > 1 ? "s" : ""}</span>
      <span className="text-gray-400"> (chaque jour touché par la campagne compte)</span>
    </p>
  )
}
