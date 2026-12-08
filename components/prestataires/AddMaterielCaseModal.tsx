"use client";

import { useState, useEffect, useRef } from "react";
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
import { compresserPhotos } from "@/components/shared/PhotoZone";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue
} from "@/components/ui/select";
import { AlertTriangle, Info, Camera, X, Image as ImageIcon, Upload, Check } from "lucide-react";

const INCIDENT_CASES = [
    { id: "tout_bon", label: "TOUT BON (État Bon)", baseEtat: "BON", color: "bg-green-100 text-green-800 border-green-300" },
    { id: "panneau_casse", label: "Panneau Cassé (État Mauvais)", baseEtat: "MAUVAIS", color: "bg-red-100 text-red-800 border-red-300" },
    { id: "cadran_casse", label: "Cadran Cassé (État Moyen)", baseEtat: "MOYEN", color: "bg-yellow-100 text-yellow-800 border-yellow-300" },
    { id: "affiche_dechiree", label: "Affiche Déchirée ou Manquante (État Moyen)", baseEtat: "MOYEN", color: "bg-yellow-100 text-yellow-800 border-yellow-300" },
    { id: "materiel_sale", label: "Matériel Sale / Poussiéreux (État Moyen)", baseEtat: "MOYEN", color: "bg-yellow-100 text-yellow-800 border-yellow-300" },
    { id: "fixation_defaillante", label: "Fixation Défaillante (État Moyen)", baseEtat: "MOYEN", color: "bg-yellow-100 text-yellow-800 border-yellow-300" },
] as const;

/**
 * Checklist par matériel configuré sur le service (Paramètres > Services > Matériels à vérifier).
 * false = toujours l'ancien formulaire (cas cochés + photos). Repasser à true pour la réactiver.
 */
const CHECKLIST_MATERIELS_ACTIVE = false;

interface Affectation {
    campagne: {
        id_campagne: string;
        nom_campagne: string;
    };
}

interface MaterielConfigure {
    id_materiel_service: string;
    nom_materiel: string;
    montant_penalite: number;
}

type EtatMateriel = "BON" | "MOYEN" | "MAUVAIS";

interface AddMaterielCaseModalProps {
    isOpen: boolean;
    onClose: () => void;
    prestataireId: string;
    /** Service du prestataire — pour charger la liste des matériels configurés (checklist) pour ce service. */
    idService?: string;
    affectations: Affectation[];
    onIncidentAdded: () => void;
}

const fmtXOF = (n: number) => new Intl.NumberFormat("fr-FR", { style: "currency", currency: "XOF", minimumFractionDigits: 0 }).format(n);

