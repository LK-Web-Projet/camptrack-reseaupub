"use client";

import { useState, useEffect } from "react";
import { Pencil, Trash2, Plus, Wallet, Search } from "lucide-react";
import AddConfigurationPaiement, { type ConfigurationPaiement } from "@/components/configurations-paiement/AddConfigurationPaiement";
import EditConfigurationPaiement from "@/components/configurations-paiement/EditConfigurationPaiement";
import DeleteConfigurationPaiement from "@/components/configurations-paiement/DeleteConfigurationPaiement";
import { useAuth } from "@/app/context/AuthContext";
import { toast } from "react-toastify";
import { Input } from "@/components/ui/input";

export default function ConfigurationPaiementTable() {
  const [configurations, setConfigurations] = useState<ConfigurationPaiement[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchInput, setSearchInput] = useState("");

  const { apiClient, user, hasPermission } = useAuth();
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [isDeleteModalOpen, setIsDeleteModalOpen] = useState(false);
  const [configToEdit, setConfigToEdit] = useState<ConfigurationPaiement | null>(null);
  const [configToDelete, setConfigToDelete] = useState<ConfigurationPaiement | null>(null);

  const isAdmin = hasPermission("configurations_paiement.ecriture");

  const fetchConfigurations = async () => {
    setLoading(true);
    try {
      const res = await apiClient("/api/configurations-paiement");
      if (!res.ok) throw new Error("Erreur API");
      const data = await res.json();
      setConfigurations(data.configurations || []);
    } catch (error) {
      console.error("Erreur API :", error);
      toast.error("Impossible de charger les configurations de paiement");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchConfigurations();
  }, [apiClient]);

  const filtered = configurations.filter((c) =>
    c.service.nom.toLowerCase().includes(searchInput.toLowerCase()) ||
    c.type_client.toLowerCase().includes(searchInput.toLowerCase())
  );

  return (
    <div className="min-h-screen bg-gray-50 dark:bg-gray-900 p-4 sm:p-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 mb-6">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-[#d61353]/10 flex items-center justify-center shrink-0">
            <Wallet className="w-5 h-5 text-[#d61353]" />
          </div>
          <div>
            <h1 className="text-lg font-bold text-gray-900 dark:text-white">Configuration des paiements</h1>
            <p className="text-xs text-gray-400 dark:text-gray-500">{filtered.length} résultat{filtered.length > 1 ? "s" : ""}</p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <div className="relative flex-1 sm:w-60">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
            <Input placeholder="Rechercher un service..." value={searchInput} onChange={(e) => setSearchInput(e.target.value)} className="pl-9 h-9 bg-white dark:bg-gray-800 border-gray-200 dark:border-gray-700 text-sm" />
          </div>
          {isAdmin && (
            <button onClick={() => setIsAddModalOpen(true)} className="flex items-center gap-2 bg-[#d61353] hover:bg-[#b01044] text-white px-4 h-9 rounded-lg transition text-sm font-medium shadow-sm whitespace-nowrap">
              <Plus className="w-4 h-4" />
              <span className="hidden sm:inline">Nouvelle configuration</span>
              <span className="sm:hidden">Ajouter</span>
            </button>
          )}
        </div>
      </div>

      <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-100 dark:border-gray-700 shadow-sm overflow-hidden">
        {loading ? (
          <div className="flex flex-col items-center justify-center py-16 gap-3">
            <div className="w-8 h-8 border-4 border-[#d61353]/20 border-t-[#d61353] rounded-full animate-spin" />
            <p className="text-sm text-gray-400">Chargement des configurations...</p>
          </div>
        ) : filtered.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-16 gap-3">
            <div className="w-14 h-14 rounded-2xl bg-gray-100 dark:bg-gray-700 flex items-center justify-center">
              <Wallet className="w-7 h-7 text-gray-300 dark:text-gray-500" />
            </div>
            <p className="text-sm text-gray-500 dark:text-gray-400">Aucune configuration trouvée</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full tableau-cartes">
              <thead>
                <tr className="border-b border-gray-100 dark:border-gray-700 bg-gray-50/70 dark:bg-gray-700/30">
                  {["Service", "Type de client", "Montant de base", "Montant de pénalité", "Montant de désinstallation", "Actions"].map(h => (
                    <th key={h} className="px-4 py-3 text-left text-xs font-semibold text-gray-500 dark:text-gray-400 uppercase tracking-wider">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-50 dark:divide-gray-700/50">
                {filtered.map((c) => (
                  <tr key={c.id_configuration} className="hover:bg-gray-50/70 dark:hover:bg-gray-700/20 transition-colors">
                    <td data-titre className="px-4 py-3.5">
                      <div className="flex items-center gap-3">
                        <div className="w-8 h-8 rounded-lg bg-orange-50 dark:bg-orange-900/20 flex items-center justify-center shrink-0">
                          <Wallet className="w-4 h-4 text-orange-500" />
                        </div>
                        <span className="text-sm font-medium text-gray-900 dark:text-white">{c.service.nom}</span>
                      </div>
                    </td>
                    <td data-label="Type de client" className="px-4 py-3.5">
                      <span className="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium bg-blue-50 text-blue-700 dark:bg-blue-900/20 dark:text-blue-400">
                        {c.type_client}
                      </span>
                    </td>
                    <td data-label="Montant de base" className="px-4 py-3.5 text-sm text-gray-700 dark:text-gray-300 whitespace-nowrap">
                      {c.montant_base.toLocaleString("fr-FR")} FCFA
                    </td>
                    <td data-label="Montant de pénalité" className="px-4 py-3.5 text-sm text-gray-700 dark:text-gray-300 whitespace-nowrap">
                      {c.montant_penalite.toLocaleString("fr-FR")} FCFA
                    </td>
                    <td data-label="Montant de désinstallation" className="px-4 py-3.5 text-sm text-gray-700 dark:text-gray-300 whitespace-nowrap">
                      {c.montant_desinstallation.toLocaleString("fr-FR")} FCFA
                    </td>
                    <td data-actions className="px-4 py-3.5">
                      {isAdmin && (
                        <div className="flex items-center gap-1.5">
                          <button title="Modifier" aria-label="Modifier" onClick={() => { setConfigToEdit(c); setIsEditModalOpen(true); }} className="p-1.5 rounded-lg bg-blue-50 dark:bg-blue-900/20 text-blue-600 dark:text-blue-400 hover:bg-blue-100 dark:hover:bg-blue-900/40 transition">
                            <Pencil className="w-4 h-4" />
                          </button>
                          <button title="Supprimer" aria-label="Supprimer" onClick={() => { setConfigToDelete(c); setIsDeleteModalOpen(true); }} className="p-1.5 rounded-lg bg-red-50 dark:bg-red-900/20 text-red-500 dark:text-red-400 hover:bg-red-100 dark:hover:bg-red-900/40 transition">
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <AddConfigurationPaiement isOpen={isAddModalOpen} onClose={() => setIsAddModalOpen(false)} onSaved={fetchConfigurations} />
      {configToEdit && <EditConfigurationPaiement isOpen={isEditModalOpen} onClose={() => { setIsEditModalOpen(false); setConfigToEdit(null); }} configuration={configToEdit} onSaved={fetchConfigurations} />}
      {configToDelete && <DeleteConfigurationPaiement isOpen={isDeleteModalOpen} onClose={() => { setIsDeleteModalOpen(false); setConfigToDelete(null); }} configuration={configToDelete} onSaved={fetchConfigurations} />}
    </div>
  );
}
