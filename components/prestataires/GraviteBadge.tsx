import { AlertTriangle } from "lucide-react"

export type GraviteIncident = "BAS" | "MOYEN" | "GRAVE"

const GRAVITE_STYLES: Record<GraviteIncident, { label: string; className: string }> = {
  BAS:   { label: "Bas",   className: "bg-gray-100 text-gray-600 ring-gray-200 dark:bg-gray-700 dark:text-gray-300 dark:ring-gray-600" },
  MOYEN: { label: "Moyen", className: "bg-amber-50 text-amber-700 ring-amber-200 dark:bg-amber-900/30 dark:text-amber-400 dark:ring-amber-800" },
  GRAVE: { label: "Grave", className: "bg-red-50 text-red-700 ring-red-200 dark:bg-red-900/30 dark:text-red-400 dark:ring-red-800" },
}

// Badge de niveau de gravité d'un incident — mêmes couleurs partout (registre, fiche prestataire,
// avertissement d'affectation) pour rester reconnaissable d'un coup d'œil.
export default function GraviteBadge({ gravite }: { gravite: GraviteIncident }) {
  const { label, className } = GRAVITE_STYLES[gravite]
  return (
    <span className={`inline-flex items-center gap-1 text-xs font-semibold px-2 py-0.5 rounded-full ring-1 ${className}`}>
      <AlertTriangle className="w-3 h-3" /> {label}
    </span>
  )
}
