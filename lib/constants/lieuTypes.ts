// Types de lieu — liste définie ici plutôt qu'en enum Postgres pour pouvoir en ajouter un nouveau
// sans migration de base de données. Partagé entre la validation serveur (lib/validation/lieuSchemas.ts)
// et les formulaires (components/lieux/AddLieu.tsx, EditLieu.tsx).
export const LIEU_TYPES = [
  { value: "CARREFOUR", label: "Carrefour" },
  { value: "AUTRE", label: "Autre" },
] as const

export type LieuTypeValue = typeof LIEU_TYPES[number]["value"]

export const LIEU_TYPE_VALUES = LIEU_TYPES.map((t) => t.value)

export function lieuTypeLabel(value: string | null | undefined): string | null {
  if (!value) return null
  return LIEU_TYPES.find((t) => t.value === value)?.label ?? value
}
