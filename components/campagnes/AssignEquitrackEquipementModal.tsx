"use client";

import { useState, useEffect } from "react";
import { useAuth } from "@/app/context/AuthContext";
import { toast } from "react-toastify";
import {
    Dialog,
    DialogContent,
    DialogHeader,
    DialogTitle,
    DialogFooter
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { PackagePlus } from "lucide-react";

interface EquitrackEquipment {
    id: string;
    display_number?: string;
    serial_number?: string | null;
    description?: string | null;
    category?: { name: string; icon?: string } | null;
}

interface Props {
    isOpen: boolean;
    onClose: () => void;
    campagneId: string;
    prestataireId: string;
    prestataireNom?: string;
    onAssigned: () => void;
}

export default function AssignEquitrackEquipementModal({
    isOpen,
    onClose,
    campagneId,
    prestataireId,
    prestataireNom,
    onAssigned
}: Props) {
    const { apiClient } = useAuth();
    const [loading, setLoading] = useState(false);
    const [fetching, setFetching] = useState(false);
    const [equipements, setEquipements] = useState<EquitrackEquipment[]>([]);
    const [selected, setSelected] = useState<string[]>([]);

    useEffect(() => {
        if (!isOpen) return;
        (async () => {
            setSelected([]);
            setFetching(true);
            try {
                const res = await apiClient(`/api/campagnes/${campagneId}/equitrack-equipements`);
                const body = await res.json().catch(() => ({}));
                if (!res.ok) throw new Error(body.error || "Erreur lors du chargement des équipements EquiTrack");
                setEquipements(body.data ?? []);
            } catch (err) {
                toast.error(err instanceof Error ? err.message : "Erreur lors du chargement des équipements EquiTrack");
                setEquipements([]);
            } finally {
                setFetching(false);
            }
        })();
    }, [isOpen, campagneId, apiClient]);

    const handleSubmit = async () => {
        if (selected.length === 0) {
            toast.warning("Sélectionnez au moins un équipement.");
            return;
        }
        setLoading(true);
        try {
            const res = await apiClient(`/api/campagnes/${campagneId}/prestataires/${prestataireId}/equipements`, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ equipment_ids: selected }),
            });
            const body = await res.json().catch(() => ({}));
            if (!res.ok) throw new Error(body.error || "Erreur lors de l'attribution du matériel");
            onAssigned();
            onClose();
        } catch (err) {
            toast.error(err instanceof Error ? err.message : "Erreur lors de l'attribution du matériel");
        } finally {
            setLoading(false);
        }
    };

    return (
        <Dialog open={isOpen} onOpenChange={(open) => !open && onClose()}>
            <DialogContent className="sm:max-w-lg">
                <DialogHeader>
                    <DialogTitle className="flex items-center gap-2">
                        <PackagePlus className="w-5 h-5" />
                        Attribuer du matériel EquiTrack{prestataireNom ? ` — ${prestataireNom}` : ""}
                    </DialogTitle>
                </DialogHeader>

                <div className="py-2 max-h-[50vh] overflow-y-auto space-y-2">
                    {fetching ? (
                        <p className="text-sm text-gray-400 text-center py-6">Chargement...</p>
                    ) : equipements.length === 0 ? (
                        <p className="text-sm text-gray-400 text-center py-6">Aucun équipement disponible pour ce service.</p>
                    ) : (
                        equipements.map(eq => {
                            const isSelected = selected.includes(eq.id);
                            const label = eq.display_number || eq.serial_number || eq.description || eq.id;
                            return (
                                <div
                                    key={eq.id}
                                    onClick={() => setSelected(prev => isSelected ? prev.filter(x => x !== eq.id) : [...prev, eq.id])}
                                    className={`flex items-center gap-3 p-2.5 rounded-lg border cursor-pointer transition-all ${isSelected ? "border-[#d61353] bg-[#d61353]/5" : "border-gray-100 dark:border-gray-700 hover:border-[#d61353]/40 hover:bg-gray-50 dark:hover:bg-gray-700/30"}`}
                                >
                                    <div className={`w-5 h-5 rounded border-2 flex items-center justify-center shrink-0 transition-colors ${isSelected ? "border-[#d61353] bg-[#d61353]" : "border-gray-300 dark:border-gray-500"}`}>
                                        {isSelected && <svg className="w-3 h-3 text-white" fill="none" strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" viewBox="0 0 24 24" stroke="currentColor"><path d="M5 13l4 4L19 7" /></svg>}
                                    </div>
                                    <div className="min-w-0">
                                        <p className="text-sm font-medium text-gray-900 dark:text-white truncate">{eq.category?.icon ? `${eq.category.icon} ` : ""}{label}</p>
                                        {eq.category?.name && <p className="text-xs text-gray-400">{eq.category.name}</p>}
                                    </div>
                                </div>
                            );
                        })
                    )}
                </div>

                <DialogFooter>
                    <Button variant="outline" onClick={onClose} disabled={loading}>
                        Annuler
                    </Button>
                    <Button onClick={handleSubmit} disabled={loading || selected.length === 0} className="bg-[#d61353] hover:bg-[#b01044] text-white">
                        {loading ? "Attribution..." : `Attribuer${selected.length > 0 ? ` (${selected.length})` : ""}`}
                    </Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
}
