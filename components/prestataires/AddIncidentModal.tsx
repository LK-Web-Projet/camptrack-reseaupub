"use client";

import { useState, useEffect, useCallback } from "react";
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
import PhotoZone from "@/components/shared/PhotoZone";
import { usePhotosFormulaire } from "@/hooks/usePhotosFormulaire";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue
} from "@/components/ui/select";
import { AlertTriangle, PlusCircle, Calendar as CalendarIcon } from "lucide-react";
import { Calendar } from "@/components/ui/calendar";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { format } from "date-fns";
// import { CalendarIcon } from "@radix-ui/react-icons";
import { cn } from "@/lib/utils";
import { Separator } from "@/components/ui/separator";
import AddTypeIncidentDialog from "@/components/types-incident/AddTypeIncidentDialog"; // Import the dialog
import { SearchableSelect } from "@/components/ui/searchable-select";

interface TypeIncident {
    id_type_incident: string;
    nom: string;
    description: string | null; // Keep it nullable to match dialog
}

type GraviteIncident = "BAS" | "MOYEN" | "GRAVE";

const GRAVITE_OPTIONS: Array<{ value: GraviteIncident; label: string; className: string }> = [
    { value: "BAS", label: "Bas", className: "bg-gray-100 text-gray-600 border-gray-300 data-[selected=true]:bg-gray-600 data-[selected=true]:text-white data-[selected=true]:border-gray-600" },
    { value: "MOYEN", label: "Moyen", className: "bg-amber-50 text-amber-700 border-amber-300 data-[selected=true]:bg-amber-500 data-[selected=true]:text-white data-[selected=true]:border-amber-500" },
    { value: "GRAVE", label: "Grave", className: "bg-red-50 text-red-700 border-red-300 data-[selected=true]:bg-red-600 data-[selected=true]:text-white data-[selected=true]:border-red-600" },
];

interface AddIncidentModalProps {
    isOpen: boolean;
    onClose: () => void;
    /** Fixé quand la modale est ouverte depuis la fiche d'un prestataire ; sinon un sélecteur est affiché. */
    prestataireId?: string;
    onIncidentAdded: () => void;
}

