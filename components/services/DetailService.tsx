"use client";

import { useState, useEffect, useCallback } from "react";
import Link from "next/link";
import { useAuth } from "@/app/context/AuthContext";
import { toast } from "react-toastify";
import { ArrowLeft, Briefcase, Settings2 } from "lucide-react";
import ServiceChampsRapportManager from "@/components/services/ServiceChampsRapportManager";
import type { ServiceChampRapport } from "@/components/services/ServiceChampRapportFormModal";

type ModeRapportService = "INSTALLATION_SIMPLE" | "DEPLOIEMENT_JOURNALIER" | "VISITE_PONCTUELLE";

interface ServiceDetail {
  id_service: string;
  nom: string;
  description: string | null;
  mode_rapport: ModeRapportService;
  created_at: string;
  champs_rapport: ServiceChampRapport[];
  campagnes: Array<{ id_campagne: string }>;
  prestataires: Array<{ id_prestataire: string }>;
}

const MODE_OPTIONS: Array<{ value: ModeRapportService; label: string; description: string }> = [
  {
    value: "INSTALLATION_SIMPLE",
    label: "Installation simple (par défaut)",
    description: "Rapport standard basé sur les prestataires affectés (plaques, paiements) — ex: tricycles.",
  },
  {
    value: "DEPLOIEMENT_JOURNALIER",
    label: "Déploiement journalier",
    description: "Un rapport par jour de déploiement (heures, arrêts, photos, champs personnalisés), agrégé en rapport global — ex: vélos publicitaires.",
  },
  {
    value: "VISITE_PONCTUELLE",
    label: "Visite ponctuelle",
    description: "Rapport journalier sur un lieu fixe par défaut (ex: distribution de flyers) — peut aussi inclure plusieurs arrêts et un itinéraire si l'équipe se déplace.",
  },
];

export default function DetailService({ id }: { id: string }) {
  const { apiClient, user } = useAuth();
  const isAdmin = user?.type_user === "ADMIN";

  const [service, setService] = useState<ServiceDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [savingMode, setSavingMode] = useState(false);

  const fetchService = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiClient(`/api/services/${id}`);
      if (!res.ok) throw new Error("Service introuvable");
      const data = await res.json();
      setService(data.service);
    } catch {
      toast.error("Impossible de charger le service");
    } finally {
      setLoading(false);
    }
  }, [apiClient, id]);

  useEffect(() => { fetchService(); }, [fetchService]);

  async function handleModeChange(mode: ModeRapportService) {
    if (!service || mode === service.mode_rapport) return;
    setSavingMode(true);
    try {
      const res = await apiClient(`/api/services/${id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mode_rapport: mode }),
      });
      if (!res.ok) throw new Error("Erreur lors de la mise à jour");
      toast.success("Mode de rapport mis à jour");
      fetchService();
    } catch {
      toast.error("Erreur lors de la mise à jour du mode de rapport");
    } finally {
      setSavingMode(false);
    }
  }

  if (loading) {
    return (
      <div className="flex justify-center py-16">
        <div className="w-8 h-8 border-4 border-[#d61353]/20 border-t-[#d61353] rounded-full animate-spin" />
      </div>
    );
  }

  if (!service) {
    return (
      <div className="min-h-screen bg-gray-50 dark:bg-gray-900 p-6 text-center">
        <p className="text-sm text-gray-400">Service introuvable.</p>
        <Link href="/dashboard/services" className="text-[#d61353] text-sm hover:underline mt-2 inline-block">Retour aux services</Link>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-50 dark:bg-gray-900 p-4 sm:p-6 space-y-6">
      <div>
        <Link href="/dashboard/services" className="inline-flex items-center gap-1.5 text-xs text-gray-400 hover:text-gray-600 dark:hover:text-gray-300 transition mb-3">
          <ArrowLeft className="w-3.5 h-3.5" /> Retour aux services
        </Link>
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-[#d61353]/10 flex items-center justify-center shrink-0">
            <Briefcase className="w-5 h-5 text-[#d61353]" />
          </div>
          <div>
            <h1 className="text-lg font-bold text-gray-900 dark:text-white">{service.nom}</h1>
            {service.description && <p className="text-xs text-gray-400 dark:text-gray-500">{service.description}</p>}
          </div>
        </div>
      </div>

      <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-100 dark:border-gray-700 shadow-sm p-5">
        <div className="flex items-center gap-3 mb-4">
          <div className="w-8 h-8 rounded-xl bg-[#d61353]/10 flex items-center justify-center">
            <Settings2 className="w-4 h-4 text-[#d61353]" />
          </div>
          <div>
            <h2 className="text-sm font-bold text-gray-900 dark:text-white">Mode de rapport</h2>
            <p className="text-xs text-gray-400">Détermine comment les rapports de campagne sont collectés pour ce service</p>
          </div>
        </div>

        <div className="space-y-2">
          {MODE_OPTIONS.map((opt) => (
            <label key={opt.value}
              className={`flex items-start gap-3 p-3 rounded-lg border cursor-pointer transition ${
                service.mode_rapport === opt.value
                  ? "border-[#d61353]/40 bg-[#d61353]/5"
                  : "border-gray-100 dark:border-gray-700 hover:bg-gray-50 dark:hover:bg-gray-700/30"
              } ${!isAdmin ? "cursor-default" : ""}`}
            >
              <input
                type="radio"
                name="mode_rapport"
                className="mt-1 accent-[#d61353]"
                checked={service.mode_rapport === opt.value}
                disabled={!isAdmin || savingMode}
                onChange={() => handleModeChange(opt.value)}
              />
              <div>
                <p className="text-sm font-medium text-gray-900 dark:text-white">{opt.label}</p>
                <p className="text-xs text-gray-400">{opt.description}</p>
              </div>
            </label>
          ))}
        </div>
      </div>

      {service.mode_rapport !== "INSTALLATION_SIMPLE" && (
        <ServiceChampsRapportManager idService={id} champs={service.champs_rapport} onChanged={fetchService} />
      )}
    </div>
  );
}
