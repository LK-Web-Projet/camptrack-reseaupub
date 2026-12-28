"use client";

import { chargerToutesLesPages } from "@/lib/utils/toutesLesPages";
import { useState, useEffect } from "react";
import { useAuth } from "@/app/context/AuthContext";
import { toast } from "react-toastify";
import { X, Save, PlusCircle } from "lucide-react";
import { Input } from "@/components/ui/input";
import { SearchableSelect } from "@/components/ui/searchable-select";
import { useConfirm } from "@/components/providers/ConfirmProvider";
import { formatMoney } from "./lots/outils";

interface AddPaiementTiersModalProps {
    isOpen: boolean;
    onClose: () => void;
    onSuccess: () => void;
}

interface Campagne {
    id_campagne: string;
    nom_campagne: string;
}

interface Prestataire {
    id_prestataire: string;
    nom: string;
    prenom: string;
}

interface Affectation {
    prestataire: Prestataire | null;
    paiement?: Array<{ type: string }> | null;
}

export default function AddPaiementTiersModal({
    isOpen,
    onClose,
    onSuccess,
}: AddPaiementTiersModalProps) {
    const { apiClient } = useAuth();
    const confirmer = useConfirm();
    const [campagnes, setCampagnes] = useState<Campagne[]>([]);
    const [selectedCampaignId, setSelectedCampaignId] = useState("");
    const [affectations, setAffectations] = useState<Affectation[]>([]);
    const [isRenouvellementCampagne, setIsRenouvellementCampagne] = useState(false);
    const [selectedPrestataireId, setSelectedPrestataireId] = useState("");
    const [type, setType] = useState("AUTRE");
    const [montantBase, setMontantBase] = useState("");
    const [description, setDescription] = useState("");
    const [loading, setLoading] = useState(false);
    const [loadingCampagnes, setLoadingCampagnes] = useState(false);
    const [loadingPrestataires, setLoadingPrestataires] = useState(false);

    useEffect(() => {
        if (!isOpen) return;

        const fetchCampagnes = async () => {
            setLoadingCampagnes(true);
            try {
                const toutes = await chargerToutesLesPages<any>(apiClient, "/api/campagnes", "campagnes");
                if (!toutes) throw new Error("Erreur de chargement des campagnes");
                setCampagnes(toutes);
            } catch (err) {
                console.error(err);
                toast.error("Erreur de chargement des campagnes");
            } finally {
                setLoadingCampagnes(false);
            }
        };

        fetchCampagnes();
        setSelectedCampaignId("");
        setAffectations([]);
        setIsRenouvellementCampagne(false);
        setSelectedPrestataireId("");
        setType("AUTRE");
        setMontantBase("");
        setDescription("");
    }, [isOpen, apiClient]);

    useEffect(() => {
        if (!selectedCampaignId) {
            setAffectations([]);
            setIsRenouvellementCampagne(false);
            setSelectedPrestataireId("");
            return;
        }

        const fetchPrestataires = async () => {
            setLoadingPrestataires(true);
            try {
                const res = await apiClient(`/api/campagnes/${selectedCampaignId}`);
                if (!res.ok) throw new Error("Erreur de chargement des prestataires de la campagne");
                const data = await res.json();
                const list: Affectation[] = (data.campagne?.affectations || [])
                    .filter((aff: Affectation) => aff.prestataire !== null && aff.prestataire !== undefined);
                setAffectations(list);
                setIsRenouvellementCampagne(!!data.campagne?.id_campagne_parent);
                setSelectedPrestataireId("");
            } catch (err) {
                console.error(err);
                toast.error("Erreur lors de la récupération des prestataires");
            } finally {
                setLoadingPrestataires(false);
            }
        };

        fetchPrestataires();
    }, [selectedCampaignId, apiClient]);

    const prestataires = affectations
        .map((aff) => aff.prestataire)
        .filter((p): p is Prestataire => p !== null && p !== undefined);

    // Principe : "Tiers" est toujours disponible (répétable à volonté). Les autres types ne
    // peuvent survenir qu'une seule fois par affectation, et selon des types de campagne différents :
    // - campagne sans parent (originale) : Installation (une fois) + Désinstallation (une fois)
    // - campagne avec parent (renouvellement) : Renouvellement (une fois) uniquement — pas
    //   d'installation ni de désinstallation possible sur une campagne de renouvellement.
    const selectedAffectation = affectations.find(
        (aff) => aff.prestataire?.id_prestataire === selectedPrestataireId
    );
    const hasInstallation = selectedAffectation?.paiement?.some((p) => p.type === "INSTALLATION");
    const hasDesinstallation = selectedAffectation?.paiement?.some((p) => p.type === "DESINSTALLATION");
    const hasRenouvellement = selectedAffectation?.paiement?.some((p) => p.type === "RENOUVELLEMENT");

    const typeOptions = [
        { value: "AUTRE", label: "Tiers" },
        ...(!isRenouvellementCampagne && !hasInstallation
            ? [{ value: "INSTALLATION", label: "Installation" }]
            : []),
        ...(!isRenouvellementCampagne && !hasDesinstallation
            ? [{ value: "DESINSTALLATION", label: "Désinstallation" }]
            : []),
        ...(isRenouvellementCampagne && !hasRenouvellement
            ? [{ value: "RENOUVELLEMENT", label: "Renouvellement" }]
            : []),
    ];

    useEffect(() => {
        if (!typeOptions.some((opt) => opt.value === type)) {
            setType("AUTRE");
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [isRenouvellementCampagne, hasInstallation, hasDesinstallation, hasRenouvellement]);

    if (!isOpen) return null;

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!selectedCampaignId || !selectedPrestataireId || !montantBase || !description) {
            toast.warning("Veuillez remplir tous les champs obligatoires");
            return;
        }

        const campagne = campagnes.find((c) => c.id_campagne === selectedCampaignId)?.nom_campagne;
        const presta = selectedAffectation?.prestataire;
        const ok = await confirmer({
            titre: "Confirmer le paiement",
            message: [
                presta ? `Bénéficiaire : ${presta.prenom} ${presta.nom}` : null,
                campagne ? `Campagne : ${campagne}` : null,
                `Type : ${typeOptions.find((o) => o.value === type)?.label ?? type}`,
                `Montant : ${formatMoney(parseFloat(montantBase) || 0)}`,
                `Motif : ${description}`,
            ].filter((l) => l !== null).join("\n"),
            libelleConfirmer: "Créer le paiement",
            libelleAnnuler: "Retour",
        });
        if (!ok) return;

        setLoading(true);
        try {
            const res = await apiClient("/api/paiements", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    id_campagne: selectedCampaignId,
                    id_prestataire: selectedPrestataireId,
                    paiement_base: parseFloat(montantBase),
                    type,
                    description: description,
                }),
            });

            if (!res.ok) {
                const err = await res.json();
                throw new Error(err.error || "Erreur lors de la création du paiement");
            }

            toast.success("Paiement tiers créé avec succès");
            onSuccess();
            onClose();
        } catch (err) {
            console.error(err);
            toast.error(err instanceof Error ? err.message : "Erreur inconnue");
        } finally {
            setLoading(false);
        }
    };

    return (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-[60] p-4 max-sm:items-end max-sm:p-0">
            <div className="bg-white dark:bg-gray-900 rounded-2xl shadow-2xl max-w-md w-full max-sm:w-full max-sm:rounded-b-none max-sm:max-h-[92dvh] max-sm:overflow-y-auto max-sm:border-b-[length:env(safe-area-inset-bottom)] max-sm:border-b-transparent max-sm:animate-in max-sm:slide-in-from-bottom max-sm:duration-200">
                <div className="flex justify-between items-center p-6 border-b border-gray-100 dark:border-gray-800">
                    <h3 className="text-lg font-bold text-gray-900 dark:text-white flex items-center gap-2">
                        <PlusCircle className="w-5 h-5 text-[#d61353]" />
                        Créer un paiement tiers
                    </h3>
                    <button onClick={onClose} className="text-gray-500 hover:text-gray-700 dark:text-gray-400 dark:hover:text-gray-200 max-sm:min-w-11 max-sm:min-h-11 max-sm:inline-flex max-sm:items-center max-sm:justify-center">
                        <X className="w-5 h-5" />
                    </button>
                </div>

                <form onSubmit={handleSubmit} className="p-6 space-y-4">
                    <div>
                        <label className="block text-sm font-medium mb-1 text-gray-700 dark:text-gray-300">Campagne</label>
                        <SearchableSelect
                            value={selectedCampaignId}
                            onChange={setSelectedCampaignId}
                            disabled={loadingCampagnes}
                            loading={loadingCampagnes}
                            placeholder="Sélectionner une campagne..."
                            searchPlaceholder="Rechercher une campagne..."
                            emptyMessage="Aucune campagne trouvée"
                            options={campagnes.map((c) => ({ value: c.id_campagne, label: c.nom_campagne }))}
                        />
                    </div>

                    <div>
                        <label className="block text-sm font-medium mb-1 text-gray-700 dark:text-gray-300">Prestataire</label>
                        <SearchableSelect
                            value={selectedPrestataireId}
                            onChange={setSelectedPrestataireId}
                            disabled={loadingPrestataires || !selectedCampaignId}
                            loading={loadingPrestataires}
                            placeholder={
                                !selectedCampaignId
                                    ? "Sélectionnez d'abord une campagne..."
                                    : "Sélectionner un prestataire..."
                            }
                            searchPlaceholder="Rechercher un prestataire..."
                            emptyMessage="Aucun prestataire affecté à cette campagne"
                            options={prestataires.map((p) => ({
                                value: p.id_prestataire,
                                label: `${p.nom} ${p.prenom}`,
                            }))}
                        />
                    </div>

                    <div>
                        <label className="block text-sm font-medium mb-1 text-gray-700 dark:text-gray-300">Type de paiement</label>
                        <select
                            value={type}
                            onChange={(e) => setType(e.target.value)}
                            required
                            className="w-full px-3 py-2 border rounded-lg bg-white dark:bg-gray-800 border-gray-300 dark:border-gray-700 text-sm focus:ring-[#d61353]"
                        >
                            {typeOptions.map((opt) => (
                                <option key={opt.value} value={opt.value}>{opt.label}</option>
                            ))}
                        </select>
                    </div>

                    <div>
                        <label className="block text-sm font-medium mb-1 text-gray-700 dark:text-gray-300">Montant de base (FCFA)</label>
                        <Input
                            type="number" inputMode="numeric"
                            value={montantBase}
                            onChange={(e) => setMontantBase(e.target.value)}
                            placeholder="Montant du paiement"
                            min={1}
                            required
                            className="w-full"
                        />
                    </div>

                    <div>
                        <label className="block text-sm font-medium mb-1 text-gray-700 dark:text-gray-300">Description / Motif</label>
                        <textarea
                            value={description}
                            onChange={(e) => setDescription(e.target.value)}
                            placeholder="Ex: Frais de déplacement, Frais de pose d'affiche supplémentaire, ..."
                            required
                            className="w-full px-3 py-2 border rounded-lg bg-white dark:bg-gray-800 border-gray-300 dark:border-gray-700 text-sm focus:ring-[#d61353]"
                            rows={3}
                        />
                    </div>

                    <div className="flex justify-end gap-3 pt-4 border-t border-gray-100 dark:border-gray-800">
                        <button
                            type="button"
                            onClick={onClose}
                            className="px-4 py-2 text-sm rounded-lg bg-gray-100 hover:bg-gray-200 dark:bg-gray-800 dark:hover:bg-gray-700 text-gray-700 dark:text-gray-300 transition font-medium max-sm:h-11 max-sm:flex-1"
                        >
                            Annuler
                        </button>
                        <button
                            type="submit"
                            disabled={loading || !selectedCampaignId || !selectedPrestataireId || !montantBase || !description}
                            className="flex items-center gap-2 px-4 py-2 text-sm rounded-lg bg-[#d61353] hover:bg-[#b01044] text-white disabled:opacity-50 transition font-medium max-sm:h-11 max-sm:flex-1"
                        >
                            {loading ? "Création..." : (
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
