"use client";

import { useState } from "react";
import { Pencil, Plus, ListChecks } from "lucide-react";
import { useAuth } from "@/app/context/AuthContext";
import { toast } from "react-toastify";
import ServiceChampRapportFormModal, { type ServiceChampRapport } from "@/components/services/ServiceChampRapportFormModal";

interface ServiceChampsRapportManagerProps {
  idService: string;
  champs: ServiceChampRapport[];
  onChanged: () => void;
}

const TYPE_LABELS: Record<string, string> = {
  NOMBRE: "Nombre",
  TEXTE: "Texte",
  HEURE: "Heure",
  BOOLEEN: "Oui/Non",
  LISTE_CHOIX: "Liste de choix",
}

const AGREGATION_LABELS: Record<string, string> = {
  SOMME: "Somme",
  MOYENNE: "Moyenne",
  MAX: "Maximum",
  DERNIERE_VALEUR: "Dernière valeur",
  LISTE: "Liste chronologique",
}

export default function ServiceChampsRapportManager({ idService, champs, onChanged }: ServiceChampsRapportManagerProps) {
  const { apiClient, hasPermission } = useAuth();
  const peutConfigurer = hasPermission("services.ecriture");
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [champToEdit, setChampToEdit] = useState<ServiceChampRapport | null>(null);
  const [togglingId, setTogglingId] = useState<string | null>(null);

  const sorted = [...champs].sort((a, b) => a.ordre - b.ordre);

  async function toggleActif(champ: ServiceChampRapport) {
    setTogglingId(champ.id_champ_rapport);
    try {
      const res = await apiClient(`/api/services/${idService}/champs-rapport/${champ.id_champ_rapport}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ actif: !champ.actif }),
      });
      if (!res.ok) throw new Error("Erreur lors de la mise à jour");
      toast.success(champ.actif ? "Champ désactivé" : "Champ réactivé");
      onChanged();
    } catch {
      toast.error("Erreur lors de la mise à jour");
    } finally {
      setTogglingId(null);
    }
  }

  return (
    <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-100 dark:border-gray-700 shadow-sm overflow-hidden">
      <div className="flex items-center justify-between px-5 py-4 border-b border-gray-100 dark:border-gray-700">
        <div className="flex items-center gap-3">
          <div className="w-8 h-8 rounded-xl bg-[#d61353]/10 flex items-center justify-center">
            <ListChecks className="w-4 h-4 text-[#d61353]" />
          </div>
          <div>
            <h2 className="text-sm font-bold text-gray-900 dark:text-white">Champs du rapport journalier</h2>
            <p className="text-xs text-gray-400">Informations à collecter chaque jour pour ce service</p>
          </div>
        </div>
        {peutConfigurer && (
          <button onClick={() => { setChampToEdit(null); setIsModalOpen(true); }}
            className="flex items-center gap-2 bg-[#d61353] hover:bg-[#b01044] text-white px-3 h-8 rounded-lg transition text-xs font-medium shadow-sm whitespace-nowrap">
            <Plus className="w-3.5 h-3.5" />
            Ajouter un champ
          </button>
        )}
      </div>

      {sorted.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-10 gap-2">
          <div className="w-12 h-12 rounded-2xl bg-gray-100 dark:bg-gray-700 flex items-center justify-center">
            <ListChecks className="w-6 h-6 text-gray-300 dark:text-gray-500" />
          </div>
          <p className="text-sm text-gray-400">Aucun champ configuré pour l&apos;instant</p>
          <p className="text-xs text-gray-400">Seuls les champs de base (date, heures, arrêts et photos) seront collectés</p>
        </div>
      ) : (
        <div className="divide-y divide-gray-50 dark:divide-gray-700/50">
          {sorted.map((champ) => (
            <div key={champ.id_champ_rapport} className={`flex items-center justify-between gap-3 px-5 py-3 ${!champ.actif ? "opacity-50" : ""}`}>
              <div className="min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="text-sm font-medium text-gray-900 dark:text-white">{champ.label}</span>
                  <span className="text-xs font-mono text-gray-400">{champ.cle}</span>
                  {champ.obligatoire && (
                    <span className="text-xs bg-red-50 text-red-600 dark:bg-red-900/20 dark:text-red-400 px-1.5 py-0.5 rounded-full">Obligatoire</span>
                  )}
                  {!champ.actif && (
                    <span className="text-xs bg-gray-100 text-gray-500 dark:bg-gray-700 dark:text-gray-400 px-1.5 py-0.5 rounded-full">Désactivé</span>
                  )}
                </div>
                <p className="text-xs text-gray-400 mt-0.5">
                  {TYPE_LABELS[champ.type_champ] ?? champ.type_champ}
                  {champ.unite ? ` · ${champ.unite}` : ""}
                  {" · Agrégation : "}
                  {champ.agregation ? (AGREGATION_LABELS[champ.agregation] ?? champ.agregation) : "aucune"}
                </p>
              </div>
              {peutConfigurer && (
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    onClick={() => toggleActif(champ)}
                    disabled={togglingId === champ.id_champ_rapport}
                    title={champ.actif ? "Désactiver" : "Réactiver"}
                    className={`text-xs px-2.5 h-7 rounded-lg font-medium transition border ${
                      champ.actif
                        ? "bg-white dark:bg-gray-700 text-gray-500 border-gray-200 dark:border-gray-600 hover:bg-gray-50"
                        : "bg-emerald-50 text-emerald-600 border-emerald-200 hover:bg-emerald-100"
                    }`}
                  >
                    {champ.actif ? "Désactiver" : "Réactiver"}
                  </button>
                  <button title="Modifier" aria-label="Modifier" onClick={() => { setChampToEdit(champ); setIsModalOpen(true); }}
                    className="p-1.5 rounded-lg bg-blue-50 dark:bg-blue-900/20 text-blue-600 dark:text-blue-400 hover:bg-blue-100 dark:hover:bg-blue-900/40 transition">
                    <Pencil className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      <ServiceChampRapportFormModal
        isOpen={isModalOpen}
        onClose={() => { setIsModalOpen(false); setChampToEdit(null); }}
        idService={idService}
        champ={champToEdit}
        onSaved={onChanged}
      />
    </div>
  );
}
