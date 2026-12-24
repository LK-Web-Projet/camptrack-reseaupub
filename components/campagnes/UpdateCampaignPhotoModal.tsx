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
import PhotoZone from "@/components/shared/PhotoZone";
import { usePhotosFormulaire } from "@/hooks/usePhotosFormulaire";
import { Camera, RotateCcw, Save } from "lucide-react";

interface Props {
    isOpen: boolean;
    onClose: () => void;
    campagneId: string;
    prestataireId: string;
    initialPhotoUrl?: string | null;
    onPhotoUpdated: () => void;
}

export default function UpdateCampaignPhotoModal({
    isOpen,
    onClose,
    campagneId,
    prestataireId,
    initialPhotoUrl,
    onPhotoUpdated
}: Props) {
    const { apiClient } = useAuth();
    const [loading, setLoading] = useState(false);

    // Photo déjà enregistrée, affichée tant que la personne ne demande pas à la remplacer
    const [photoActuelle, setPhotoActuelle] = useState<string | null>(initialPhotoUrl || null);
    const { previews, ajouter, retirer, vider, enCompression } = usePhotosFormulaire();
    const nouvellePhoto = previews[0]?.file ?? null;

    useEffect(() => {
        if (!isOpen) return;
        setPhotoActuelle(initialPhotoUrl || null);
        vider();
    }, [isOpen, initialPhotoUrl, vider]);

    // --- Submit ---
    const handleSubmit = async () => {
        if (!nouvellePhoto && !photoActuelle) {
            toast.warning("Aucune photo sélectionnée.");
            return;
        }

        setLoading(true);
        try {
            let finalPhotoUrl = photoActuelle;

            // 1. Upload if new file
            if (nouvellePhoto) {
                const formData = new FormData();
                formData.append("file", nouvellePhoto);

                const uploadRes = await apiClient("/api/campagnes/upload", {
                    method: "POST",
                    body: formData,
                });

                if (!uploadRes.ok) throw new Error("Erreur upload photo");
                const uploadJson = await uploadRes.json();
                finalPhotoUrl = uploadJson.url;
            }

            // 2. Update Assignment
            const res = await apiClient(`/api/campagnes/${campagneId}/prestataires/${prestataireId}`, {
                method: "PUT",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    image_affiche: finalPhotoUrl
                })
            });

            if (!res.ok) throw new Error("Erreur mise à jour campagne");

            toast.success("Photo enregistrée avec succès !");
            onPhotoUpdated();
            onClose();

        } catch (err) {
            console.error(err);
            toast.error(err instanceof Error ? err.message : "Une erreur est survenue");
        } finally {
            setLoading(false);
        }
    };

    return (
        <Dialog open={isOpen} onOpenChange={(open) => !open && onClose()}>
            <DialogContent className="sm:max-w-md max-h-[92dvh] overflow-y-auto">
                <DialogHeader>
                    <DialogTitle className="flex items-center gap-2">
                        <Camera className="w-5 h-5" />
                        Photo de campagne
                    </DialogTitle>
                </DialogHeader>

                <div className="py-4">
                    {photoActuelle && !nouvellePhoto ? (
                        <div className="relative rounded-xl overflow-hidden bg-black">
                            {/* eslint-disable-next-line @next/next/no-img-element -- photo Cloudinary, taille variable */}
                            <img src={photoActuelle} alt="Photo du panneau installé" className="w-full max-h-[50dvh] object-contain" />
                            <button
                                type="button"
                                onClick={() => setPhotoActuelle(null)}
                                className="absolute top-2 right-2 min-h-11 px-3 flex items-center gap-2 bg-black/60 text-white text-sm rounded-full hover:bg-black/70 backdrop-blur-sm"
                            >
                                <RotateCcw size={18} /> Remplacer
                            </button>
                        </div>
                    ) : (
                        <PhotoZone
                            label="Photo du panneau installé"
                            multiple={false}
                            previews={previews}
                            onAdd={ajouter}
                            onRemove={retirer}
                            onClear={vider}
                        />
                    )}
                </div>

                <DialogFooter>
                    <Button variant="outline" onClick={onClose} disabled={loading}>
                        Annuler
                    </Button>
                    <Button onClick={handleSubmit} disabled={loading || enCompression} className="bg-blue-600 hover:bg-blue-700 text-white">
                        {loading ? "Enregistrement..." : (
                            <>
                                <Save className="w-4 h-4 mr-2" />
                                Enregistrer
                            </>
                        )}
                    </Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
}
