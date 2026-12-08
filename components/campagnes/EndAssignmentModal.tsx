"use client";

import { useState, useEffect } from "react";
import { X, CheckCircle, AlertCircle } from "lucide-react";
import { useAuth } from "@/app/context/AuthContext";
import { toast } from "react-toastify";

interface EndAssignmentModalProps {
    isOpen: boolean;
    onClose: () => void;
    onSuccess: () => void;
    campagneId: string;
    prestataireId: string;
    prestataireName: string;
}

export default function EndAssignmentModal({
    isOpen,
    onClose,
    onSuccess,
    campagneId,
    prestataireId,
    prestataireName,
}: EndAssignmentModalProps) {
    const { apiClient } = useAuth();
    const [loading, setLoading] = useState(false);
    const [isReassignment, setIsReassignment] = useState(false);
    const [montantDesinstallation, setMontantDesinstallation] = useState<number | null>(null);

    useEffect(() => {
        if (!isOpen) return;
        setIsReassignment(false);
        setMontantDesinstallation(null);

        const fetchMontant = async () => {
            try {
                const res = await apiClient(`/api/paiements/calculer/${campagneId}/${prestataireId}`);
                if (!res.ok) return;
                const data = await res.json();
                setMontantDesinstallation(data.calcul?.montant_desinstallation ?? null);
            } catch {
                // Pas bloquant : le texte affichera un message générique si le montant est inconnu
            }
        };

        fetchMontant();
    }, [isOpen, campagneId, prestataireId, apiClient]);

    const montantLabel = montantDesinstallation !== null
        ? `${montantDesinstallation.toLocaleString("fr-FR")} FCFA`
        : null;

    const handleConfirm = async () => {
        setLoading(true);
        try {
            const res = await apiClient(
                `/api/campagnes/desinstallation`,
                {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({ 
                        id_campagne: campagneId,
                        id_prestataire: prestataireId,
                        mode: isReassignment ? "REASSIGNATION" : "STANDARD"
                    }),
                }
            );

            const data = await res.json().catch(() => ({}));

            if (!res.ok) {
                throw new Error(data.error || "Erreur lors de la fin de mission");
            }

            toast.success(`Fin de mission enregistrée pour ${prestataireName}`);
            // Un seul paiement de désinstallation par prestataire et par série (mère + renouvellements)
            if (data.data?.paiementDejaFaitSurLaSerie) {
                toast.info("Aucun nouveau paiement de désinstallation : il a déjà été créé pour ce prestataire sur une autre campagne de la même série.");
            }
            onSuccess();
            onClose();
        } catch (err) {
            toast.error(err instanceof Error ? err.message : "Erreur inconnue");
        } finally {
            setLoading(false);
        }
    };

    if (!isOpen) return null;

    return (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 max-sm:items-end max-sm:p-0">
            {/* Overlay */}
            <div
                className="fixed inset-0 bg-black/50 backdrop-blur-sm"
                onClick={onClose}
            />

            {/* Modal */}
            <div className="relative z-10 bg-white dark:bg-gray-800 rounded-2xl shadow-2xl w-full max-w-md overflow-hidden max-sm:w-full max-sm:mx-0 max-sm:rounded-b-none max-sm:max-h-[92dvh] max-sm:border-b-[length:env(safe-area-inset-bottom)] max-sm:border-b-transparent max-sm:animate-in max-sm:slide-in-from-bottom max-sm:duration-200 max-sm:overflow-y-auto">
                {/* Header */}
                <div className="flex items-center justify-between px-5 py-4 border-b border-gray-100 dark:border-gray-700">
                    <div className="flex items-center gap-3">
                        <div className="w-8 h-8 rounded-xl bg-[#d61353]/10 flex items-center justify-center">
                            <CheckCircle className="w-4 h-4 text-[#d61353]" />
                        </div>
                        <h3 className="text-base font-bold text-gray-900 dark:text-white">Fin de mission</h3>
                    </div>
                    <button onClick={onClose} disabled={loading} className="w-8 h-8 flex items-center justify-center rounded-lg text-gray-400 hover:bg-gray-100 dark:hover:bg-gray-700 transition max-sm:min-w-11 max-sm:min-h-11 max-sm:inline-flex max-sm:items-center max-sm:justify-center">
                        <X className="w-4 h-4" />
                    </button>
                </div>

                {/* Body */}
                <div className="px-5 py-5 flex flex-col gap-4">
                    <div className="flex items-start gap-3 bg-amber-50 dark:bg-amber-900/20 border border-amber-200 dark:border-amber-800 rounded-xl p-4">
                        <AlertCircle className="w-5 h-5 text-amber-500 shrink-0 mt-0.5" />
                        <p className="text-sm text-amber-800 dark:text-amber-300 leading-relaxed">
                            Vous êtes sur le point de mettre fin à la mission de <strong>{prestataireName}</strong>. Ne cochez l&apos;option ci-dessous que si le prestataire reprend immédiatement un nouveau panneau : dans ce cas, aucun paiement de désinstallation ne sera généré.
                        </p>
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
                                    : montantLabel
                                        ? `Un paiement de désinstallation de ${montantLabel} sera généré.`
                                        : "Un paiement de désinstallation sera généré selon la configuration du service."}
                            </span>
                        </div>
                    </label>
                </div>

                {/* Footer */}
                <div className="flex items-center justify-end gap-3 px-5 py-4 border-t border-gray-100 dark:border-gray-700 bg-gray-50/50 dark:bg-gray-800/50">
                    <button onClick={onClose} disabled={loading} className="px-4 h-9 rounded-lg text-sm font-medium text-gray-600 dark:text-gray-300 bg-white dark:bg-gray-700 border border-gray-200 dark:border-gray-600 hover:bg-gray-50 transition max-sm:h-11 max-sm:flex-1">
                        Annuler
                    </button>
                    <button onClick={handleConfirm} disabled={loading} className="px-5 h-9 bg-[#d61353] hover:bg-[#b01044] disabled:opacity-50 text-white text-sm font-semibold rounded-lg shadow-sm transition flex items-center gap-2 max-sm:h-11 max-sm:flex-1">
                        {loading && <span className="w-4 h-4 border-2 border-white/40 border-t-white rounded-full animate-spin" />}
                        {loading
                            ? "Enregistrement..."
                            : isReassignment
                                ? "Valider sans paiement"
                                : montantLabel
                                    ? `Valider avec paiement de ${montantLabel}`
                                    : "Valider avec paiement"}
                    </button>
                </div>
            </div>
        </div>
    );
}
