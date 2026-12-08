"use client";

import { useState, useEffect } from "react";
import { X, CheckCircle, AlertCircle, Layers } from "lucide-react";
import { useAuth } from "@/app/context/AuthContext";
import { toast } from "react-toastify";

export interface CampagneSerieEnAttente {
    id_campagne: string;
    nom_campagne: string;
    date_fin: string;
}

interface Props {
    isOpen: boolean;
    onClose: () => void;
    onSuccess: () => void;
    prestataireId: string;
    prestataireName: string;
    /** Campagnes de la série où le prestataire est encore à désinstaller, de la plus ancienne à la plus récente. */
    campagnes: CampagneSerieEnAttente[];
}

const RAISONS: Record<string, string> = {
    DEJA_DESINSTALLEE: "déjà désinstallé",
    CAMPAGNE_ANNULEE: "campagne annulée",
    AFFECTATION_ANNULEE: "affectation annulée",
    CAMPAGNE_EN_COURS: "campagne pas encore terminée",
};

/**
 * Fin de mission d'un prestataire sur toutes les campagnes d'une série en une fois
 * (POST /api/campagnes/desinstallation/serie). Un seul paiement pour la série, sur la dernière campagne.
 */
export default function EndAssignmentSerieModal({ isOpen, onClose, onSuccess, prestataireId, prestataireName, campagnes }: Props) {
    const { apiClient } = useAuth();
    const [loading, setLoading] = useState(false);
    const [isReassignment, setIsReassignment] = useState(false);
    const [montant, setMontant] = useState<number | null>(null);
    const derniere = campagnes[campagnes.length - 1];
    const idDerniere = derniere?.id_campagne;

    useEffect(() => {
        // Pas de remise à zéro ici : la page crée la fenêtre à neuf à chaque ouverture.
        if (!isOpen || !idDerniere) return;
        // Montant configuré pour la campagne qui portera le paiement (la dernière)
        apiClient(`/api/paiements/calculer/${idDerniere}/${prestataireId}`)
            .then((res) => (res.ok ? res.json() : null))
            .then((data) => setMontant(data?.calcul?.montant_desinstallation ?? null))
            .catch(() => { /* pas bloquant : message générique */ });
    }, [isOpen, idDerniere, prestataireId, apiClient]);

    if (!isOpen || !derniere) return null;

    const montantLabel = montant !== null ? `${montant.toLocaleString("fr-FR")} FCFA` : null;

    const handleConfirm = async () => {
        setLoading(true);
        try {
            const res = await apiClient("/api/campagnes/desinstallation/serie", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    id_campagne: derniere.id_campagne,
                    id_prestataire: prestataireId,
                    ids_campagnes: campagnes.map((c) => c.id_campagne),
                    mode: isReassignment ? "REASSIGNATION" : "STANDARD",
                }),
            });
            const data = await res.json().catch(() => ({}));
            if (!res.ok) throw new Error(data.error || data.message || "Erreur lors de la fin de mission");

            toast.success(`${prestataireName} : ${data.message ?? "fin de mission enregistrée"}`);
            const ignorees: { nom_campagne: string; raison: string }[] = data.data?.ignorees ?? [];
            if (ignorees.length > 0) {
                toast.info(`Non traitées : ${ignorees.map((i) => `${i.nom_campagne} (${RAISONS[i.raison] ?? i.raison})`).join(", ")}`);
            }
            onSuccess();
            onClose();
        } catch (err) {
            toast.error(err instanceof Error ? err.message : "Erreur inconnue");
            onSuccess(); // recharger : la situation a pu changer (erreur 409)
        } finally {
            setLoading(false);
        }
    };

    return (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 max-sm:items-end max-sm:p-0">
            <div className="fixed inset-0 bg-black/50 backdrop-blur-sm" onClick={loading ? undefined : onClose} />

            <div className="relative z-10 bg-white dark:bg-gray-800 rounded-2xl shadow-2xl w-full max-w-md overflow-hidden max-sm:w-full max-sm:rounded-b-none max-sm:max-h-[92dvh] max-sm:overflow-y-auto max-sm:border-b-[length:env(safe-area-inset-bottom)] max-sm:border-b-transparent max-sm:animate-in max-sm:slide-in-from-bottom max-sm:duration-200">
                <div className="flex items-center justify-between px-5 py-4 border-b border-gray-100 dark:border-gray-700">
                    <div className="flex items-center gap-3">
                        <div className="w-8 h-8 rounded-xl bg-[#d61353]/10 flex items-center justify-center">
                            <Layers className="w-4 h-4 text-[#d61353]" />
                        </div>
                        <h3 className="text-base font-bold text-gray-900 dark:text-white">Fin de mission sur toute la série</h3>
                    </div>
                    <button onClick={onClose} disabled={loading} className="w-8 h-8 flex items-center justify-center rounded-lg text-gray-400 hover:bg-gray-100 dark:hover:bg-gray-700 transition max-sm:min-w-11 max-sm:min-h-11 max-sm:inline-flex max-sm:items-center max-sm:justify-center">
                        <X className="w-4 h-4" />
                    </button>
                </div>

                <div className="px-5 py-5 flex flex-col gap-4">
                    <div className="flex items-start gap-3 bg-amber-50 dark:bg-amber-900/20 border border-amber-200 dark:border-amber-800 rounded-xl p-4">
                        <AlertCircle className="w-5 h-5 text-amber-500 shrink-0 mt-0.5" />
                        <div className="text-sm text-amber-800 dark:text-amber-300 leading-relaxed">
                            <p>
                                Fin de mission de <strong>{prestataireName}</strong> sur ces {campagnes.length} campagnes, en une seule fois :
                            </p>
                            <ul className="mt-2 space-y-1 list-disc pl-5">
                                {campagnes.map((c) => (
                                    <li key={c.id_campagne}>
                                        {c.nom_campagne}
                                        <span className="text-amber-600/80 dark:text-amber-400/70"> · fin le {new Date(c.date_fin).toLocaleDateString("fr-FR")}</span>
                                    </li>
                                ))}
                            </ul>
                        </div>
                    </div>

                    <label className="flex items-start gap-3 p-4 border border-gray-200 dark:border-gray-600 rounded-xl cursor-pointer hover:bg-gray-50 dark:hover:bg-gray-700/30 transition">
                        <input
                            type="checkbox"
                            checked={isReassignment}
                            onChange={(e) => setIsReassignment(e.target.checked)}
                            className="w-4 h-4 mt-0.5 text-[#d61353] bg-gray-100 border-gray-300 rounded focus:ring-[#d61353] dark:bg-gray-700 dark:border-gray-600"
                        />
                        <div>
                            <span className="text-sm font-medium text-gray-900 dark:text-white">Le prestataire prend un nouveau panneau (Réassignation)</span>
                            <span className="block text-xs text-gray-500 dark:text-gray-400 mt-1">
                                {isReassignment
                                    ? "Aucun paiement de désinstallation ne sera généré."
                                    : `Un seul paiement de désinstallation${montantLabel ? ` de ${montantLabel}` : ""} pour toute la série, rattaché à « ${derniere.nom_campagne} » — sauf s'il a déjà été créé sur une campagne de la série.`}
                            </span>
                        </div>
                    </label>
                </div>

                <div className="flex items-center justify-end gap-3 px-5 py-4 border-t border-gray-100 dark:border-gray-700 bg-gray-50/50 dark:bg-gray-800/50">
                    <button onClick={onClose} disabled={loading} className="px-4 h-9 rounded-lg text-sm font-medium text-gray-600 dark:text-gray-300 bg-white dark:bg-gray-700 border border-gray-200 dark:border-gray-600 hover:bg-gray-50 transition max-sm:h-11 max-sm:flex-1">
                        Annuler
                    </button>
                    <button onClick={handleConfirm} disabled={loading} className="px-5 h-9 bg-[#d61353] hover:bg-[#b01044] disabled:opacity-50 text-white text-sm font-semibold rounded-lg shadow-sm transition flex items-center gap-2 max-sm:h-11 max-sm:flex-1">
                        {loading ? <span className="w-4 h-4 border-2 border-white/40 border-t-white rounded-full animate-spin" /> : <CheckCircle className="w-4 h-4" />}
                        {loading ? "Enregistrement..." : `Valider (${campagnes.length} campagnes)`}
                    </button>
                </div>
            </div>
        </div>
    );
}
