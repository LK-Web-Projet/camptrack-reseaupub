// Les heures sont stockées comme un DateTime dont l'heure UTC porte directement la valeur
// "HH:mm" saisie (voir combinerDateHeure côté API) — on relit donc l'heure UTC telle quelle.
function fmtHeure(iso: string | Date): string | null {
  const d = new Date(iso)
  if (isNaN(d.getTime())) return null
  return `${String(d.getUTCHours()).padStart(2, "0")}h${String(d.getUTCMinutes()).padStart(2, "0")}`
}

function fmtDuree(heures: number): string {
  const totalMin = Math.round(heures * 60)
  const h = Math.floor(totalMin / 60)
  const m = totalMin % 60
  if (m === 0) return `${h} heure${h > 1 ? "s" : ""}`
  return `${h}h${String(m).padStart(2, "0")}`
}

// Ex. "10h00 - 15h00 (5 heures)". Retombe sur la durée seule si une des heures manque.
// Fichier séparé (pas dans RapportFinalPDF) pour que l'écran de liste puisse l'importer sans
// embarquer @react-pdf/renderer, qui n'est chargé qu'à la génération du PDF.
export function fmtPlageHoraire(jour: {
  heure_debut: string | Date | null
  heure_fin: string | Date | null
  duree_heures: number
}): string {
  const debut = jour.heure_debut ? fmtHeure(jour.heure_debut) : null
  const fin = jour.heure_fin ? fmtHeure(jour.heure_fin) : null
  if (!debut || !fin) return `${jour.duree_heures}h`
  return `${debut} - ${fin} (${fmtDuree(jour.duree_heures)})`
}
