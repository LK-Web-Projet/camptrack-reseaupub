import { useState, useEffect, useCallback } from "react";
import { useAuth } from "@/app/context/AuthContext";
import type { ServiceChampPrestataire } from "@/components/services/ServiceChampPrestataireFormModal";

interface UseServiceChampsPrestataireReturn {
  necessiteVehicule: boolean;
  champsActifs: ServiceChampPrestataire[];
  loading: boolean;
}

// Charge, pour un service donné, s'il nécessite un véhicule et la liste de ses champs
// personnalisés actifs (triés par ordre) — utilisé par les 3 formulaires prestataire
// (AddPrestataire, EditPrestataire, QuickAddPrestataireModal) pour que leur logique de
// fetch/rendu dynamique ne diverge pas silencieusement au fil du temps.
export function useServiceChampsPrestataire(idService: string | undefined | null): UseServiceChampsPrestataireReturn {
  const { apiClient } = useAuth();
  const [necessiteVehicule, setNecessiteVehicule] = useState(true);
  const [champsActifs, setChampsActifs] = useState<ServiceChampPrestataire[]>([]);
  const [loading, setLoading] = useState(false);

  const fetchData = useCallback(async () => {
    if (!idService) {
      setNecessiteVehicule(true);
      setChampsActifs([]);
      return;
    }
    setLoading(true);
    try {
      const [serviceRes, champsRes] = await Promise.all([
        apiClient(`/api/services/${idService}`),
        apiClient(`/api/services/${idService}/champs-prestataire`),
      ]);
      if (serviceRes.ok) {
        const data = await serviceRes.json();
        setNecessiteVehicule(data.service?.necessite_vehicule ?? true);
      }
      if (champsRes.ok) {
        const data = await champsRes.json();
        const champs = (data.champs ?? []) as ServiceChampPrestataire[];
        setChampsActifs(champs.filter((c) => c.actif).sort((a, b) => a.ordre - b.ordre));
      }
    } finally {
      setLoading(false);
    }
  }, [apiClient, idService]);

  useEffect(() => { fetchData(); }, [fetchData]);

  return { necessiteVehicule, champsActifs, loading };
}
