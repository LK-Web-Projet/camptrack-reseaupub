"use client";

import { useState } from "react";
import { Pencil, Plus, Wrench } from "lucide-react";
import { useAuth } from "@/app/context/AuthContext";
import { toast } from "react-toastify";
import MaterielServiceFormModal, { type MaterielService } from "@/components/services/MaterielServiceFormModal";

interface MaterielsServiceManagerProps {
  idService: string;
  materiels: MaterielService[];
  onChanged: () => void;
}

const fmt = (n: number) => new Intl.NumberFormat("fr-FR", { style: "currency", currency: "XOF", minimumFractionDigits: 0 }).format(n);

export default function MaterielsServiceManager({ idService, materiels, onChanged }: MaterielsServiceManagerProps) {
  const { apiClient, hasPermission } = useAuth();
  const peutConfigurer = hasPermission("services.ecriture");
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [materielToEdit, setMaterielToEdit] = useState<MaterielService | null>(null);
  const [togglingId, setTogglingId] = useState<string | null>(null);

  const sorted = [...materiels].sort((a, b) => a.ordre - b.ordre);

  async function toggleActif(materiel: MaterielService) {
    setTogglingId(materiel.id_materiel_service);
    try {
      const res = await apiClient(`/api/services/${idService}/materiels-service/${materiel.id_materiel_service}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ actif: !materiel.actif }),
      });
      if (!res.ok) throw new Error("Erreur lors de la mise à jour");
      toast.success(materiel.actif ? "Matériel désactivé" : "Matériel réactivé");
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
            <Wrench className="w-4 h-4 text-[#d61353]" />
          </div>
          <div>
            <h2 className="text-sm font-bold text-gray-900 dark:text-white">Matériels à vérifier</h2>
            <p className="text-xs text-gray-400">Checklist de vérification matérielle et pénalité par matériel dégradé, pour ce service</p>
          </div>
        </div>
        {peutConfigurer && (
          <button onClick={() => { setMaterielToEdit(null); setIsModalOpen(true); }}
            className="flex items-center gap-2 bg-[#d61353] hover:bg-[#b01044] text-white px-3 h-8 rounded-lg transition text-xs font-medium shadow-sm whitespace-nowrap">
            <Plus className="w-3.5 h-3.5" />
            Ajouter un matériel
          </button>
        )}
      </div>

      {sorted.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-10 gap-2">
          <div className="w-12 h-12 rounded-2xl bg-gray-100 dark:bg-gray-700 flex items-center justify-center">
            <Wrench className="w-6 h-6 text-gray-300 dark:text-gray-500" />
          </div>
          <p className="text-sm text-gray-400">Aucun matériel configuré pour l&apos;instant</p>
          <p className="text-xs text-gray-400">La vérification utilisera le constat générique par défaut</p>
        </div>
      ) : (
        <div className="divide-y divide-gray-50 dark:divide-gray-700/50">
          {sorted.map((materiel) => (
            <div key={materiel.id_materiel_service} className={`flex items-center justify-between gap-3 px-5 py-3 ${!materiel.actif ? "opacity-50" : ""}`}>
              <div className="min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="text-sm font-medium text-gray-900 dark:text-white">{materiel.nom_materiel}</span>
                  {!materiel.actif && (
                    <span className="text-xs bg-gray-100 text-gray-500 dark:bg-gray-700 dark:text-gray-400 px-1.5 py-0.5 rounded-full">Désactivé</span>
                  )}
                </div>
                <p className="text-xs text-gray-400 mt-0.5">Pénalité si dégradé : {fmt(materiel.montant_penalite)}</p>
              </div>
              {peutConfigurer && (
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    onClick={() => toggleActif(materiel)}
                    disabled={togglingId === materiel.id_materiel_service}
                    title={materiel.actif ? "Désactiver" : "Réactiver"}
                    className={`text-xs px-2.5 h-7 rounded-lg font-medium transition border ${
                      materiel.actif
                        ? "bg-white dark:bg-gray-700 text-gray-500 border-gray-200 dark:border-gray-600 hover:bg-gray-50"
                        : "bg-emerald-50 text-emerald-600 border-emerald-200 hover:bg-emerald-100"
                    }`}
                  >
                    {materiel.actif ? "Désactiver" : "Réactiver"}
                  </button>
                  <button title="Modifier" aria-label="Modifier" onClick={() => { setMaterielToEdit(materiel); setIsModalOpen(true); }}
                    className="p-1.5 rounded-lg bg-blue-50 dark:bg-blue-900/20 text-blue-600 dark:text-blue-400 hover:bg-blue-100 dark:hover:bg-blue-900/40 transition">
                    <Pencil className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      <MaterielServiceFormModal
        isOpen={isModalOpen}
        onClose={() => { setIsModalOpen(false); setMaterielToEdit(null); }}
        idService={idService}
        materiel={materielToEdit}
        onSaved={onChanged}
      />
    </div>
  );
}
