// Casse de Titre consciente des accents français (É→é→É correct via toLocaleLowerCase/UpperCase('fr')).
// Limite connue : les mots après un trait d'union ne sont pas recapitalisés individuellement
// (ex. "saint-michel" → "Saint-michel") — pas de cas de ce type dans les données actuelles.
export function toTitleCase(texte: string): string {
  return texte
    .toLocaleLowerCase("fr")
    .split(" ")
    .map((mot) =>
      mot.length > 0
        ? mot.charAt(0).toLocaleUpperCase("fr") + mot.slice(1)
        : mot
    )
    .join(" ")
}

const ITINERAIRE_SEPARATEUR = " → "

export function formatItineraire(noms: string[]): string {
  const nomsValides = noms.map((n) => n.trim()).filter((n) => n.length > 0)
  if (nomsValides.length === 0) return ""
  const corps = nomsValides.map(toTitleCase).join(ITINERAIRE_SEPARATEUR)
  return `📍 ${corps} 🚩`
}

// Pour le rattrapage des anciens itinéraires texte libre : découpe sur , / ’ / ‘ / ', trim, filtre les
// segments vides, puis formatItineraire(). Retourne null si déjà au nouveau format (commence par 📍) ou
// vide — pour que le backfill soit idempotent.
export function reformaterItineraireLibre(texte: string): string | null {
  const brut = texte.trim()
  if (brut.length === 0) return null
  if (brut.startsWith("📍")) return null

  const segments = brut
    .split(/[,’‘']/)
    .map((s) => s.trim())
    .filter((s) => s.length > 0)

  if (segments.length === 0) return null

  return formatItineraire(segments)
}

// Variante pour les PDF (@react-pdf/renderer, police Helvetica standard sans glyphes Unicode étendus) :
// la police embarquée ne supporte que WinAnsiEncoding (Latin-1 étendu), donc 📍/🚩 et la flèche →
// (U+2192) ne s'affichent pas correctement (pdfkit écrit silencieusement des octets invalides, ce qui
// corrompt le texte — ex. → devient ’). Cette fonction retire les émojis et remplace la flèche par un
// séparateur ASCII sûr, pour l'affichage PDF uniquement ; l'affichage web (HTML) garde formatItineraire().
export function toItinerairePdfSafe(itineraire: string): string {
  return itineraire
    .replace(/^📍\s*/, "")
    .replace(/\s*🚩$/, "")
    .split(ITINERAIRE_SEPARATEUR)
    .join(" - ")
}
