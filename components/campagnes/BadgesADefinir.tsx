import { MapPinOff, UserX } from "lucide-react"
import { LIEU_A_DEFINIR_ID } from "@/lib/business/campagnesProformaRegles"

interface Props {
  idLieu?: string | null
  /** undefined : information non chargée (pas de badge) ; null : aucun gestionnaire. */
  idGestionnaire?: string | null
  compact?: boolean
  className?: string
}

/**
 * Campagne venue de Proforma encore incomplète : lieu « À définir » et / ou aucun gestionnaire. À
 * corriger dans « Modifier la campagne ».
 */
export default function BadgesADefinir({ idLieu, idGestionnaire, compact = false, className = "" }: Props) {
  const lieu = idLieu === LIEU_A_DEFINIR_ID
  const gestionnaire = idGestionnaire === null
  if (!lieu && !gestionnaire) return null
  const cls = `inline-flex items-center gap-1 rounded-full bg-amber-50 text-amber-700 ring-1 ring-amber-200 dark:bg-amber-900/30 dark:text-amber-400 dark:ring-amber-800 font-medium ${
    compact ? "text-[10px] px-1.5 py-0" : "text-xs px-2 py-0.5"
  }`
  const icone = compact ? "w-3 h-3" : "w-3.5 h-3.5"
  return (
    <span className={`inline-flex flex-wrap items-center gap-1 ${className}`}>
      {lieu && (
        <span className={cls} title="Lieu à choisir dans « Modifier la campagne »">
          <MapPinOff className={icone} /> Lieu à définir
        </span>
      )}
      {gestionnaire && (
        <span className={cls} title="Gestionnaire à choisir dans « Modifier la campagne »">
          <UserX className={icone} /> Gestionnaire à définir
        </span>
      )}
    </span>
  )
}
