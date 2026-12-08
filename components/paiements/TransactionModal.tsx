"use client";

import { useEffect, useRef, useState } from "react";
import { useAuth } from "@/app/context/AuthContext";
import { toast } from "react-toastify";
import { X, Save, DollarSign } from "lucide-react";
import { Input } from "@/components/ui/input";
import { useConfirm } from "@/components/providers/ConfirmProvider";
import { formatMoney } from "./lots/outils";
import { etatLigneBudget, type InfosBudget } from "@/lib/business/budgetPaiement";

const LIBELLES_MOYENS: Record<string, string> = {
    ESPECE: "Espèces",
    MOBILE_MONEY: "Mobile Money",
    VIREMENT: "Virement",
    CHEQUE: "Chèque",
    AUTRE: "Autre",
};

interface TransactionModalProps {
    isOpen: boolean;
    onClose: () => void;
    paiementId: string;
    onSuccess: () => void;
    resteAPayer: number;
    /** Nom du prestataire payé, repris dans la confirmation */
    beneficiaire?: string;
}

interface CashRegister {
    id: number;
    name: string;
}

export default function TransactionModal({
    isOpen,
    onClose,
    paiementId,
    onSuccess,
    resteAPayer,
    beneficiaire,
}: TransactionModalProps) {
    const { apiClient } = useAuth();
    const confirmer = useConfirm();
    const [montant, setMontant] = useState("");
    const [moyenPaiement, setMoyenPaiement] = useState("");
    const [reference, setReference] = useState("");
    const [note, setNote] = useState("");
    const [cashRegisterId, setCashRegisterId] = useState("");
    const [cashRegisters, setCashRegisters] = useState<CashRegister[]>([]);
    const [loadingCashRegisters, setLoadingCashRegisters] = useState(false);
    const [budget, setBudget] = useState<InfosBudget | null>(null);
    const [ligneBudgetId, setLigneBudgetId] = useState("");
    const [loading, setLoading] = useState(false);
    // Identifie cette tentative de paiement pour Proforma : gardée pour tous les essais (y compris une
    // reprise), changée seulement après un succès, un refus, une annulation, ou à la réouverture.
    const [cleFormulaire, setCleFormulaire] = useState("");
    // true après une réponse non sûre (coupure, délai, etc.) : champs verrouillés, "Reprendre ce
    // paiement" renvoie exactement la même demande (même cleFormulaire, mêmes valeurs).
    const [bloque, setBloque] = useState(false);
    // Garde synchrone contre le double-clic : `loading` n'est pris en compte qu'au rendu suivant, et
    // chaque envoi crée une dépense non annulable dans la caisse de l'app Finance.
    const envoiEnCours = useRef(false);

    useEffect(() => {
        if (!isOpen) return;
        (async () => {
            setCleFormulaire(crypto.randomUUID());
            setBloque(false);
            try {
                setLoadingCashRegisters(true);
                const res = await apiClient("/api/paiements/cash-registers");
                const data = await res.json();
                setCashRegisters(data.cashRegisters || []);
            } catch {
                toast.error("Impossible de charger la liste des caisses");
            } finally {
                setLoadingCashRegisters(false);
            }
        })();
    }, [isOpen, apiClient]);

    useEffect(() => {
        if (!isOpen) return;
        (async () => {
            setBudget(null);
            setLigneBudgetId("");
            try {
                const res = await apiClient(`/api/paiements/detail/${paiementId}/budget`);
                const data = await res.json();
                if (!res.ok) throw new Error(data.error);
                setBudget(data);
            } catch {
                // Échec silencieux : on ne bloque pas le paiement pour une campagne dont le budget
                // n'a pas pu être vérifié (contrairement au paiement groupé, qui lui l'exige).
            }
        })();
    }, [isOpen, apiClient, paiementId]);

    if (!isOpen) return null;

    const { ligneObligatoire, blocage } = etatLigneBudget(budget);

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (envoiEnCours.current) return;

        // Chaque paiement crée une dépense non annulable dans la caisse de l'app Finance : confirmation
        const caisse = cashRegisters.find((c) => String(c.id) === cashRegisterId)?.name;
        const montantSaisi = parseFloat(montant) || 0;
        const ok = await confirmer(bloque ? {
            titre: "Reprendre ce paiement",
            message: [
                `Montant ${formatMoney(montantSaisi)}, caisse ${caisse ?? ""}.`,
                "S'il est déjà enregistré dans Proforma, il ne sera pas payé une deuxième fois. Sinon, il sera enregistré maintenant.",
            ].join("\n"),
            libelleConfirmer: "Reprendre ce paiement",
            libelleAnnuler: "Retour",
        } : {
            titre: "Confirmer le paiement",
            message: [
                beneficiaire ? `Bénéficiaire : ${beneficiaire}` : null,
                `Montant : ${formatMoney(montantSaisi)}`,
                `Moyen de paiement : ${LIBELLES_MOYENS[moyenPaiement] ?? moyenPaiement}`,
                caisse ? `Caisse : ${caisse}` : null,
                reference ? `Référence : ${reference}` : null,
                montantSaisi < resteAPayer ? `Paiement partiel : il restera ${formatMoney(resteAPayer - montantSaisi)} à payer.` : null,
                "",
                "La dépense sera enregistrée dans la caisse et ne pourra pas être annulée.",
            ].filter((l) => l !== null).join("\n"),
            libelleConfirmer: "Confirmer le paiement",
            libelleAnnuler: "Retour",
        });
        if (!ok) return;

        envoiEnCours.current = true;
        setLoading(true);

        try {
            const res = await apiClient(`/api/paiements/detail/${paiementId}/transactions`, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    montant: parseFloat(montant),
                    moyen_paiement: moyenPaiement,
                    reference,
                    note,
                    cashRegisterId: parseInt(cashRegisterId, 10),
                    ligneBudgetId: ligneObligatoire ? ligneBudgetId : undefined,
                    cleFormulaire,
                }),
            });
            const body = await res.json().catch(() => null);

            if (!res.ok) {
                if (body?.code === "PAIEMENT_A_VERIFIER") {
                    // Un AUTRE paiement de ce prestataire est déjà à vérifier : rien à reprendre ici,
                    // c'est cette autre tentative (visible sur la liste) qu'il faut d'abord résoudre.
                    toast.error(body.error || "Un autre paiement est à vérifier : résolvez-le d'abord.");
                    return;
                }
                // Réponse illisible (body === null) : résultat non sûr, même traitement qu'EN_ATTENTE.
                const etat = body?.etatTentative ?? (body === null ? "EN_ATTENTE" : null);
                if (etat === "EN_ATTENTE") {
                    setBloque(true);
                    toast.error(body?.error || "Pas de réponse sûre de Proforma. Ne refaites pas ce paiement : utilisez Reprendre ce paiement.");
                    return;
                }
                if (etat === "REFUSEE" || etat === "ANNULEE") {
                    setBloque(false);
                    setCleFormulaire(crypto.randomUUID());
                    toast.error(body?.error || "Paiement refusé ou annulé");
                    return;
                }
                throw new Error(body?.error || "Erreur lors de l'ajout de la transaction");
            }

            toast.success(body?.message || "Transaction ajoutée avec succès");
            onSuccess();
            onClose();
        } catch (err) {
            // fetch() a échoué (coupure réseau) : résultat non sûr, même traitement qu'une réponse EN_ATTENTE.
            console.error(err);
            setBloque(true);
            toast.error("Pas de réponse sûre de Proforma. Ne refaites pas ce paiement : utilisez Reprendre ce paiement.");
        } finally {
            envoiEnCours.current = false;
            setLoading(false);
        }
    };

    return (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-[60] p-4 max-sm:items-end max-sm:p-0">
            <div className="bg-white dark:bg-gray-900 rounded-2xl shadow-2xl max-w-md w-full max-sm:w-full max-sm:rounded-b-none max-sm:max-h-[92dvh] max-sm:overflow-y-auto max-sm:border-b-[length:env(safe-area-inset-bottom)] max-sm:border-b-transparent max-sm:animate-in max-sm:slide-in-from-bottom max-sm:duration-200">
                <div className="flex justify-between items-center p-6 border-b border-gray-100 dark:border-gray-800">
                    <h3 className="text-lg font-bold text-gray-900 dark:text-white flex items-center gap-2">
                        <DollarSign className="w-5 h-5 text-[#d61353]" />
                        Ajouter un paiement
                    </h3>
                    <button onClick={onClose} className="text-gray-500 hover:text-gray-700 dark:text-gray-400 dark:hover:text-gray-200 max-sm:min-w-11 max-sm:min-h-11 max-sm:inline-flex max-sm:items-center max-sm:justify-center">
                        <X className="w-5 h-5" />
                    </button>
                </div>

                <form onSubmit={handleSubmit} className="p-6 space-y-4">
                    <div>
                        <label className="block text-sm font-medium mb-1">Montant (FCFA)</label>
                        <Input
                            type="number" inputMode="numeric"
                            value={montant}
                            onChange={(e) => setMontant(e.target.value)}
                            placeholder={`Max: ${resteAPayer}`}
                            max={resteAPayer}
                            min={1}
                            required
                            disabled={bloque}
                            className="w-full"
                        />
                        <p className="text-xs text-gray-500 mt-1">Reste à payer : {resteAPayer} FCFA</p>
                    </div>

                    <div>
                        <label className="block text-sm font-medium mb-1">Caisse</label>
                        <select
                            value={cashRegisterId}
                            onChange={(e) => setCashRegisterId(e.target.value)}
                            required
                            disabled={loadingCashRegisters || bloque}
                            className="w-full px-3 py-2 border rounded-lg bg-white dark:bg-gray-800 border-gray-300 dark:border-gray-700 focus:ring-[#d61353]"
                        >
                            <option value="">{loadingCashRegisters ? "Chargement..." : "Sélectionner une caisse..."}</option>
                            {cashRegisters.map((cr) => (
                                <option key={cr.id} value={cr.id}>{cr.name}</option>
                            ))}
                        </select>
                        <p className="text-xs text-gray-500 mt-1">Cette transaction sera enregistrée comme dépense dans cette caisse.</p>
                    </div>

                    {blocage && (
                        <div className="rounded-xl border border-amber-200 bg-amber-50 dark:border-amber-900/50 dark:bg-amber-900/20 p-3 text-sm text-amber-800 dark:text-amber-300">
                            {blocage}
                        </div>
                    )}

                    {!blocage && ligneObligatoire && (
                        <div>
                            <label className="block text-sm font-medium mb-1">Ligne de budget</label>
                            <select
                                value={ligneBudgetId}
                                onChange={(e) => setLigneBudgetId(e.target.value)}
                                required
                                disabled={bloque}
                                className="w-full px-3 py-2 border rounded-lg bg-white dark:bg-gray-800 border-gray-300 dark:border-gray-700 focus:ring-[#d61353]"
                            >
                                <option value="">Sélectionner une ligne...</option>
                                {budget!.lignes.map((l) => (
                                    // Une ligne qui ne couvre pas le montant saisi serait refusée par Proforma (plafond atteint)
                                    <option key={l.id} value={l.id} disabled={l.reste < (parseFloat(montant) || 0)}>
                                        {l.designation} ({l.budgetNumero}) — reste {formatMoney(l.reste)}
                                    </option>
                                ))}
                            </select>
                        </div>
                    )}

                    <div>
                        <label className="block text-sm font-medium mb-1">Moyen de paiement</label>
                        <select
                            value={moyenPaiement}
                            onChange={(e) => setMoyenPaiement(e.target.value)}
                            disabled={bloque}
                            className="w-full px-3 py-2 border rounded-lg bg-white dark:bg-gray-800 border-gray-300 dark:border-gray-700 focus:ring-[#d61353]"
                        >
                            <option value="">Sélectionner...</option>
                            <option value="ESPECE">Espèces</option>
                            <option value="MOBILE_MONEY">Mobile Money</option>
                            <option value="VIREMENT">Virement</option>
                            <option value="CHEQUE">Chèque</option>
                            <option value="AUTRE">Autre</option>
                        </select>
                    </div>

                    <div>
                        <label className="block text-sm font-medium mb-1">Référence (Optionnel)</label>
                        <Input
                            value={reference}
                            onChange={(e) => setReference(e.target.value)}
                            placeholder="Ex: ID Transaction Mobile Money"
                            disabled={bloque}
                        />
                    </div>

                    <div>
                        <label className="block text-sm font-medium mb-1">Note (Optionnel)</label>
                        <textarea
                            value={note}
                            onChange={(e) => setNote(e.target.value)}
                            disabled={bloque}
                            className="w-full px-3 py-2 border rounded-lg bg-white dark:bg-gray-800 border-gray-300 dark:border-gray-700 focus:ring-[#d61353]"
                            rows={2}
                        />
                    </div>

                    {bloque && (
                        <div className="rounded-xl border border-amber-200 bg-amber-50 dark:border-amber-900/50 dark:bg-amber-900/20 p-3 text-sm text-amber-800 dark:text-amber-300">
                            Paiement à vérifier : la réponse de Proforma n&apos;est pas sûre. Ne refaites pas ce paiement ailleurs — utilisez le bouton « Reprendre ce paiement » ci-dessous.
                        </div>
                    )}

                    <div className="flex justify-end gap-3 pt-4">
                        <button
                            type="button"
                            onClick={onClose}
                            className="px-4 py-2 text-sm rounded-lg bg-gray-100 hover:bg-gray-200 dark:bg-gray-800 dark:hover:bg-gray-700 text-gray-700 dark:text-gray-300 transition"
                        >
                            Annuler
                        </button>
                        <button
                            type="submit"
                            disabled={loading || (!bloque && (!!blocage || (ligneObligatoire && !ligneBudgetId)))}
                            className="flex items-center gap-2 px-4 py-2 text-sm rounded-lg bg-[#d61353] hover:bg-[#b01044] text-white disabled:opacity-50 transition"
                        >
                            {loading ? "Enregistrement..." : bloque ? (
                                <>
                                    <Save className="w-4 h-4" /> Reprendre ce paiement
                                </>
                            ) : (
                                <>
                                    <Save className="w-4 h-4" /> Enregistrer
                                </>
                            )}
                        </button>
                    </div>
                </form>
            </div>
        </div>
    );
}
