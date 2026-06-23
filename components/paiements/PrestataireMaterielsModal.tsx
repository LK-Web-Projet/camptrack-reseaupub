"use client";

import { useEffect, useState } from "react";
import { useAuth } from "@/app/context/AuthContext";
import { X } from "lucide-react";

export default function PrestataireMaterielsModal({ prestataireId, isOpen, onClose }: { prestataireId: string | null; isOpen: boolean; onClose: () => void; }) {
  const { apiClient } = useAuth();
  const [loading, setLoading] = useState(false);
  const [materiels, setMateriels] = useState<any[]>([]);
  const [prestataire, setPrestataire] = useState<any | null>(null);

  useEffect(() => {
    if (!isOpen || !prestataireId) return;
    let mounted = true;
    const load = async () => {
      setLoading(true);
      try {
        const res = await apiClient(`/api/prestataires/${prestataireId}/materiels-cases`);
        const json = await res.json();
        if (!res.ok) throw new Error(json?.error || "Erreur chargement");
        if (!mounted) return;
        setMateriels(json.materiels_cases || []);
        setPrestataire(json.prestataire || null);
      } catch (err) {
        console.error(err);
        setMateriels([]);
        setPrestataire(null);
      } finally {
        if (mounted) setLoading(false);
      }
    };
    load();
    return () => { mounted = false; };
  }, [apiClient, prestataireId, isOpen]);

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center">
      <div className="absolute inset-0 bg-black/40" onClick={onClose} />
      <div className="relative w-[95%] max-w-4xl bg-white dark:bg-gray-800 rounded-xl shadow-lg overflow-auto max-h-[80vh]">
        <div className="flex items-center justify-between p-4 border-b border-gray-100 dark:border-gray-700">
          <div>
            <h3 className="text-sm font-bold text-gray-900 dark:text-white">Vérifications matériel</h3>
            <p className="text-xs text-gray-500">{prestataire ? `${prestataire.nom} ${prestataire.prenom}` : "Prestataire"}</p>
          </div>
          <button onClick={onClose} className="p-2 rounded-md text-gray-500 hover:bg-gray-100 dark:hover:bg-gray-700">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 space-y-3">
          {loading ? (
            <div className="flex items-center justify-center py-12">
              <div className="w-8 h-8 border-4 border-[#d61353]/20 border-t-[#d61353] rounded-full animate-spin" />
            </div>
          ) : materiels.length === 0 ? (
            <div className="py-12 text-center text-sm text-gray-500">Aucune vérification matérielle trouvée.</div>
          ) : (
            <div className="space-y-4">
              {materiels.map((m) => (
                <div key={m.id_materiels_case} className="bg-white dark:bg-gray-900 border border-gray-100 dark:border-gray-700 rounded-lg p-3">
                  <div className="flex items-start gap-3">
                    <div className="w-20 h-20 bg-gray-100 dark:bg-gray-700 rounded-md overflow-hidden flex items-center justify-center">
                      {m.photo_url ? (
                        <a href={m.photo_url} target="_blank" rel="noreferrer">
                          <img src={m.photo_url} alt={m.nom_materiel} className="object-cover w-full h-full" />
                        </a>
                      ) : (
                        <div className="text-xs text-gray-400">Pas de photo</div>
                      )}
                    </div>
                    <div className="flex-1">
                      <div className="flex items-center justify-between">
                        <div>
                          <div className="text-sm font-semibold text-gray-900 dark:text-white">{m.nom_materiel}</div>
                          <div className="text-xs text-gray-400">{m.campagne?.nom_campagne ?? "Campagne inconnue"} · {new Date(m.date_creation).toLocaleString()}</div>
                        </div>
                        <div className="text-right">
                          <div className={`text-xs font-semibold ${m.etat === 'MAUVAIS' ? 'text-red-600' : m.etat === 'MOYEN' ? 'text-amber-600' : 'text-emerald-700'}`}>{m.etat}</div>
                          {m.penalite_appliquer && <div className="text-xs text-red-500">Pénalité: {m.montant_penalite ? `${m.montant_penalite} XOF` : '—'}</div>}
                        </div>
                      </div>
                      {m.description && <p className="text-sm text-gray-600 dark:text-gray-300 mt-2">{m.description}</p>}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
