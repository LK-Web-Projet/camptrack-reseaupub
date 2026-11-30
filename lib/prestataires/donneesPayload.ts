import type { ServiceChampPrestataire } from "@/components/services/ServiceChampPrestataireFormModal";

// Coerce les valeurs des champs personnalisés du prestataire selon leur type_champ avant envoi à
// l'API — même logique que RapportJournalierForm.tsx (buildDonneesPayload local), extraite ici pour
// être partagée entre les formulaires prestataire (Add/Edit/QuickAdd/compléments) sans diverger.
// `effacerVides` (modification d'une fiche existante) : un champ facultatif vidé par l'utilisateur ("")
// est envoyé à null, sinon l'API garderait l'ancienne valeur. Un champ jamais touché (undefined) est omis.
export function buildDonneesPayload(
  champsActifs: ServiceChampPrestataire[],
  values: Record<string, string | boolean | null>,
  { effacerVides = false }: { effacerVides?: boolean } = {}
): Record<string, unknown> {
  const out: Record<string, unknown> = {}
  for (const champ of champsActifs) {
    const valeur = values[champ.cle]
    if (valeur === "" && effacerVides && !champ.obligatoire) { out[champ.cle] = null; continue }
    // null = valeur effacée : surtout pas de Number(null), qui vaudrait 0.
    if (valeur === undefined || valeur === null || valeur === "") continue
    if (champ.type_champ === "NOMBRE") out[champ.cle] = Number(valeur)
    else if (champ.type_champ === "BOOLEEN") out[champ.cle] = Boolean(valeur)
    else out[champ.cle] = valeur
  }
  return out
}
