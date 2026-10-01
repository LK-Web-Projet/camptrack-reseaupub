// Types de lieu courants proposés dans le <select> — purement indicatif, aucune contrainte en base
// (Lieu.type est du texte libre). L'option "Autre, précisez" du formulaire (components/lieux/AddLieu.tsx,
// EditLieu.tsx) n'est pas dans cette liste : c'est un déclencheur d'interface qui fait basculer vers un
// champ texte libre, dont la valeur tapée devient directement `type` — pas une valeur stockée en soi.
export const LIEU_TYPES = [
  { value: "CARREFOUR", label: "Carrefour" },
  { value: "ECOLE", label: "École" },
  { value: "HOPITAL", label: "Hôpital" },
  { value: "QUARTIER", label: "Quartier" },
  { value: "RESTAURANT", label: "Restaurant" },
  { value: "HOTEL", label: "Hôtel" },
  { value: "MARCHE", label: "Marché" },
] as const

export type LieuTypeValue = typeof LIEU_TYPES[number]["value"]

export const LIEU_TYPE_VALUES = LIEU_TYPES.map((t) => t.value)

// `value` peut être un des presets ci-dessus ou n'importe quelle chaîne tapée librement (via "Autre,
// précisez") — dans ce dernier cas elle est affichée telle quelle.
export function lieuTypeLabel(value: string | null | undefined): string | null {
  if (!value) return null
  return LIEU_TYPES.find((t) => t.value === value)?.label ?? value
}