export default function AddIncidentModal({
    isOpen,
    onClose,
    prestataireId,
    onIncidentAdded
}: AddIncidentModalProps) {
    const { apiClient } = useAuth();
    const [loading, setLoading] = useState(false);
    const [typesIncident, setTypesIncident] = useState<TypeIncident[]>([]);
    const [prestataires, setPrestataires] = useState<{ id_prestataire: string; nom: string; prenom: string }[]>([]);
    const [loadingPrestataires, setLoadingPrestataires] = useState(false);

    // Form states
    const [selectedPrestataire, setSelectedPrestataire] = useState<string>(prestataireId ?? "");
    const [selectedTypeIncident, setSelectedTypeIncident] = useState<string>("");
    const [gravite, setGravite] = useState<GraviteIncident>("MOYEN");
    const [dateIncident, setDateIncident] = useState<Date | undefined>(new Date());
    const [commentaire, setCommentaire] = useState("");
    const {
        previews,
        ajouter: ajouterPhotos,
        retirer: retirerPhoto,
        vider: viderPhotos,
        enCompression,
    } = usePhotosFormulaire();
    const photos = previews.map(p => p.file);

    // State for the "Add New Type" dialog
    const [isAddTypeDialogOpen, setIsAddTypeDialogOpen] = useState(false);

    const fetchTypesIncident = useCallback(async () => {
        try {
            const res = await apiClient("/api/types-incidents");
            if (res.ok) {
                const data = await res.json();
                setTypesIncident(data);
            } else {
                toast.error("Échec du chargement des types d'incident.");
            }
        } catch (error) {
            console.error("Error fetching incident types:", error);
            toast.error("Erreur lors du chargement des types d'incident.");
        }
    }, [apiClient]);

    const fetchPrestataires = useCallback(async () => {
        setLoadingPrestataires(true);
        try {
            const res = await apiClient("/api/prestataires?limit=-1");
            if (res.ok) {
                const data = await res.json();
                setPrestataires(data.prestataires ?? []);
            } else {
                toast.error("Échec du chargement des prestataires.");
            }
        } catch (error) {
            console.error("Error fetching prestataires:", error);
            toast.error("Erreur lors du chargement des prestataires.");
        } finally {
            setLoadingPrestataires(false);
        }
    }, [apiClient]);

    useEffect(() => {
        if (isOpen) {
            fetchTypesIncident();
            if (!prestataireId) fetchPrestataires();

            // Reset form
            setSelectedPrestataire(prestataireId ?? "");
            setSelectedTypeIncident("");
            setGravite("MOYEN");
            setDateIncident(new Date());
            setCommentaire("");
            viderPhotos();
        }
    }, [isOpen, prestataireId, fetchTypesIncident, fetchPrestataires, viderPhotos]);

    // Callback for when a new type is successfully added
    const handleTypeAdded = (newType: TypeIncident) => {
        // 1. Add the new type to the existing list
        setTypesIncident(prev => [...prev, newType]);
        // 2. Automatically select the new type
        setSelectedTypeIncident(newType.id_type_incident);
        // 3. Close the dialog
        setIsAddTypeDialogOpen(false);
    };


    // Simplified handleSubmit
    const handleSubmit = async () => {
        if (!selectedPrestataire) {
            toast.error("Veuillez sélectionner un prestataire.");
            return;
        }
        if (!selectedTypeIncident) {
            toast.error("Veuillez sélectionner ou créer un type d'incident.");
            return;
        }
        if (!dateIncident) {
            toast.error("Veuillez spécifier la date de l'incident.");
            return;
        }

        setLoading(true);
        try {
            const uploadedPhotoUrls: string[] = [];

            // Upload each photo individually
            for (const photoFile of photos) {
                const formData = new FormData();
                formData.append("file", photoFile);

                const uploadRes = await apiClient("/api/incidents/upload", {
                    method: "POST",
                    body: formData,
                });

                if (!uploadRes.ok) {
                    throw new Error(`Erreur lors de l'upload de l'image ${photoFile.name}`);
                }

                const uploadJson = await uploadRes.json();
                uploadedPhotoUrls.push(uploadJson.url);
            }

            // Payload for incident creation
            const payload = {
                id_prestataire: selectedPrestataire,
                id_type_incident: selectedTypeIncident,
                date_incident: dateIncident.toISOString(), // ISO string for backend
                commentaire,
                gravite,
                photos: uploadedPhotoUrls,
            };

            const res = await apiClient("/api/incidents", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify(payload),
            });

            if (!res.ok) {
                const body = await res.json().catch(() => ({}));
                throw new Error(body.message || "Erreur lors de la déclaration de l'incident");
            }

            toast.success("Incident déclaré avec succès.");
            onIncidentAdded();
            onClose();
        } catch (err) {
            console.error("Erreur incident:", err);
            toast.error(err instanceof Error ? err.message : "Erreur inconnue lors de la déclaration de l'incident.");
        } finally {
            setLoading(false);
        }
    };

    return (
        <>
            <Dialog open={isOpen} onOpenChange={(open) => !open && onClose()}>
                <DialogContent className="sm:max-w-4xl bg-white p-0 overflow-hidden">
                    <DialogHeader className="p-4 border-b bg-gray-50 flex flex-row items-center justify-between space-y-0">
                        <DialogTitle className="flex items-center gap-2 text-xl font-bold text-gray-800">
                            <AlertTriangle className="w-5 h-5 text-[#d61353]" />
                            Déclarer un Nouvel Incident
                        </DialogTitle>
                    </DialogHeader>

                    <div className="p-6 overflow-y-auto max-h-[80vh]">
                        <div className="grid md:grid-cols-2 gap-6">
                            {/* Left Column: Form Details */}
                            <div className="space-y-4">
                                {/* Prestataire concerné (uniquement si non fixé par la fiche d'origine) */}
                                {!prestataireId && (
                                    <div className="space-y-1">
                                        <Label className="block text-sm font-medium text-gray-700">Prestataire concerné</Label>
                                        <SearchableSelect
                                            options={prestataires.map((p) => ({ value: p.id_prestataire, label: `${p.prenom} ${p.nom}` }))}
                                            value={selectedPrestataire}
                                            onChange={setSelectedPrestataire}
                                            placeholder="Sélectionner un prestataire"
                                            searchPlaceholder="Rechercher un prestataire..."
                                            loading={loadingPrestataires}
                                        />
                                    </div>
                                )}

                                {/* Gravité */}
                                <div className="space-y-1">
                                    <Label className="block text-sm font-medium text-gray-700">Gravité</Label>
                                    <div className="flex gap-2">
                                        {GRAVITE_OPTIONS.map((opt) => (
                                            <button
                                                key={opt.value}
                                                type="button"
                                                data-selected={gravite === opt.value}
                                                onClick={() => setGravite(opt.value)}
                                                className={cn("flex-1 px-3 py-2 rounded-lg border text-sm font-medium transition", opt.className)}
                                            >
                                                {opt.label}
                                            </button>
                                        ))}
                                    </div>
                                    {gravite === "GRAVE" && (
                                        <p className="text-xs text-red-600 mt-1">
                                            Un incident grave fait immédiatement passer le score du prestataire à 2 et déclenche un avertissement lors de sa prochaine affectation à une campagne.
                                        </p>
                                    )}
                                </div>

                                {/* Type Incident */}
                                <div className="space-y-1">
                                    <Label className="block text-sm font-medium text-gray-700">Type d&apos;Incident</Label>
                                    <Select
                                        value={selectedTypeIncident}
                                        onValueChange={(value) => {
                                            if (value === "__NEW__") {
                                                setIsAddTypeDialogOpen(true);
                                            } else {
                                                setSelectedTypeIncident(value);
                                            }
                                        }}
                                    >
                                        <SelectTrigger className="w-full border rounded-lg p-2.5 bg-white">
                                            <SelectValue placeholder="Sélectionner un type d'incident" />
                                        </SelectTrigger>
                                        <SelectContent>
                                            <SelectItem value="__NEW__" className="font-bold text-blue-600">
                                                <PlusCircle className="mr-2 h-4 w-4 inline" /> Nouveau type d&apos;incident
                                            </SelectItem>
                                            {typesIncident.length > 0 && (
                                                <>
                                                    <Separator />
                                                    {typesIncident.map((type) => (
                                                        <SelectItem key={type.id_type_incident} value={type.id_type_incident}>
                                                            {type.nom}
                                                        </SelectItem>
                                                    ))}
                                                </>
                                            )}
                                            {typesIncident.length === 0 && (
                                                <SelectItem value="none" disabled>Aucun type existant</SelectItem>
                                            )}
                                        </SelectContent>
                                    </Select>
                                </div>

                                {/* Date Incident */}
                                <div className="space-y-1">
                                    <Label className="block text-sm font-medium text-gray-700">Date de l&apos;Incident</Label>
                                    <Popover>
                                        <PopoverTrigger asChild>
                                            <Button
                                                variant={"outline"}
                                                className={cn(
                                                    "w-full justify-start text-left font-normal",
                                                    !dateIncident && "text-muted-foreground"
                                                )}
                                            >
                                                <CalendarIcon className="mr-2 h-4 w-4" />
                                                {dateIncident ? format(dateIncident, "PPP") : <span>Choisir une date</span>}
                                            </Button>
                                        </PopoverTrigger>
                                        <PopoverContent className="w-auto p-0" align="start">
                                            <Calendar
                                                mode="single"
                                                selected={dateIncident}
                                                onSelect={setDateIncident}
                                                initialFocus
                                            />
                                        </PopoverContent>
                                    </Popover>
                                </div>

                                {/* Commentaire */}
                                <div className="space-y-1">
                                    <Label className="block text-sm font-medium text-gray-700">Commentaire</Label>
                                    <Textarea
                                        rows={4}
                                        placeholder="Détails supplémentaires sur l'incident..."
                                        value={commentaire}
                                        onChange={(e) => setCommentaire(e.target.value)}
                                        className="w-full border rounded-lg p-2.5 resize-none focus:ring-2 focus:ring-black focus:border-black outline-none"
                                    />
                                </div>
                            </div>

                            {/* Right Column: Photo Evidence */}
                            <PhotoZone
                                label="Preuves photos (optionnel)"
                                previews={previews}
                                onAdd={ajouterPhotos}
                                onRemove={retirerPhoto}
                                onClear={viderPhotos}
                            />
                        </div>
                    </div>

                    <DialogFooter className="p-4 border-t bg-gray-50 flex justify-end gap-3 sm:justify-end">
                        <Button variant="outline" onClick={onClose} disabled={loading} className="px-5 py-2.5 h-auto font-medium">
                            Annuler
                        </Button>
                        <Button
                            className="bg-[#d61353] hover:bg-[#b01044] px-5 py-2.5 h-auto font-medium shadow-sm"
                            onClick={handleSubmit}
                            disabled={loading || enCompression}
                        >
                            {loading ? "Déclaration en cours..." : "Déclarer l'Incident"}
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
            {/* The dialog for adding a new type */}
            <AddTypeIncidentDialog
                isOpen={isAddTypeDialogOpen}
                onClose={() => setIsAddTypeDialogOpen(false)}
                onTypeAdded={handleTypeAdded}
            />
        </>
    );
}