export default function AddMaterielCaseModal({
    isOpen,
    onClose,
    prestataireId,
    idService,
    affectations,
    onIncidentAdded
}: AddMaterielCaseModalProps) {
    const { apiClient } = useAuth();
    const [loading, setLoading] = useState(false);

    // Checklist de matériels configurés pour le service (si le service en a défini) — remplace le
    // constat générique unique quand elle n'est pas vide.
    const [materielsConfigures, setMaterielsConfigures] = useState<MaterielConfigure[]>([]);
    const [checklist, setChecklist] = useState<Record<string, EtatMateriel>>({});
    const modeChecklist = materielsConfigures.length > 0;

    // Photo par ligne de matériel (optionnelle, indépendante des autres — chaque ligne est
    // enregistrée comme sa propre vérification avec sa propre photo). Un seul input caché,
    // réutilisé pour toutes les lignes via `pendingPhotoTarget`.
    const [checklistPhotos, setChecklistPhotos] = useState<Record<string, { file: File; preview: string }>>({});
    const [pendingPhotoTarget, setPendingPhotoTarget] = useState<string | null>(null);
    const checklistFileInputRef = useRef<HTMLInputElement>(null);

    // Form states
    const [selectedCampagne, setSelectedCampagne] = useState<string>("");
    const [etat, setEtat] = useState<"BON" | "MOYEN" | "MAUVAIS">("BON");
    const [selectedCases, setSelectedCases] = useState<string[]>([]);
    const [description, setDescription] = useState("");

    // Calcul automatique de l'état selon les cas sélectionnés
    useEffect(() => {
        if (selectedCases.length === 0) return;

        let maxGravite = 1; // 1: BON, 2: MOYEN, 3: MAUVAIS

        selectedCases.forEach(caseId => {
            const cas = INCIDENT_CASES.find(c => c.id === caseId);
            if (cas) {
                if (cas.baseEtat === "MAUVAIS") maxGravite = Math.max(maxGravite, 3);
                if (cas.baseEtat === "MOYEN") maxGravite = Math.max(maxGravite, 2);
            }
        });

        if (maxGravite === 3) setEtat("MAUVAIS");
        else if (maxGravite === 2) setEtat("MOYEN");
        else setEtat("BON");
    }, [selectedCases]);

    // Photo state
    const [selectedFiles, setSelectedFiles] = useState<File[]>([]);
    const [previewUrls, setPreviewUrls] = useState<string[]>([]);
    const [isCameraActive, setIsCameraActive] = useState(false);

    // Refs
    const videoRef = useRef<HTMLVideoElement>(null);
    const canvasRef = useRef<HTMLCanvasElement>(null);
    const streamRef = useRef<MediaStream | null>(null);
    const fileInputRef = useRef<HTMLInputElement>(null);
    const fileInputMoreRef = useRef<HTMLInputElement>(null);
    const cameraFallbackRef = useRef<HTMLInputElement>(null);

    // Attacher le stream au video dès que la caméra devient active
    // (le <video> est toujours dans le DOM, donc videoRef est toujours disponible)
    useEffect(() => {
        if (isCameraActive && streamRef.current && videoRef.current) {
            videoRef.current.srcObject = streamRef.current;
            videoRef.current.play().catch(() => { });
        }
    }, [isCameraActive]);

    // Remise à zéro du formulaire UNIQUEMENT à l'ouverture (passage fermé → ouvert).
    // Avant, l'effet se relançait à chaque nouveau rendu du parent (la fiche campagne passe un
    // tableau `affectations` recréé à chaque rendu) : au retour de la galerie / de l'appareil photo,
    // le profil est rechargé, la fiche se re-rend et les photos choisies étaient effacées.
    const etaitOuvert = useRef(false);
    useEffect(() => {
        const vientDOuvrir = isOpen && !etaitOuvert.current;
        etaitOuvert.current = isOpen;
        if (!isOpen) { stopCamera(); return; }
        if (!vientDOuvrir) {
            // Déjà ouvert : seulement choisir une campagne si aucune valide n'est sélectionnée
            setSelectedCampagne(prev =>
                affectations.some(a => a.campagne.id_campagne === prev) ? prev : (affectations[0]?.campagne.id_campagne ?? prev)
            );
            return;
        }
        if (affectations.length > 0) {
            setSelectedCampagne(affectations[0].campagne.id_campagne);
        }
        setEtat("BON");
        setSelectedCases(["tout_bon"]); // Défaut
        setDescription("");
        clearPhotos();
        setChecklistPhotos(prev => {
            Object.values(prev).forEach(p => URL.revokeObjectURL(p.preview));
            return {};
        });
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [isOpen, affectations]);

    // Caméra coupée quand le formulaire est démonté (avant : coupée à chaque nouveau rendu du parent,
    // ce qui faisait « clignoter » la vue caméra).
    useEffect(() => () => {
        streamRef.current?.getTracks().forEach(track => track.stop());
        streamRef.current = null;
    }, []);

    function openPhotoPickerFor(idMaterielService: string) {
        setPendingPhotoTarget(idMaterielService);
        checklistFileInputRef.current?.click();
    }
    function openCameraFor(idMaterielService: string) {
        setPendingPhotoTarget(idMaterielService);
        startCamera();
    }
    // Photos (galerie ou caméra) compressées avant ajout : 3 à 6 Mo → quelques centaines de Ko, iPhone converti
    const [enCompression, setEnCompression] = useState(false);
    async function compresser(fichiers: File[]): Promise<File[]> {
        if (fichiers.length === 0) return [];
        setEnCompression(true);
        try {
            return await compresserPhotos(fichiers);
        } finally {
            setEnCompression(false);
        }
    }
    async function poserPhotoChecklist(cible: string, brute: File) {
        const [file] = await compresser([brute]);
        if (!file) return;
        setChecklistPhotos(prev => {
            const ancienne = prev[cible];
            if (ancienne) URL.revokeObjectURL(ancienne.preview);
            return { ...prev, [cible]: { file, preview: URL.createObjectURL(file) } };
        });
    }

    function handleChecklistFileChange(e: React.ChangeEvent<HTMLInputElement>) {
        const file = e.target.files?.[0];
        e.target.value = "";
        if (!file || !pendingPhotoTarget) return;
        void poserPhotoChecklist(pendingPhotoTarget, file);
        setPendingPhotoTarget(null);
    }
    function removeChecklistPhoto(idMaterielService: string) {
        setChecklistPhotos(prev => {
            const { [idMaterielService]: retiree, ...reste } = prev;
            if (retiree) URL.revokeObjectURL(retiree.preview);
            return reste;
        });
    }

    // Charge la checklist de matériels configurés pour le service, si fourni.
    // Désactivée (CHECKLIST_MATERIELS_ACTIVE = false) : à la demande de l'utilisateur, la vérification
    // utilise toujours l'ancien formulaire (cas cochés + photos), quel que soit le service.
    useEffect(() => {
        if (!CHECKLIST_MATERIELS_ACTIVE || !isOpen || !idService) { setMaterielsConfigures([]); return; }
        (async () => {
            try {
                const res = await apiClient(`/api/services/${idService}/materiels-service`);
                if (!res.ok) { setMaterielsConfigures([]); return; }
                const data = await res.json();
                const actifs: MaterielConfigure[] = (data.materiels ?? []).filter((m: { actif: boolean }) => m.actif);
                setMaterielsConfigures(actifs);
                setChecklist(Object.fromEntries(actifs.map((m) => [m.id_materiel_service, "BON" as EtatMateriel])));
            } catch {
                setMaterielsConfigures([]);
            }
        })();
    }, [isOpen, idService, apiClient]);

    const penaliteChecklistPrevue = materielsConfigures
        .filter((m) => checklist[m.id_materiel_service] === "MAUVAIS")
        .reduce((sum, m) => sum + m.montant_penalite, 0);

    // ─── Camera Logic ─────────────────────────────────────────────────────────

    const startCamera = async () => {
        if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
            cameraFallbackRef.current?.click();
            return;
        }
        try {
            const stream = await navigator.mediaDevices.getUserMedia({
                video: { facingMode: "environment" }
            });
            streamRef.current = stream;
            // On set isCameraActive → useEffect va attacher le stream au video
            setIsCameraActive(true);
        } catch (err) {
            console.error("Impossible d'accéder à la caméra", err);
            toast.info("Caméra non disponible, ouverture de l'appareil photo natif...");
            cameraFallbackRef.current?.click();
        }
    };

    const stopCamera = () => {
        if (streamRef.current) {
            streamRef.current.getTracks().forEach(track => track.stop());
            streamRef.current = null;
        }
        setIsCameraActive(false);
        setPendingPhotoTarget(null);
    };

    const capturePhoto = () => {
        if (videoRef.current && canvasRef.current) {
            const video = videoRef.current;
            const canvas = canvasRef.current;
            canvas.width = video.videoWidth;
            canvas.height = video.videoHeight;
            const ctx = canvas.getContext('2d');
            if (ctx) {
                ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
                canvas.toBlob((blob) => {
                    if (blob) {
                        const file = new File([blob], `capture-${Date.now()}.jpg`, { type: "image/jpeg" });
                        if (pendingPhotoTarget) {
                            // Capture ciblée sur une ligne de la checklist — une seule photo, la caméra se ferme.
                            void poserPhotoChecklist(pendingPhotoTarget, file);
                            stopCamera();
                        } else {
                            void addFile(file);
                            // La caméra reste ouverte pour capturer d'autres photos (flux générique)
                        }
                    }
                }, 'image/jpeg', 0.85);
            }
        }
    };

    // ─── File Handling ─────────────────────────────────────────────────────────

    const addFile = async (brute: File) => {
        for (const file of await compresser([brute])) {
            setSelectedFiles(prev => [...prev, file]);
            setPreviewUrls(prev => [...prev, URL.createObjectURL(file)]);
        }
    };

    const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
        const fichiers = Array.from(e.target.files ?? []);
        e.target.value = ""; // Reset pour permettre de re-sélectionner les mêmes fichiers
        for (const file of await compresser(fichiers)) {
            setSelectedFiles(prev => [...prev, file]);
            setPreviewUrls(prev => [...prev, URL.createObjectURL(file)]);
        }
    };

    const removePhoto = (index: number) => {
        URL.revokeObjectURL(previewUrls[index]);
        setSelectedFiles(prev => prev.filter((_, i) => i !== index));
        setPreviewUrls(prev => prev.filter((_, i) => i !== index));
    };

    const clearPhotos = () => {
        previewUrls.forEach(url => URL.revokeObjectURL(url));
        setSelectedFiles([]);
        setPreviewUrls([]);
        stopCamera();
    };

    // ─── Submit ────────────────────────────────────────────────────────────────

    const handleSubmit = async () => {
        if (!selectedCampagne) {
            toast.error("Veuillez sélectionner une campagne.");
            return;
        }

        setLoading(true);
        try {
            if (modeChecklist) {
                // 2. Une ligne par matériel configuré, chacune avec son propre état, sa propre photo
                // (optionnelle, uploadée individuellement) et sa propre pénalité (calculée côté serveur
                // à partir de materiels_service). Traitement séquentiel ; les erreurs individuelles
                // (ex: déjà vérifié, échec d'upload) sont signalées mais n'interrompent pas les autres.
                let nbErreurs = 0;
                for (const materiel of materielsConfigures) {
                    let photoUrl: string | null = null;
                    let preuveMedia: string | null = null;
                    const photo = checklistPhotos[materiel.id_materiel_service];
                    if (photo) {
                        const formData = new FormData();
                        formData.append("file", photo.file);
                        const uploadRes = await apiClient("/api/materiels-cases/upload", { method: "POST", body: formData });
                        if (uploadRes.ok) {
                            const uploadJson = await uploadRes.json();
                            photoUrl = uploadJson.url;
                            preuveMedia = JSON.stringify([uploadJson.url]);
                        } else {
                            toast.error(`${materiel.nom_materiel} : échec de l'upload de la photo, enregistré sans photo.`);
                        }
                    }

                    const res = await apiClient("/api/materiels-cases", {
                        method: "POST",
                        headers: { "Content-Type": "application/json" },
                        body: JSON.stringify({
                            id_prestataire: prestataireId,
                            id_campagne: selectedCampagne,
                            id_materiel_service: materiel.id_materiel_service,
                            nom_materiel: materiel.nom_materiel,
                            etat: checklist[materiel.id_materiel_service] ?? "BON",
                            description: description.trim() || null,
                            photo_url: photoUrl,
                            preuve_media: preuveMedia
                        }),
                    });
                    if (!res.ok) {
                        nbErreurs++;
                        const body = await res.json().catch(() => ({}));
                        toast.error(`${materiel.nom_materiel} : ${body.message || body.error || "erreur lors de l'enregistrement"}`);
                    }
                }
                if (nbErreurs === materielsConfigures.length) {
                    throw new Error("Aucun matériel n'a pu être enregistré.");
                }
                toast.success(nbErreurs > 0 ? "Vérification enregistrée (avec des erreurs partielles)." : "Vérification enregistrée avec succès.");
            } else {
                // 2bis. Flux générique (service sans matériels configurés) — comportement inchangé,
                // photos partagées uploadées globalement (un seul matériel, une seule vérification).
                const uploadedUrls: string[] = [];
                if (selectedFiles.length > 0) {
                    for (const file of selectedFiles) {
                        const formData = new FormData();
                        formData.append("file", file);
                        const uploadRes = await apiClient("/api/materiels-cases/upload", {
                            method: "POST",
                            body: formData,
                        });
                        if (!uploadRes.ok) {
                            throw new Error("Erreur lors de l'upload d'une ou plusieurs images");
                        }
                        const uploadJson = await uploadRes.json();
                        uploadedUrls.push(uploadJson.url);
                    }
                }
                const photoUrl = uploadedUrls[0] || null;
                const preuveMedia = uploadedUrls.length > 0 ? JSON.stringify(uploadedUrls) : null;

                const casesTextArray = selectedCases.map(id => INCIDENT_CASES.find(c => c.id === id)?.label.split(" (")[0]).filter(Boolean);
                const casesStr = casesTextArray.join(", ");
                const finalDescription = [casesStr, description.trim()].filter(Boolean).join(" - Observations: ");

                const res = await apiClient("/api/materiels-cases", {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({
                        id_prestataire: prestataireId,
                        id_campagne: selectedCampagne,
                        nom_materiel: "Matériel Publicitaire",
                        etat,
                        description: finalDescription || null,
                        photo_url: photoUrl,
                        preuve_media: preuveMedia
                    }),
                });

                if (!res.ok) {
                    const body = await res.json().catch(() => ({}));
                    throw new Error(body.message || body.error || "Erreur lors de l'enregistrement");
                }
                toast.success("Vérification enregistrée avec succès.");
            }

            onIncidentAdded();
            onClose();
        } catch (err) {
            console.error("Erreur:", err);
            toast.error(err instanceof Error ? err.message : "Erreur inconnue");
        } finally {
            setLoading(false);
        }
    };

    return (
        <Dialog open={isOpen} onOpenChange={(open) => !open && onClose()}>
            <DialogContent className="sm:max-w-4xl bg-white p-0 overflow-hidden">
                <DialogHeader className="p-4 border-b bg-gray-50 flex flex-row items-center justify-between space-y-0">
                    <DialogTitle className="flex items-center gap-2 text-xl font-bold text-gray-800">
                        <AlertTriangle className="w-5 h-5 text-[#d61353]" />
                        Déclaration Matériel Endommagé
                    </DialogTitle>
                </DialogHeader>

                <div className="p-6 overflow-y-auto max-h-[80vh] relative">
                    <div className={modeChecklist ? "grid grid-cols-1 gap-6" : "grid md:grid-cols-2 gap-6"}>

                        {/* ── Colonne gauche : Formulaire ── */}
                        <div className="space-y-4">
                            {/* Campagne */}
                            <div className="space-y-1">
                                <Label className="block text-sm font-medium text-gray-700">
                                    Campagne Concernée <span className="text-red-500">*</span>
                                </Label>
                                <Select value={selectedCampagne} onValueChange={setSelectedCampagne}>
                                    <SelectTrigger className="w-full border rounded-lg p-2.5 bg-white">
                                        <SelectValue placeholder="Sélectionner une campagne" />
                                    </SelectTrigger>
                                    <SelectContent>
                                        {affectations.length === 0 ? (
                                            <SelectItem value="none" disabled>Aucune campagne active</SelectItem>
                                        ) : (
                                            affectations.map((aff) => (
                                                <SelectItem key={aff.campagne.id_campagne} value={aff.campagne.id_campagne}>
                                                    {aff.campagne.nom_campagne}
                                                </SelectItem>
                                            ))
                                        )}
                                    </SelectContent>
                                </Select>
                            </div>

                            {modeChecklist ? (
                                /* Checklist des matériels configurés pour ce service */
                                <div className="space-y-2">
                                    <Label className="block text-sm font-medium text-gray-700">
                                        Matériels à vérifier <span className="text-red-500">*</span>
                                    </Label>
                                    <div className="space-y-2">
                                        {materielsConfigures.map((materiel) => {
                                            const etatMateriel = checklist[materiel.id_materiel_service] ?? "BON";
                                            const photo = checklistPhotos[materiel.id_materiel_service];
                                            return (
                                                <div key={materiel.id_materiel_service} className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5 sm:gap-3 border rounded-lg p-2.5 bg-white">
                                                    <div className="flex items-center gap-2 min-w-0">
                                                        {photo ? (
                                                            <div className="relative w-10 h-10 rounded-lg overflow-hidden border shrink-0 group">
                                                                <img src={photo.preview} alt="" className="w-full h-full object-cover" />
                                                                <button
                                                                    type="button"
                                                                    onClick={() => removeChecklistPhoto(materiel.id_materiel_service)}
                                                                    title="Retirer la photo"
                                                                    className="absolute inset-0 bg-black/50 text-white opacity-0 group-hover:opacity-100 flex items-center justify-center transition-opacity pointer-coarse:inset-auto pointer-coarse:top-0.5 pointer-coarse:right-0.5 pointer-coarse:w-5 pointer-coarse:h-5 pointer-coarse:rounded-full pointer-coarse:bg-red-500 pointer-coarse:opacity-100"
                                                                >
                                                                    <X size={14} />
                                                                </button>
                                                            </div>
                                                        ) : (
                                                            <div className="flex items-center gap-1 shrink-0">
                                                                <button
                                                                    type="button"
                                                                    onClick={() => openCameraFor(materiel.id_materiel_service)}
                                                                    title="Prendre une photo (optionnel)"
                                                                    className="w-10 h-10 rounded-lg border-2 border-dashed border-gray-300 text-gray-400 hover:text-gray-600 hover:border-gray-400 flex items-center justify-center transition"
                                                                >
                                                                    <Camera size={16} />
                                                                </button>
                                                                <button
                                                                    type="button"
                                                                    onClick={() => openPhotoPickerFor(materiel.id_materiel_service)}
                                                                    title="Importer une photo (optionnel)"
                                                                    className="w-10 h-10 rounded-lg border-2 border-dashed border-gray-300 text-gray-400 hover:text-gray-600 hover:border-gray-400 flex items-center justify-center transition"
                                                                >
                                                                    <Upload size={16} />
                                                                </button>
                                                            </div>
                                                        )}
                                                        <span className="text-sm font-medium text-gray-800 truncate">{materiel.nom_materiel}</span>
                                                    </div>
                                                    <div className="grid grid-cols-3 gap-2 sm:gap-1.5 sm:shrink-0">
                                                        {(["BON", "MOYEN", "MAUVAIS"] as const).map((e) => (
                                                            <button
                                                                key={e}
                                                                type="button"
                                                                onClick={() => setChecklist(prev => ({ ...prev, [materiel.id_materiel_service]: e }))}
                                                                className={`px-2.5 py-1.5 sm:py-1 rounded-lg text-xs font-medium border transition-all ${etatMateriel === e
                                                                    ? (e === 'BON' ? 'bg-green-100 border-green-300 text-green-800 ring-2 ring-green-500' :
                                                                        e === 'MOYEN' ? 'bg-yellow-100 border-yellow-300 text-yellow-800 ring-2 ring-yellow-500' :
                                                                            'bg-red-100 border-red-300 text-red-800 ring-2 ring-red-500')
                                                                    : 'bg-white border-gray-300 text-gray-400 hover:bg-gray-50'
                                                                    }`}
                                                            >
                                                                {e}
                                                            </button>
                                                        ))}
                                                    </div>
                                                </div>
                                            );
                                        })}
                                    </div>
                                    <p className="text-xs text-gray-400">Photo par matériel optionnelle — caméra ou import, indépendante pour chaque ligne.</p>
                                    {enCompression && <p className="text-xs text-gray-500 animate-pulse">Compression…</p>}
                                    <input
                                        ref={checklistFileInputRef}
                                        type="file"
                                        accept="image/*"
                                        className="hidden"
                                        onChange={handleChecklistFileChange}
                                    />
                                    {penaliteChecklistPrevue > 0 && (
                                        <p className="text-sm font-semibold text-red-600">
                                            Pénalité prévue : {fmtXOF(penaliteChecklistPrevue)}
                                        </p>
                                    )}
                                </div>
                            ) : (
                                <>
                                    {/* Sélection des cas */}
                                    <div className="space-y-2">
                                        <Label className="block text-sm font-medium text-gray-700">
                                            Constat sur le matériel <span className="text-red-500">*</span>
                                        </Label>
                                        <div className="flex flex-wrap gap-2">
                                            {INCIDENT_CASES.map((cas) => {
                                                const isSelected = selectedCases.includes(cas.id);
                                                return (
                                                    <button
                                                        key={cas.id}
                                                        type="button"
                                                        onClick={() => {
                                                            setSelectedCases(prev => {
                                                                // Règle: Si on clique sur "TOUT BON", on force la sélection unique à "TOUT BON"
                                                                if (cas.id === "tout_bon") return ["tout_bon"];

                                                                // Sinon (clic sur un cas négatif)
                                                                const noToutBon = prev.filter(id => id !== "tout_bon");
                                                                if (noToutBon.includes(cas.id)) {
                                                                    const newCases = noToutBon.filter(id => id !== cas.id);
                                                                    return newCases.length === 0 ? ["tout_bon"] : newCases;
                                                                } else {
                                                                    return [...noToutBon, cas.id];
                                                                }
                                                            });
                                                        }}
                                                        className={`px-3 py-1.5 rounded-full text-xs font-medium border flex items-center gap-1.5 transition-all ${isSelected ? cas.color + ' ring-2 ring-offset-1' : 'bg-white border-gray-300 text-gray-600 hover:bg-gray-50'}`}
                                                    >
                                                        {isSelected && <Check size={14} />}
                                                        {cas.label}
                                                    </button>
                                                );
                                            })}
                                        </div>
                                    </div>

                                    {/* État (ReadOnly) */}
                                    <div className="space-y-1">
                                        <Label className="block text-sm font-medium text-gray-700">
                                            État Calculé (Automatique)
                                        </Label>
                                        <div className="grid grid-cols-3 gap-2 opacity-80 cursor-not-allowed">
                                            {(["BON", "MOYEN", "MAUVAIS"] as const).map((e) => (
                                                <div
                                                    key={e}
                                                    className={`py-2 text-center rounded-lg text-sm font-medium border ${etat === e
                                                        ? (e === 'BON' ? 'bg-green-100 border-green-300 text-green-800 ring-2 ring-green-500' :
                                                            e === 'MOYEN' ? 'bg-yellow-100 border-yellow-300 text-yellow-800 ring-2 ring-yellow-500' :
                                                                'bg-red-100 border-red-300 text-red-800 ring-2 ring-red-500')
                                                        : 'bg-white border-gray-300 text-gray-400'
                                                        }`}
                                                >
                                                    {e}
                                                </div>
                                            ))}
                                        </div>
                                    </div>
                                </>
                            )}

                            {/* Description */}
                            <div className="space-y-1">
                                <Label className="block text-sm font-medium text-gray-700">
                                    Description / Observations{" "}
                                    <span className="text-gray-400 text-xs font-normal">(optionnel)</span>
                                </Label>
                                <Textarea
                                    rows={4}
                                    placeholder="Détails sur l'incident (ex: Déchirure, panne, déformation...)"
                                    value={description}
                                    onChange={(e) => setDescription(e.target.value)}
                                    className="w-full border rounded-lg p-2.5 resize-none focus:ring-2 focus:ring-black focus:border-black outline-none"
                                />
                            </div>

                            {/* Info pénalité */}
                            <div className="flex items-start gap-2 border p-3 rounded-lg bg-blue-50 border-blue-200">
                                <Info className="w-5 h-5 text-blue-600 mt-0.5 flex-shrink-0" />
                                <div className="space-y-0.5">
                                    <p className="text-sm font-medium text-blue-900">
                                        Calcul automatique des pénalités
                                    </p>
                                    <p className="text-xs text-blue-700">
                                        {modeChecklist
                                            ? "Un matériel constaté MAUVAIS applique automatiquement sa pénalité configurée ; plusieurs matériels dégradés s'additionnent."
                                            : "Si l'état est MAUVAIS, une pénalité sera automatiquement appliquée selon le type de client."}
                                    </p>
                                </div>
                            </div>
                        </div>

                        {/* ── Colonne droite : Photos (flux générique uniquement — la checklist gère sa photo par ligne) ── */}
                        {!modeChecklist && (
                            <div className="flex flex-col">
                                <div className="flex items-center justify-between mb-2">
                                    <Label className="block text-sm font-medium text-gray-700">
                                        Preuves Photo
                                        {selectedFiles.length > 0 && (
                                            <span className="ml-2 text-xs bg-blue-100 text-blue-700 px-2 py-0.5 rounded-full font-semibold">
                                                {selectedFiles.length} photo{selectedFiles.length > 1 ? 's' : ''}
                                            </span>
                                        )}
                                    </Label>
                                    {selectedFiles.length > 0 && (
                                        <button
                                            type="button"
                                            onClick={clearPhotos}
                                            className="text-xs text-red-500 hover:text-red-700 font-medium transition"
                                        >
                                            Tout effacer
                                        </button>
                                    )}
                                </div>

                                {/* Zone principale de photos */}
                                <div className="flex-1 border-2 border-dashed border-gray-300 rounded-xl bg-gray-50 overflow-hidden flex flex-col relative min-h-[350px]">

                                    {/* ── État vide : Aucune photo ── */}
                                    {!selectedFiles.length && (
                                        <div className="absolute inset-0 flex flex-col items-center justify-center p-6 text-center">
                                            <ImageIcon className="w-12 h-12 text-gray-300 mb-3" />
                                            <p className="text-gray-400 text-sm mb-5">
                                                Ajoutez des photos pour prouver l&apos;état du matériel
                                            </p>
                                            <div className="flex gap-3">
                                                {/* Importer */}
                                                <button
                                                    type="button"
                                                    onClick={() => fileInputRef.current?.click()}
                                                    className="flex items-center gap-2 px-4 py-2.5 bg-white border shadow-sm rounded-lg hover:bg-gray-50 text-sm font-medium transition"
                                                >
                                                    <Upload size={16} />
                                                    Importer
                                                </button>
                                                {/* Caméra */}
                                                <button
                                                    type="button"
                                                    onClick={startCamera}
                                                    className="flex items-center gap-2 px-4 py-2.5 bg-black text-white shadow-sm rounded-lg hover:bg-gray-800 text-sm font-medium transition"
                                                >
                                                    <Camera size={16} />
                                                    Caméra
                                                </button>
                                            </div>
                                        </div>
                                    )}

                                    {/* ── Grille de photos ── */}
                                    {selectedFiles.length > 0 && (
                                        <div className="flex-1 p-3 bg-white overflow-y-auto">
                                            <div className="grid grid-cols-3 gap-2">
                                                {previewUrls.map((url, index) => (
                                                    <div
                                                        key={index}
                                                        className="relative aspect-square rounded-lg overflow-hidden border bg-gray-100 group"
                                                    >
                                                        <img
                                                            src={url}
                                                            alt={`Photo ${index + 1}`}
                                                            className="w-full h-full object-cover"
                                                        />
                                                        {/* Bouton supprimer */}
                                                        <button
                                                            type="button"
                                                            onClick={() => removePhoto(index)}
                                                            className="absolute top-1 right-1 p-1 pointer-coarse:p-2 bg-red-500 text-white rounded-full shadow-md opacity-0 group-hover:opacity-100 pointer-coarse:opacity-100 transition-opacity"
                                                        >
                                                            <X size={12} />
                                                        </button>
                                                        {/* Numéro */}
                                                        <span className="absolute bottom-1 left-1 bg-black/50 text-white text-[10px] px-1.5 py-0.5 rounded">
                                                            #{index + 1}
                                                        </span>
                                                    </div>
                                                ))}

                                                {/* Bouton ajouter (import fichier) */}
                                                {selectedFiles.length < 10 && (
                                                    <button
                                                        type="button"
                                                        onClick={() => fileInputMoreRef.current?.click()}
                                                        className="flex flex-col items-center justify-center border-2 border-dashed border-gray-300 rounded-lg aspect-square hover:bg-gray-50 hover:border-gray-400 transition group"
                                                        title="Importer des photos"
                                                    >
                                                        <Upload size={18} className="text-gray-400 group-hover:text-gray-600 mb-1 transition" />
                                                        <span className="text-[10px] text-gray-400 group-hover:text-gray-600">Importer</span>
                                                    </button>
                                                )}
                                            </div>

                                            {/* Barre d'actions */}
                                            <div className="mt-3 flex gap-2">
                                                <button
                                                    type="button"
                                                    onClick={startCamera}
                                                    className="flex-1 flex items-center justify-center gap-2 py-2 bg-gray-100 text-gray-700 rounded-lg hover:bg-gray-200 text-sm font-medium transition"
                                                >
                                                    <Camera size={15} />
                                                    Prendre une photo
                                                </button>
                                            </div>
                                        </div>
                                    )}
                                </div>

                                {enCompression && <p className="text-center text-xs text-gray-500 animate-pulse">Compression…</p>}

                                {/* Inputs cachés */}
                                <input
                                    ref={fileInputRef}
                                    type="file"
                                    accept="image/*"
                                    multiple
                                    className="hidden"
                                    onChange={handleFileChange}
                                />
                                <input
                                    ref={fileInputMoreRef}
                                    type="file"
                                    accept="image/*"
                                    multiple
                                    className="hidden"
                                    onChange={handleFileChange}
                                />
                                {/* Fallback caméra native (mobile) */}
                                <input
                                    ref={cameraFallbackRef}
                                    type="file"
                                    accept="image/*"
                                    capture="environment"
                                    multiple
                                    className="hidden"
                                    onChange={handleFileChange}
                                />
                            </div>
                        )}
                    </div>

                    {/* ── Vue caméra partagée (flux générique ET checklist par ligne) — recouvre la zone de formulaire ── */}
                    {isCameraActive && (
                        <div className="absolute inset-0 z-20 bg-black rounded-xl flex flex-col overflow-hidden">
                            <video
                                ref={videoRef}
                                autoPlay
                                playsInline
                                muted
                                className="flex-1 w-full object-cover"
                            />
                            <canvas ref={canvasRef} className="hidden" />

                            {!pendingPhotoTarget && selectedFiles.length > 0 && (
                                <div className="absolute top-3 left-3 bg-black/60 backdrop-blur-sm text-white text-xs px-2.5 py-1 rounded-full font-medium">
                                    {selectedFiles.length} photo{selectedFiles.length > 1 ? 's' : ''} prise{selectedFiles.length > 1 ? 's' : ''}
                                </div>
                            )}

                            <div className="absolute bottom-0 left-0 right-0 p-4 bg-gradient-to-t from-black/70 to-transparent flex justify-center items-center gap-6">
                                <button
                                    type="button"
                                    onClick={stopCamera}
                                    className="p-2.5 bg-white/20 backdrop-blur-md rounded-full text-white hover:bg-white/30 transition"
                                    title="Fermer la caméra"
                                >
                                    <X size={20} />
                                </button>
                                <button
                                    type="button"
                                    onClick={capturePhoto}
                                    className="w-16 h-16 bg-white rounded-full shadow-xl hover:scale-105 transition flex items-center justify-center border-4 border-gray-200"
                                    title="Prendre une photo"
                                >
                                    <div className="w-11 h-11 bg-white rounded-full border-2 border-gray-400" />
                                </button>
                                <div className="w-10 h-10" />
                            </div>
                        </div>
                    )}
                </div>

                <DialogFooter className="p-4 border-t bg-gray-50 flex justify-end gap-3 sm:justify-end">
                    <Button
                        variant="outline"
                        onClick={onClose}
                        disabled={loading}
                        className="px-5 py-2.5 h-auto font-medium"
                    >
                        Annuler
                    </Button>
                    <Button
                        className="bg-[#d61353] hover:bg-[#b01044] px-5 py-2.5 h-auto font-medium shadow-sm flex items-center gap-2"
                        onClick={handleSubmit}
                        disabled={loading || enCompression}
                    >
                        {loading ? (
                            <span className="flex items-center gap-2">
                                <svg className="animate-spin w-4 h-4" fill="none" viewBox="0 0 24 24">
                                    <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                                    <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8H4z" />
                                </svg>
                                Enregistrement...
                            </span>
                        ) : "Enregistrer la vérification"}
                    </Button>
                </DialogFooter>
            </DialogContent>
        </Dialog >
    );
}
