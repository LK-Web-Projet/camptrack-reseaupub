// Badge d'expiration d'un document prestataire : expiré, expire dans moins de 30 jours, ou valide.
// La date arrive de l'API en ISO ("2026-12-31T00:00:00.000Z", colonne DATE) : seule la partie jour est
// lue, pour ne jamais décaler d'un jour avec le fuseau horaire.

export const DELAI_ALERTE_JOURS = 30

export type StatutExpiration = "expire" | "bientot" | "valide"

/** "2026-12-31T00:00:00.000Z" ou "2026-12-31" → "2026-12-31" (valeur d'un input date), sinon "". */
export function jourExpiration(date: string | null | undefined): string {
  return date ? date.slice(0, 10) : ""
}

function aujourdhui(): string {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`
}

/** Nombre de jours entre aujourd'hui et la date d'expiration (négatif si dépassée). */
export function joursAvantExpiration(date: string | null | undefined): number | null {
  const jour = jourExpiration(date)
  if (!jour) return null
  const ms = Date.parse(`${jour}T00:00:00Z`) - Date.parse(`${aujourdhui()}T00:00:00Z`)
  return Math.round(ms / 86_400_000)
}

export function statutExpiration(date: string | null | undefined): StatutExpiration | null {
  const jours = joursAvantExpiration(date)
  if (jours === null) return null
  if (jours < 0) return "expire"
  if (jours <= DELAI_ALERTE_JOURS) return "bientot"
  return "valide"
}

export function formaterJour(date: string | null | undefined): string {
  const jour = jourExpiration(date)
  if (!jour) return ""
  const [a, m, j] = jour.split("-")
  return `${j}/${m}/${a}`
}

const STYLES: Record<StatutExpiration, string> = {
  expire: "bg-red-100 text-red-700 dark:bg-red-900/30 dark:text-red-300",
  bientot: "bg-amber-100 text-amber-700 dark:bg-amber-900/30 dark:text-amber-300",
  valide: "bg-emerald-100 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-300",
}

export default function BadgeExpiration({ date, className = "" }: { date?: string | null; className?: string }) {
  const statut = statutExpiration(date)
  if (!statut) return null
  const jours = joursAvantExpiration(date)!
  const libelle =
    statut === "expire"
      ? `Expiré le ${formaterJour(date)}`
      : statut === "bientot"
        ? jours === 0
          ? "Expire aujourd'hui"
          : `Expire dans ${jours} j (${formaterJour(date)})`
        : `Valide jusqu'au ${formaterJour(date)}`
  return (
    <span className={`inline-flex items-center px-1.5 py-0.5 rounded-md text-[10px] font-semibold whitespace-nowrap ${STYLES[statut]} ${className}`}>
      {libelle}
    </span>
  )
}
