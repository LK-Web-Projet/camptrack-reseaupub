import { useState, useEffect, useCallback } from "react";
import { useAuth } from "@/app/context/AuthContext";
import type { ServiceChampPrestataire } from "@/components/services/ServiceChampPrestataireFormModal";
import { fusionnerChamps } from "@/lib/business/reglesServicesPrestataire";

interface UseServiceChampsPrestataireReturn {
  necessiteVehicule: boolean;
  champsActifs: ServiceChampPrestataire[];
  loading: boolean;
}

// Charge, pour un service donné, s'il nécessite un véhicule et la liste de ses champs
// personnalisés actifs (triés par ordre) — utilisé par les 3 formulaires prestataire
// (AddPrestataire, EditPrestataire, QuickAddPrestataireModal) pour que leur logique de
// fetch/rendu dynamique ne diverge pas silencieusement au fil du temps.
// Avec des services secondaires, leurs champs personnalisés s'ajoutent à ceux du principal (même
// fusion que côté API) ; le besoin de véhicule ne dépend que du service principal.
export function useServiceChampsPrestataire(
  idService: string | undefined | null,
  idsServicesSecondaires: string[] = []
): UseServiceChampsPrestataireReturn {
  const { apiClient } = useAuth();
  const [necessiteVehicule, setNecessiteVehicule] = useState(true);
  const [champsActifs, setChampsActifs] = useState<ServiceChampPrestataire[]>([]);
  const [loading, setLoading] = useState(false);
  const cleSecondaires = [...idsServicesSecondaires].sort().join(",");

  const fetchData = useCallback(async () => {
    if (!idService) {
      setNecessiteVehicule(true);
      setChampsActifs([]);
      return;
    }
    setLoading(true);
    try {
      const idsSecondaires = cleSecondaires ? cleSecondaires.split(",").filter((id) => id !== idService) : [];
      const chargerChamps = async (id: string) => {
        const res = await apiClient(`/api/services/${id}/champs-prestataire`);
        if (!res.ok) return [] as ServiceChampPrestataire[];
        const data = await res.json();
        return ((data.champs ?? []) as ServiceChampPrestataire[]).filter((c) => c.actif);
      };
      const [serviceRes, ...listesChamps] = await Promise.all([
        apiClient(`/api/services/${idService}`),
        chargerChamps(idService),
        ...idsSecondaires.map(chargerChamps),
      ]);
      if (serviceRes.ok) {
        const data = await serviceRes.json();
        setNecessiteVehicule(data.service?.necessite_vehicule ?? true);
      }
      // Ordre : champs du principal d'abord, puis ceux des secondaires (chacun trié par `ordre`).
      const triees = listesChamps.map((l) => [...l].sort((a, b) => a.ordre - b.ordre));
      setChampsActifs(fusionnerChamps(triees));
    } finally {
      setLoading(false);
    }
  }, [apiClient, idService, cleSecondaires]);

  useEffect(() => { fetchData(); }, [fetchData]);

  return { necessiteVehicule, champsActifs, loading };
}
