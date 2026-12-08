"use client";

import { useCallback, useEffect, useState } from "react";
import { useAuth } from "@/app/context/AuthContext";
import { useConfirm } from "@/components/providers/ConfirmProvider";
import { toast } from "react-toastify";
import { Trash2, X } from "lucide-react";

interface Props {
  prestataireId: string | null;
  isOpen: boolean;
  onClose: () => void;
  /** Limite la liste aux vérifications de cette campagne (fiche campagne). */
  campagneId?: string;
  /** Affiche les boutons de suppression (permission materiels_cases.suppression sur la campagne). */
  peutSupprimer?: boolean;
  /** Appelé après une suppression réussie (rechargement de la fiche : paiement recalculé ou retiré). */
  onChange?: () => void;
}

export default function PrestataireMaterielsModal({ prestataireId, isOpen, onClose, campagneId, peutSupprimer = false, onChange }: Props) {
  const { apiClient } = useAuth();
  const confirmer = useConfirm();
  const [loading, setLoading] = useState(false);
  const [materiels, setMateriels] = useState<any[]>([]);
  const [prestataire, setPrestataire] = useState<any | null>(null);
  const [suppressionEnCours, setSuppressionEnCours] = useState<string | null>(null);

  const charger = useCallback(async () => {
    if (!prestataireId) return;
    setLoading(true);
    try {
      const res = await apiClient(`/api/prestataires/${prestataireId}/materiels-cases`);
      const json = await res.json();
      if (!res.ok) throw new Error(json?.error || "Erreur chargement");
      const liste = json.materiels_cases || [];
      setMateriels(campagneId ? liste.filter((m: any) => m.id_campagne === campagneId) : liste);
      setPrestataire(json.prestataire || null);
    } catch (err) {
      console.error(err);
      setMateriels([]);
      setPrestataire(null);
    } finally {
      setLoading(false);
    }
  }, [apiClient, prestataireId, campagneId]);

  useEffect(() => {
    if (isOpen) charger();
  }, [isOpen, charger]);

  const supprimer = async (cible: { type: "ligne"; m: any } | { type: "tout" }) => {
    if (!prestataireId || !campagneId) return;
    const message =
      cible.type === "tout"
        ? "Supprimer toute la vérification matérielle de ce prestataire sur cette campagne ? Le paiement en attente lié sera retiré (il sera recréé à la prochaine vérification)."
        : `Supprimer la ligne « ${cible.m.nom_materiel} » ? Le paiement en attente sera recalculé.`;
    if (!(await confirmer({ titre: "Supprimer la vérification", message, libelleConfirmer: "Supprimer", danger: true }))) return;

    const cle = cible.type === "tout" ? "tout" : cible.m.id_materiels_case;
    setSuppressionEnCours(cle);
    try {
      const url =
        cible.type === "tout"
          ? `/api/campagnes/${campagneId}/prestataires/${prestataireId}/verification-materiel`
          : `/api/materiels-cases/${cible.m.id_materiels_case}`;
      const res = await apiClient(url, { method: "DELETE" });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(body.error || body.message || "Erreur lors de la suppression");
      toast.success(body.message || "Vérification supprimée");
      onChange?.();
      await charger();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Erreur lors de la suppression");
    } finally {
      setSuppressionEnCours(null);
    }
  };

  if (!isOpen) return null;

  const suppressionPossible = peutSupprimer && !!campagneId;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center max-sm:items-end max-sm:p-0">
      <div className="absolute inset-0 bg-black/40" onClick={onClose} />
      <div className="relative w-[95%] max-w-4xl bg-white dark:bg-gray-800 rounded-xl shadow-lg overflow-auto max-h-[80vh] max-sm:w-full max-sm:mx-0 max-sm:rounded-b-none max-sm:max-h-[92dvh] max-sm:border-b-[length:env(safe-area-inset-bottom)] max-sm:border-b-transparent max-sm:animate-in max-sm:slide-in-from-bottom max-sm:duration-200">
        <div className="flex items-center justify-between gap-2 p-4 border-b border-gray-100 dark:border-gray-700">
          <div>
            <h3 className="text-sm font-bold text-gray-900 dark:text-white">Vérifications matériel</h3>
            <p className="text-xs text-gray-500">{prestataire ? `${prestataire.nom} ${prestataire.prenom}` : "Prestataire"}</p>
          </div>
          <div className="flex items-center gap-2">
            {suppressionPossible && materiels.length > 0 && (
              <button
                onClick={() => supprimer({ type: "tout" })}
                disabled={suppressionEnCours !== null}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium bg-red-50 dark:bg-red-900/20 text-red-600 dark:text-red-400 hover:bg-red-100 dark:hover:bg-red-900/40 disabled:opacity-50"
              >
                <Trash2 className="w-3.5 h-3.5" />
                {suppressionEnCours === "tout" ? "Suppression…" : "Supprimer la vérification"}
              </button>
            )}
            <button onClick={onClose} aria-label="Fermer" className="p-2 rounded-md text-gray-500 hover:bg-gray-100 dark:hover:bg-gray-700 max-sm:min-w-11 max-sm:min-h-11 max-sm:inline-flex max-sm:items-center max-sm:justify-center">
              <X className="w-4 h-4" />
            </button>
          </div>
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
                    <div className="w-20 h-20 shrink-0 bg-gray-100 dark:bg-gray-700 rounded-md overflow-hidden flex items-center justify-center">
                      {m.photo_url ? (
                        <a href={m.photo_url} target="_blank" rel="noreferrer">
                          <img src={m.photo_url} alt={m.nom_materiel} className="object-cover w-full h-full" />
                        </a>
                      ) : (
                        <div className="text-xs text-gray-400">Pas de photo</div>
                      )}
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="text-sm font-semibold text-gray-900 dark:text-white">{m.nom_materiel}</div>
                          <div className="text-xs text-gray-400">{m.campagne?.nom_campagne ?? "Campagne inconnue"} · {new Date(m.date_creation).toLocaleString("fr-FR")}</div>
                        </div>
                        <div className="flex items-start gap-2">
                          <div className="text-right">
                            <div className={`text-xs font-semibold ${m.etat === 'MAUVAIS' ? 'text-red-600' : m.etat === 'MOYEN' ? 'text-amber-600' : 'text-emerald-700'}`}>{m.etat}</div>
                            {m.penalite_appliquer && <div className="text-xs text-red-500">Pénalité: {m.montant_penalite ? `${m.montant_penalite} XOF` : '—'}</div>}
                          </div>
                          {suppressionPossible && (
                            <button
                              title="Supprimer cette ligne"
                              aria-label={`Supprimer la ligne ${m.nom_materiel}`}
                              onClick={() => supprimer({ type: "ligne", m })}
                              disabled={suppressionEnCours !== null}
                              className="p-1.5 rounded-md text-red-500 hover:bg-red-50 dark:hover:bg-red-900/30 disabled:opacity-50"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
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
