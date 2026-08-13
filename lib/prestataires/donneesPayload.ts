import type { ServiceChampPrestataire } from "@/components/services/ServiceChampPrestataireFormModal";

// Coerce les valeurs des champs personnalisés du prestataire selon leur type_champ avant envoi à
// l'API — même logique que RapportJournalierForm.tsx (buildDonneesPayload local), extraite ici pour
// être partagée entre les 3 formulaires prestataire (Add/Edit/QuickAdd) sans diverger.
export function buildDonneesPayload(
  champsActifs: ServiceChampPrestataire[],
  values: Record<string, string | boolean>
): Record<string, unknown> {
  const out: Record<string, unknown> = {}
  for (const champ of champsActifs) {
    const valeur = values[champ.cle]
    if (valeur === undefined || valeur === "") continue
    if (champ.type_champ === "NOMBRE") out[champ.cle] = Number(valeur)
    else if (champ.type_champ === "BOOLEEN") out[champ.cle] = Boolean(valeur)
    else out[champ.cle] = valeur
  }
  return out
}
