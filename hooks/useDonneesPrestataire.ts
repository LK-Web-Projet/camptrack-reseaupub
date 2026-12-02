import { useCallback, useMemo, useState } from "react";
import type { ServiceChampPrestataire } from "@/components/services/ServiceChampPrestataireFormModal";
import { regrouperDonnees, reporterSaisie, saisirValeur, type ChampFusionne } from "@/lib/business/reglesServicesPrestataire";

type Valeurs = Record<string, string | boolean>;

// Réponses aux champs additionnels, partagées par les 3 formulaires prestataire (Add/Edit/QuickAdd). Une
// information demandée par plusieurs services n'est saisie qu'une fois : `donneesValues[champ.cle]` donne
// sa réponse, quelle que soit la clé d'origine, et elle est gardée quand les services changent.
export function useDonneesPrestataire(champsActifs: ChampFusionne<ServiceChampPrestataire>[]) {
  const [saisie, setDonneesValues] = useState<Valeurs>({});
  const [champsPrecedents, setChampsPrecedents] = useState(champsActifs);

  // Ajustement d'état pendant le rendu (recommandé par React plutôt qu'un effet).
  if (champsPrecedents !== champsActifs) {
    setChampsPrecedents(champsActifs);
    setDonneesValues(reporterSaisie(champsPrecedents, champsActifs, saisie));
  }

  const donneesValues = useMemo(
    () => ({ ...saisie, ...regrouperDonnees(champsActifs, saisie) }) as Valeurs,
    [champsActifs, saisie]
  );

  const setDonnee = useCallback((cle: string, valeur: string | boolean) => {
    const champ = champsActifs.find((c) => c.cle === cle);
    setDonneesValues((prev) => ({ ...prev, ...(champ ? saisirValeur(champ, valeur) : { [cle]: valeur }) }));
  }, [champsActifs]);

  return { donneesValues, setDonneesValues, setDonnee };
}
