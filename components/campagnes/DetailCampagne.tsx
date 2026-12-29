"use client";

import { formaterDateHeureBenin } from "@/lib/utils/dateHeureBenin";
import {
  ArrowLeft, Calendar, User, Target, Info, Building, MapPin,
  ClipboardList, Users, Paperclip, PlusCircle, Search, RefreshCw,
  Link as LinkIcon, Camera, X, Upload, FileText,
  CheckCircle, Eye, Trash2, ImageIcon, PackageOpen,CircleCheckBig, AlertTriangle,
  PackagePlus, MoreHorizontal, ChevronDown,
} from "lucide-react";
import Link from "next/link";
import SectionRepliable from "@/components/common/SectionRepliable";
import { useEffect, useState, useCallback } from "react";
import { useAuth } from "@/app/context/AuthContext";
import { toast, ToastContainer } from "react-toastify";
import { useConfirm } from "@/components/providers/ConfirmProvider";
import "react-toastify/dist/ReactToastify.css";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import AddMaterielCaseModal from "@/components/prestataires/AddMaterielCaseModal";
import UpdateCampaignPhotoModal from "@/components/campagnes/UpdateCampaignPhotoModal";
import InstallationApresAffectation, { type PrestataireAInstaller } from "@/components/campagnes/InstallationApresAffectation";
import QuickAddPrestataireModal from "./QuickAddPrestataireModal";
import CompleterChampsPrestataireModal, { lireChampsACompleter, type ChampACompleter } from "./CompleterChampsPrestataireModal";
import GraviteBadge from "@/components/prestataires/GraviteBadge";
import UnassignPrestataireModal from "@/components/campagnes/UnassignPrestataireModal";
import DownloadReportButton from "@/components/reports/DownloadReportButton";
import DownloadPhotosButton from "@/components/reports/DownloadPhotosButton";
import DownloadExcelButton from "@/components/reports/DownloadExcelButton";
import RenewCampaignModal from "@/components/campagnes/RenewCampaignModal";
import CampagnePhotosTerrain from "@/components/campagnes/CampagnePhotosTerrain";
import CampagneRapportsJournaliers from "@/components/campagnes/CampagneRapportsJournaliers";
import EndAssignmentModal from "@/components/campagnes/EndAssignmentModal";
import PrestataireMaterielsModal from "@/components/paiements/PrestataireMaterielsModal";
import AssignEquitrackEquipementModal from "@/components/campagnes/AssignEquitrackEquipementModal";
import CoverImageManager from "@/components/common/CoverImageManager";
import EditCampagneModal from "@/components/campagnes/EditCampagne";
import AlerteSansProforma from "@/components/campagnes/AlerteSansProforma";
import BadgesADefinir from "@/components/campagnes/BadgesADefinir";
import { libelleDuree, LIEU_A_DEFINIR_ID } from "@/lib/business/campagnesProformaRegles";
import { getServiceCoverImage } from "@/lib/pdf-service-map";

interface Client { id_client?: string; nom?: string; prenom?: string; entreprise?: string | null; contact?: string | null; mail?: string | null; }
interface Lieu { id_lieu?: string; nom?: string; ville?: string; }
interface Service { id_service?: string; nom?: string; description?: string | null; mode_rapport?: string | null; image_couverture?: string | null; necessite_vehicule?: boolean | null; }
interface Gestionnaire { id_user?: string; nom?: string; prenom?: string; email?: string; }
interface Affectation {
  prestataire: { id_prestataire: string; id_utilisateur?: string | null; nom?: string; prenom?: string; contact?: string; service?: { nom?: string } | null; };
  paiement?: Array<{ id_paiement?: string; paiement_base?: number; sanction_montant?: number; paiement_final?: number; date_paiement?: string | null; statut_paiement?: boolean; type?: string; transactions?: Array<{ montant: number; date_transaction?: string; created_at?: string }>; }> | null;
  /** Superviseur qui participe aussi : prestation payée avec sa supervision */
  prestation_groupee?: { supervision: number; montant_prestation: number; sanction_montant: number; total: number; paye: number; date_paiement: string | null } | null;
  date_creation?: string;
  date_fin?: string;
  status?: string;
  image_affiche?: string | null;
  date_desinstallation?: string | null;
  equipements?: Array<{
    id_equipement: string;
    equitrack_equipment_id: string;
    equitrack_equipment_nom: string;
    equitrack_loan_id: string;
    returned_at?: string | null;
    return_condition?: string | null;
  }> | null;
}
interface Fichier { id_fichier: string; nom_fichier?: string; url?: string; description?: string | null; type_fichier?: string | null; type_autre?: string | null; date_creation?: string; }
interface PrestataireListItem {
  id_prestataire: string; nom?: string; prenom?: string; contact?: string | null;
  service?: { nom?: string } | null; disponible?: boolean; plaque?: string | null;
  id_verification?: string | null;
  affectations?: Array<{ campagne: { id_campagne: string; nom_campagne?: string; date_fin?: string; } }>;
  lastCampDate?: string | null; lastCampName?: string | null;
  /** Dernier incident GRAVE non résolu sur ce prestataire, s'il existe (voir GET /api/prestataires). */
  incidents?: Array<{ id_incident: string; date_incident: string; commentaire: string; type_incident: { nom: string } }>;
}
interface Campagne {
  id_campagne: string; nom_campagne?: string; description?: string | null; objectif?: string | null;
  quantite_service?: number | null; nbr_prestataire?: number | null; type_campagne?: string | null;
  date_debut?: string | null; date_fin?: string | null; status?: string | null;
  date_creation?: string | null; updated_at?: string | null;
  image_couverture?: string | null;
  client?: Client | null; lieu?: Lieu | null; service?: Service | null; gestionnaire?: Gestionnaire | null;
  affectations?: Affectation[] | null; fichiers?: Fichier[] | null;
  _count?: { affectations?: number; fichiers?: number; dommages?: number; rapports_journaliers?: number; renouvellements?: number };
  id_campagne_parent?: string | null;
  campagne_parent?: { id_campagne: string; nom_campagne: string } | null;
  id_proforma?: string | null;
  // Campagne venue de Proforma : gestionnaire choisi après coup (null = à définir), durée vendue.
  id_gestionnaire?: string | null;
  duree_prevue?: number | null;
  unite_duree?: "JOUR" | "SEMAINE" | "MOIS" | null;
  cle_integration?: string | null;
  numero_campagne?: string | null;
  id_superviseur?: string | null;
  /** Aperçu du libellé qu'aurait le prochain renouvellement (ex. "Jours 4"), calculé côté API. */
  prochain_renouvellement_label?: string | null;
}

const STATUS_CONFIG: Record<string, { label: string; className: string }> = {
  EN_COURS:  { label: "En cours",  className: "bg-blue-50 text-blue-700 dark:bg-blue-900/30 dark:text-blue-400 ring-1 ring-blue-200 dark:ring-blue-800" },
  TERMINEE:  { label: "Terminée",  className: "bg-emerald-50 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-400 ring-1 ring-emerald-200 dark:ring-emerald-800" },
  PLANIFIEE: { label: "Planifiée", className: "bg-amber-50 text-amber-700 dark:bg-amber-900/30 dark:text-amber-400 ring-1 ring-amber-200 dark:ring-amber-800" },
  ANNULEE:   { label: "Annulée",   className: "bg-red-50 text-red-600 dark:bg-red-900/30 dark:text-red-400 ring-1 ring-red-200 dark:ring-red-800" },
};

const FILE_TYPE_LABELS: Record<string, string> = {
  RAPPORT: "Rapport",
  FACTURE: "Facture",
  BRIEF_CAMPAGNE: "Brief campagne",
  AUTRE: "Autre",
  // Anciens types : plus proposés à l'ajout, conservés pour l'affichage des fichiers existants
  RAPPORT_JOURNALIER: "Rapport journalier",
  RAPPORT_FINAL: "Rapport final",
  PIGE: "Pigé",
};
const fileTypeLabel = (f: Fichier) =>
  f.type_fichier === "AUTRE" && f.type_autre ? f.type_autre : FILE_TYPE_LABELS[f.type_fichier ?? ""] ?? f.type_fichier;

/** Montants d'une ligne : paiement prestataire, ou paiement unique d'un superviseur qui participe aussi. */
function montantsAffectation(a: Affectation) {
  const g = a.prestation_groupee;
  if (g) {
    return { hasPaiement: true, paiementBase: g.supervision + g.montant_prestation, penalite: g.sanction_montant, paiementFinal: g.total, totalPaye: g.paye };
  }
  const p = a.paiement?.[0];
  return {
    hasPaiement: !!p,
    paiementBase: p?.paiement_base ?? 0,
    penalite: p?.sanction_montant ?? 0,
    paiementFinal: p?.paiement_final ?? 0,
    totalPaye: p?.transactions?.reduce((s, t) => s + t.montant, 0) ?? 0,
  };
}

const fmt = (n: number) => new Intl.NumberFormat("fr-FR", { style: "currency", currency: "XOF", minimumFractionDigits: 0 }).format(n);

const InfoRow = ({ icon, label, value }: { icon: React.ReactNode; label: string; value: React.ReactNode }) => (
  <div className="flex items-start gap-3 py-2.5 border-b border-gray-50 dark:border-gray-700/50 last:border-0">
    <div className="w-7 h-7 rounded-lg bg-gray-100 dark:bg-gray-700 flex items-center justify-center shrink-0 mt-0.5 text-gray-500 dark:text-gray-400">
      {icon}
    </div>
    <div className="min-w-0">
      <p className="text-[11px] font-medium text-gray-400 dark:text-gray-500 uppercase tracking-wider">{label}</p>
      <p className="text-sm font-semibold text-gray-800 dark:text-gray-100 mt-0.5">{value || "—"}</p>
    </div>
  </div>
);

export default function DetailCampagne({ id }: { id: string }) {
  const { apiClient, user, hasPermission, peutModifierCampagne, peutAgirSurCampagne } = useAuth();
  const confirmer = useConfirm();
  // Heure de référence figée au chargement (Date.now() pendant le rendu rend l'affichage instable).
  // Sert au délai de 24 h pour désassigner un prestataire.
  const [maintenant] = useState(() => Date.now());
  const [campagne, setCampagne] = useState<Campagne | null>(null);
  // Un superviseur ne modifie que les campagnes dont il est le superviseur assigné (contrôlé aussi côté API).
  // Chaque bouton demande la même permission que la route API qu'il appelle (et, pour un superviseur,
  // d'être le superviseur actuel de la campagne — voir requireCampagneEcriture).
  const peutSurCampagne = (permission: string) => !!campagne && peutAgirSurCampagne(permission, campagne.id_superviseur);
  const canWrite = peutSurCampagne("campagnes.modification"); // fichiers, image de couverture
  const canRenouveler = peutSurCampagne("campagnes.renouvellement");
  const canGererPrestataires = peutSurCampagne("prestataires.ecriture"); // assigner, statut, photo, matériel EquiTrack
  const canVerifierMateriel = peutSurCampagne("materiels_cases.ecriture");
  const canSupprimerVerification = peutSurCampagne("materiels_cases.suppression");
  const canDesinstaller = peutSurCampagne("desinstallation.ecriture");
  const [loading, setLoading] = useState(true);

  const [isUnassignModalOpen, setIsUnassignModalOpen] = useState(false);
  const [selectedPrestataireToUnassign, setSelectedPrestataireToUnassign] = useState<{ id: string; nom: string; prenom: string } | null>(null);

  const [isAssigning, setIsAssigning] = useState(false);
  // Prestataires sélectionnés ayant un incident GRAVE en cours — non-null = dialogue d'avertissement affiché.
  const [graveWarningList, setGraveWarningList] = useState<PrestataireListItem[] | null>(null);
  const [isRenewModalOpen, setIsRenewModalOpen] = useState(false);
  // Mobile : téléchargements secondaires (Photos, Excel, Rapport global) repliés derrière « Plus »
  const [plusOuvert, setPlusOuvert] = useState(false);
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [prestataires, setPrestataires] = useState<PrestataireListItem[]>([]);
  const [selectedPrestataires, setSelectedPrestataires] = useState<string[]>([]);
  // Prestataires de la même famille de services qui ne couvrent pas encore celui de la campagne :
  // s'ils sont sélectionnés, le service leur est ajouté en secondaire avant l'affectation.
  const [prestatairesCompatibles, setPrestatairesCompatibles] = useState<PrestataireListItem[] | null>(null);
  const [showCompatibles, setShowCompatibles] = useState(false);
  // Prestataire dont des champs obligatoires manquent pour le service de la campagne : saisis sur place.
  const [aCompleterChamps, setACompleterChamps] = useState<{ prestataire: PrestataireListItem; champs: ChampACompleter[] } | null>(null);
  const [isAssignDialogOpen, setIsAssignDialogOpen] = useState(false);
  const [isQuickAddOpen, setIsQuickAddOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [assignmentsSearchQuery, setAssignmentsSearchQuery] = useState("");

  // Juste après « Assigner » (campagne avec véhicule) : photo de l'affiche + vérification, un prestataire après l'autre
  const [aInstaller, setAInstaller] = useState<{ liste: PrestataireAInstaller[]; rang: number } | null>(null);

  const [isPhotoModalOpen, setIsPhotoModalOpen] = useState(false);
  const [selectedPrestataireForPhoto, setSelectedPrestataireForPhoto] = useState<{ id: string; photo_url: string | null } | null>(null);
  const [lightboxUrl, setLightboxUrl] = useState<string | null>(null);
  const [lightboxPrestataireId, setLightboxPrestataireId] = useState<string | null>(null);
  const [updatingStatusId, setUpdatingStatusId] = useState<string | null>(null);

  const [isAssignEquipementModalOpen, setIsAssignEquipementModalOpen] = useState(false);
  const [selectedAffectationForEquipement, setSelectedAffectationForEquipement] = useState<{ id: string; nom: string; prenom: string } | null>(null);

  const [fileType, setFileType] = useState("");
  const [fileTypeAutre, setFileTypeAutre] = useState("");
  const [isUploading, setIsUploading] = useState(false);
  const [deletingFileId, setDeletingFileId] = useState<string | null>(null);
  const [fileUpload, setFileUpload] = useState<File | null>(null);
  const [isUploadDialogOpen, setIsUploadDialogOpen] = useState(false);

  const [isMaterielCaseModalOpen, setIsMaterielCaseModalOpen] = useState(false);
  const [selectedPrestataireForMateriel, setSelectedPrestataireForMateriel] = useState<{ id: string; nom: string; prenom: string } | null>(null);

  // Modal to VIEW prestataire materiels (photos, comments, etc.)
  const [isPrestataireMaterielsModalOpen, setIsPrestataireMaterielsModalOpen] = useState(false);
  const [selectedPrestataireIdForMateriels, setSelectedPrestataireIdForMateriels] = useState<string | null>(null);

  const [isDesinstallModalOpen, setIsDesinstallModalOpen] = useState(false);
  const [selectedPrestataireForDesinstall, setSelectedPrestataireForDesinstall] = useState<{ id: string; nom: string; prenom: string } | null>(null);

  const fileTypes = ["RAPPORT", "FACTURE", "BRIEF_CAMPAGNE", "AUTRE"];

  const fetchCampagne = useCallback(async () => {
    if (!id) return;
    setLoading(true);
    try {
      const res = await apiClient(`/api/campagnes/${id}`);
      if (!res.ok) { const b = await res.json().catch(() => ({})); throw new Error(b.error || `Erreur ${res.status}`); }
      const data = await res.json();
      setCampagne(data.campagne ?? null);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Erreur lors du chargement");
    } finally { setLoading(false); }
  }, [id, apiClient]);

  useEffect(() => { fetchCampagne(); }, [fetchCampagne]);

  const [proformaNumero, setProformaNumero] = useState<string | null>(null);
  useEffect(() => {
    if (!campagne?.id_proforma) { setProformaNumero(null); return; }
    let cancelled = false;
    (async () => {
      try {
        const res = await apiClient(`/api/proformas/${campagne.id_proforma}`);
        if (!res.ok) return;
        const data = await res.json();
        if (!cancelled) setProformaNumero(data.numero ?? null);
      } catch { /* ignore, on garde la référence brute en repli */ }
    })();
    return () => { cancelled = true };
  }, [campagne?.id_proforma, apiClient]);

  const fetchPrestataires = useCallback(async () => {
    if (!campagne?.service?.id_service) return;
    try {
      const res = await apiClient(`/api/prestataires?limit=-1&serviceId=${campagne.service.id_service}`);
      if (!res.ok) throw new Error(`Erreur ${res.status}`);
      const data = await res.json();
      const enriched = data.prestataires.map((p: PrestataireListItem & { affectations?: any[] }) => {
        const sorted = p.affectations?.sort((a, b) => new Date(b.campagne.date_fin ?? 0).getTime() - new Date(a.campagne.date_fin ?? 0).getTime());
        return { ...p, lastCampDate: sorted?.[0]?.campagne?.date_fin || null, lastCampName: sorted?.[0]?.campagne?.nom_campagne || null };
      }).sort((a: PrestataireListItem, b: PrestataireListItem) => {
        if (!a.lastCampDate && !b.lastCampDate) return 0;
        if (!a.lastCampDate) return -1;
        if (!b.lastCampDate) return 1;
        return new Date(a.lastCampDate).getTime() - new Date(b.lastCampDate).getTime();
      });
      setPrestataires(enriched);
    } catch (err) { toast.error(err instanceof Error ? err.message : "Erreur chargement prestataires"); }
  }, [apiClient, campagne]);

  const fetchPrestatairesCompatibles = useCallback(async () => {
    if (!campagne?.service?.id_service) return;
    try {
      const res = await apiClient(`/api/prestataires?limit=-1&compatiblesAvecService=${campagne.service.id_service}`);
      if (!res.ok) throw new Error(`Erreur ${res.status}`);
      const data = await res.json();
      setPrestatairesCompatibles(data.prestataires ?? []);
    } catch (err) {
      setPrestatairesCompatibles([]);
      toast.error(err instanceof Error ? err.message : "Erreur chargement prestataires compatibles");
    }
  }, [apiClient, campagne]);

  const handleFileUpload = async () => {
    if (!fileUpload || !fileType) { toast.error("Veuillez sélectionner un fichier et un type"); return; }
    if (fileType === "AUTRE" && !fileTypeAutre.trim()) { toast.error("Veuillez préciser le type de fichier"); return; }
    setIsUploading(true);
    try {
      const formData = new FormData();
      formData.append("file", fileUpload);
      formData.append("type_fichier", fileType);
      if (fileType === "AUTRE") formData.append("type_autre", fileTypeAutre.trim());
      const res = await apiClient(`/api/campagnes/${id}/fichiers`, { method: "POST", body: formData });
      const body = await res.json();
      if (!res.ok) throw new Error(body.error || "Erreur upload fichier");
      toast.success("Fichier téléchargé avec succès");
      setCampagne(prev => prev ? {
        ...prev,
        fichiers: [body.fichier, ...(prev.fichiers || [])],
        _count: { ...prev._count, fichiers: (prev._count?.fichiers ?? 0) + 1 },
      } : null);
      closeUploadDialog();
    } catch (err) { toast.error(err instanceof Error ? err.message : "Erreur upload"); }
    finally { setIsUploading(false); }
  };

  const closeUploadDialog = () => {
    setFileUpload(null); setFileType(""); setFileTypeAutre(""); setIsUploadDialogOpen(false);
  };

  const handleFileDelete = async (fichier: Fichier) => {
    if (!(await confirmer({ titre: "Supprimer le fichier", message: `Supprimer définitivement le fichier « ${fichier.nom_fichier ?? "Fichier"} » ?`, libelleConfirmer: "Supprimer", danger: true }))) return;
    setDeletingFileId(fichier.id_fichier);
    try {
      const res = await apiClient(`/api/campagnes/${id}/fichiers/${fichier.id_fichier}`, { method: "DELETE" });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(body.error || "Erreur lors de la suppression du fichier");
      toast.success("Fichier supprimé");
      setCampagne(prev => prev ? {
        ...prev,
        fichiers: (prev.fichiers || []).filter(f => f.id_fichier !== fichier.id_fichier),
        _count: { ...prev._count, fichiers: Math.max(0, (prev._count?.fichiers ?? 1) - 1) },
      } : null);
    } catch (err) { toast.error(err instanceof Error ? err.message : "Erreur suppression"); }
    finally { setDeletingFileId(null); }
  };

  // Changement direct du statut d'une affectation depuis le tableau (select) — reste accessible même
  // quand la ligne est grisée (statut INACTIF), pour permettre de corriger une désactivation par erreur.
  const handleStatusChange = async (prestataireId: string, newStatus: string) => {
    setUpdatingStatusId(prestataireId);
    try {
      const res = await apiClient(`/api/campagnes/${id}/prestataires/${prestataireId}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: newStatus }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(body.error || "Erreur lors du changement de statut");
      toast.success("Statut mis à jour");
      fetchCampagne();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Erreur lors du changement de statut");
    } finally {
      setUpdatingStatusId(null);
    }
  };

  // Avant d'assigner, avertit si un des prestataires sélectionnés a un incident GRAVE en cours —
  // l'utilisateur doit explicitement confirmer pour poursuivre (voir `graveWarningList`).
  const handleAssignClick = () => {
    if (selectedPrestataires.length === 0) { toast.error("Veuillez sélectionner au moins un prestataire"); return; }
    const avecIncidentGrave = [...prestataires, ...(prestatairesCompatibles ?? [])].filter(p => selectedPrestataires.includes(p.id_prestataire) && (p.incidents?.length ?? 0) > 0);
    if (avecIncidentGrave.length > 0) { setGraveWarningList(avecIncidentGrave); return; }
    performAssign();
  };

  const performAssign = async () => {
    if (selectedPrestataires.length === 0) { toast.error("Veuillez sélectionner au moins un prestataire"); return; }
    setGraveWarningList(null);
    setIsAssigning(true);
    try {
      // 1. Ajouter le service de la campagne aux prestataires venus d'un autre service compatible.
      const aCompleter = (prestatairesCompatibles ?? []).filter(p => selectedPrestataires.includes(p.id_prestataire));
      for (const p of aCompleter) {
        const r = await apiClient(`/api/prestataires/${p.id_prestataire}/services-secondaires`, {
          method: "POST", headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ id_service: campagne?.service?.id_service }),
        });
        if (!r.ok) {
          const e = await r.json().catch(() => ({}));
          const champs = lireChampsACompleter(r.status, e);
          if (champs) {
            // L'affectation reprend après la saisie (les services déjà ajoutés ne posent pas problème).
            setACompleterChamps({ prestataire: p, champs });
            return;
          }
          throw new Error(e?.error || `Impossible d'ajouter le service à ${p.nom} ${p.prenom}`);
        }
      }

      // 2. Affecter
      const res = await apiClient(`/api/campagnes/${id}/prestataires`, {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id_prestataires: selectedPrestataires }),
      });
      
      // Log la réponse brute
      console.log(`[Assignment] Response status: ${res.status}, ok: ${res.ok}`);
      
      // Toujours parser la réponse JSON
      let body: any;
      const responseText = await res.text();
      console.log(`[Assignment] Response text: ${responseText}`);
      
      try {
        body = responseText ? JSON.parse(responseText) : {};
      } catch (parseErr) {
        console.error("[Assignment] JSON parse error:", parseErr);
        body = {};
      }
      
      // Si la réponse n'est pas OK, extraire le message d'erreur
      if (!res.ok) {
        const errorMessage = body?.error || body?.message || `Erreur ${res.status}`;
        console.log(`[Assignment] Error message: ${errorMessage}`);
        // Le service a quand même été ajouté : ces prestataires passent dans la liste principale.
        if (aCompleter.length > 0) await Promise.all([fetchPrestataires(), fetchPrestatairesCompatibles()]);
        throw new Error(errorMessage);
      }
      
      // Succès
      const successMsg = body?.message || `${selectedPrestataires.length} prestataire(s) affecté(s) avec succès`;
      console.log(`[Assignment] Success: ${successMsg}`);
      toast.success(successMsg, { autoClose: 7000 });
      
      if (body?.warnings && body.warnings.length > 0) {
        body.warnings.forEach((warn: string) => {
          toast.warning(warn, { autoClose: 10000 });
        });
      }
      
      if (aCompleter.length > 0) {
        // Listes rechargées à la prochaine ouverture : ces prestataires couvrent maintenant le service.
        setPrestatairesCompatibles(null);
        setShowCompatibles(false);
        setPrestataires([]);
      }

      // Prestataires assignés, relevés avant le rechargement des listes (l'API assigne tout ou rien)
      const tousLesProposes = [...prestataires, ...(prestatairesCompatibles ?? [])];
      const assignes: PrestataireAInstaller[] = selectedPrestataires.map(pid => {
        const p = tousLesProposes.find(x => x.id_prestataire === pid);
        return { id_prestataire: pid, nom: p?.nom, prenom: p?.prenom, plaque: p?.plaque };
      });

      // Attendre un peu avant de refetch pour que la DB soit à jour
      await new Promise(r => setTimeout(r, 500));
      await fetchCampagne();

      setSelectedPrestataires([]);
      setIsAssignDialogOpen(false);
      setSearchQuery("");

      // Photo de l'affiche + vérification enchaînées, seulement sur les campagnes avec véhicule
      if (campagne?.service?.necessite_vehicule !== false && (canGererPrestataires || canVerifierMateriel) && assignes.length > 0) {
        setAInstaller({ liste: assignes, rang: 0 });
      }
    } catch (err) { 
      const errorMsg = err instanceof Error ? err.message : "Erreur lors de l'affectation";
      console.error("[Assignment] Catch error:", errorMsg);
      toast.error(errorMsg, { autoClose: 7000 });
    }
    finally { setIsAssigning(false); }
  };

  const handleQuickAddSuccess = (newPrestataire: PrestataireListItem & { service?: { nom?: string } }) => {
    const item: PrestataireListItem = {
      id_prestataire: newPrestataire.id_prestataire, nom: newPrestataire.nom, prenom: newPrestataire.prenom,
      contact: newPrestataire.contact, service: newPrestataire.service ? { nom: newPrestataire.service.nom } : null,
      disponible: true, plaque: newPrestataire.plaque, id_verification: newPrestataire.id_verification,
      lastCampDate: null, lastCampName: null,
    };
    setPrestataires([item, ...prestataires]);
    setSelectedPrestataires(prev => [...prev, item.id_prestataire]);
    setIsQuickAddOpen(false);
  };

  if (loading) return (
    <div className="flex flex-col items-center justify-center py-24 gap-3">
      <div className="w-10 h-10 border-4 border-[#d61353]/20 border-t-[#d61353] rounded-full animate-spin" />
      <p className="text-sm text-gray-400">Chargement...</p>
    </div>
  );

  if (!campagne) return (
    <div className="flex flex-col items-center justify-center py-24 gap-3">
      <p className="text-sm text-gray-500">Campagne introuvable.</p>
      <Link href="/dashboard/campagnes" className="text-sm text-[#d61353] hover:underline flex items-center gap-1">
        <ArrowLeft className="w-4 h-4" /> Retour
      </Link>
    </div>
  );

  const statusCfg = STATUS_CONFIG[campagne.status ?? ""] ?? { label: campagne.status ?? "-", className: "bg-gray-100 text-gray-600 ring-1 ring-gray-200" };
  // Barre de progression : toutes les affectations sauf les annulées, quel que soit le statut de la
  // campagne — même règle que la liste (GET /api/campagnes/tree). Un prestataire passé en TERMINE ou
  // INACTIF en fin de campagne reste compté : il a travaillé dessus.
  const assigned = Array.isArray(campagne.affectations)
    ? campagne.affectations.filter(a => a.status !== "ANNULE").length
    : campagne._count?.affectations ?? 0;
  const total = campagne.nbr_prestataire ?? 0;
  const pct = total > 0 ? Math.round((assigned / total) * 100) : 0;

  const normalize = (s: string) => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
  const normPlaque = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, "");

  const canSeePhotosTerrain = hasPermission("photos_terrain.lecture");
  const canSeeRapportsJournaliers = hasPermission("rapports_journaliers.lecture");
  // Ajouter un service secondaire à un prestataire = modifier sa fiche (même permission que la route).
  const peutAjouterServicePrestataire = hasPermission("prestataires.ecriture");
  const modeRapportService = campagne.service?.mode_rapport;
  // Sections dédiées à la campagne mère uniquement — masquées sur les campagnes renouvelées
  // (celles-ci reprennent les mêmes fichiers/rapports que l'originale, pas besoin de dupliquer
  // l'affichage). Même convention que "Photos terrain" plus bas.
  const estRenouvellement = !!campagne.id_campagne_parent;
  const showRapportsJournaliers = !estRenouvellement && canSeeRapportsJournaliers && !!campagne.service?.id_service &&
    ((!!modeRapportService && modeRapportService !== "INSTALLATION_SIMPLE") || (campagne._count?.rapports_journaliers ?? 0) > 0);

  const filteredPrestataires = prestataires.filter(p => {
    const q = normalize(searchQuery); const qp = normPlaque(searchQuery);
    return normalize(p.nom || "").includes(q) || normalize(p.prenom || "").includes(q) ||
      normalize(p.service?.nom || "").includes(q) || (p.plaque && normPlaque(p.plaque).includes(qp));
  });

  const renderPrestataireAssignable = (p: PrestataireListItem, venantAutreService = false) => {
    const isSelected = selectedPrestataires.includes(p.id_prestataire);
    return (
      <div key={p.id_prestataire} onClick={() => setSelectedPrestataires(prev => isSelected ? prev.filter(id => id !== p.id_prestataire) : [...prev, p.id_prestataire])}
        className={`flex items-center gap-3 p-3 rounded-xl border cursor-pointer transition-all ${isSelected ? "border-[#d61353] bg-[#d61353]/5 dark:bg-[#d61353]/10" : "border-gray-100 dark:border-gray-700 hover:border-[#d61353]/40 hover:bg-gray-50 dark:hover:bg-gray-700/30"}`}>
        <div className={`w-5 h-5 rounded border-2 flex items-center justify-center shrink-0 transition-colors ${isSelected ? "border-[#d61353] bg-[#d61353]" : "border-gray-300 dark:border-gray-500"}`}>
          {isSelected && <svg className="w-3 h-3 text-white" fill="none" strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" viewBox="0 0 24 24" stroke="currentColor"><path d="M5 13l4 4L19 7" /></svg>}
        </div>
        <div className="w-9 h-9 rounded-full bg-[#d61353]/10 flex items-center justify-center text-[#d61353] text-sm font-bold shrink-0">
          {(p.nom?.[0] ?? "").toUpperCase()}
        </div>
        <div className="flex-1 min-w-0">
          <p className="text-sm font-semibold text-gray-900 dark:text-white flex items-center gap-1.5">
            {p.nom} {p.prenom}
            {(p.incidents?.length ?? 0) > 0 && (
              <AlertTriangle className="w-3.5 h-3.5 text-red-500 shrink-0" aria-label="Incident grave signalé" />
            )}
          </p>
          <div className="flex items-center gap-3 mt-0.5 text-xs text-gray-400">
            {p.service?.nom && <span>{p.service.nom}</span>}
                {venantAutreService && <span className="text-[#d61353]">+ ajout du service {campagne?.service?.nom}</span>}
            {p.plaque && <span className="font-mono bg-gray-100 dark:bg-gray-700 px-1.5 rounded">{p.plaque}</span>}
            {p.lastCampDate ? <span>Dernier: {new Date(p.lastCampDate).toLocaleDateString("fr-FR")}</span> : <span>Aucune campagne</span>}
          </div>
        </div>
        <div className={`w-2 h-2 rounded-full shrink-0 ${p.disponible ? "bg-emerald-500" : "bg-red-400"}`} />
      </div>
    );
  };

  const filteredCompatibles = (prestatairesCompatibles ?? []).filter(p => {
    const q = normalize(searchQuery); const qp = normPlaque(searchQuery);
    return normalize(p.nom || "").includes(q) || normalize(p.prenom || "").includes(q) ||
      normalize(p.service?.nom || "").includes(q) || (p.plaque && normPlaque(p.plaque).includes(qp));
  });

  const filteredAssignments = campagne.affectations?.filter(a => {
    if (!a.prestataire) return false;
    const q = normalize(assignmentsSearchQuery);
    return normalize(a.prestataire.nom || "").includes(q) || normalize(a.prestataire.prenom || "").includes(q);
  }) || [];

  return (
    <>
      <ToastContainer position="top-right" autoClose={7000} />
      <div className="min-h-screen bg-gray-50 dark:bg-gray-900 p-4 sm:p-6 space-y-5">

      {/* Header */}
      <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-100 dark:border-gray-700 shadow-sm p-4">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <Link href="/dashboard/campagnes" aria-label="Retour aux campagnes" className="flex items-center justify-center w-11 h-11 sm:w-9 sm:h-9 rounded-lg bg-gray-100 dark:bg-gray-700 text-gray-500 dark:text-gray-400 hover:bg-gray-200 dark:hover:bg-gray-600 transition shrink-0">
              <ArrowLeft className="w-4 h-4" />
            </Link>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h1 className="text-base font-bold text-gray-900 dark:text-white truncate">{campagne.nom_campagne}</h1>
                <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium ${statusCfg.className}`}>
                  {statusCfg.label}
                </span>
              </div>
              {campagne.numero_campagne && (
                <p className="text-xs font-mono text-gray-400 dark:text-gray-500 mt-0.5">{campagne.numero_campagne}</p>
              )}
              {campagne.id_campagne_parent && campagne.campagne_parent && (
                <Link href={`/dashboard/campagnes/${campagne.id_campagne_parent}`} className="text-xs text-gray-400 hover:text-[#d61353] flex items-center gap-1 mt-0.5 transition-colors">
                  <LinkIcon className="w-3 h-3" />
                  Renouvellement de {campagne.campagne_parent.nom_campagne}
                </Link>
              )}
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {/* Sur ordinateur, ces enveloppes sont transparentes (contents) ; sur mobile, elles forment
                le panneau « Plus » sous la ligne principale, boutons en pleine largeur. */}
            <div className={`contents ${plusOuvert ? "max-sm:flex" : "max-sm:hidden"} max-sm:order-last max-sm:w-full max-sm:flex-col max-sm:gap-2 max-sm:[&_button]:w-full max-sm:[&_button]:justify-center`}>
              <DownloadPhotosButton campagneNom={campagne.nom_campagne || "campagne"} affectations={campagne.affectations || []} />
              <DownloadExcelButton campagneNom={campagne.nom_campagne || "campagne"} affectations={campagne.affectations || []} />
            </div>
            <DownloadReportButton campagneId={id} campagneName={campagne.nom_campagne || "campagne"} apiClient={apiClient} />
            {/* Rapport global (campagne + tous ses renouvellements) : sur la campagne d'origine
                uniquement, pour les services sans véhicule */}
            {!campagne.id_campagne_parent && (campagne._count?.renouvellements ?? 0) > 0 && campagne.service?.necessite_vehicule === false && (
              <div className={`contents ${plusOuvert ? "max-sm:flex" : "max-sm:hidden"} max-sm:order-last max-sm:w-full max-sm:flex-col max-sm:[&_button]:w-full max-sm:[&_button]:justify-center`}>
                <DownloadReportButton global campagneId={id} campagneName={campagne.nom_campagne || "campagne"} apiClient={apiClient} />
              </div>
            )}
            {/* Renouvellement accessible à l'ADMIN et au superviseur assigné */}
            {["TERMINEE", "EN_COURS", "PLANIFIEE"].includes(campagne.status || "") && canRenouveler && (
              <button onClick={() => setIsRenewModalOpen(true)} className="flex items-center gap-2 bg-amber-500 hover:bg-amber-600 text-white px-3 sm:px-4 h-9 rounded-lg text-sm font-medium transition shadow-sm">
                <RefreshCw className="w-4 h-4" />
                Renouveler
              </button>
            )}
            <button
              type="button"
              onClick={() => setPlusOuvert((v) => !v)}
              aria-expanded={plusOuvert}
              aria-label="Autres téléchargements"
              title="Autres téléchargements"
              className={`sm:hidden flex items-center justify-center w-9 h-9 rounded-lg border text-gray-600 dark:text-gray-300 ${plusOuvert ? "border-[#d61353] bg-[#d61353]/10 text-[#d61353]" : "border-gray-200 dark:border-gray-600"}`}
            >
              <MoreHorizontal className="w-5 h-5" />
            </button>
          </div>
        </div>
      </div>

      {/* Campagne venue de Proforma encore incomplète : lieu et / ou gestionnaire à définir */}
      {(campagne.lieu?.id_lieu === LIEU_A_DEFINIR_ID || campagne.id_gestionnaire === null) && (
        <div className="bg-amber-50 dark:bg-amber-900/20 border border-amber-200 dark:border-amber-900/50 rounded-xl p-4 flex flex-wrap items-center gap-3">
          <BadgesADefinir idLieu={campagne.lieu?.id_lieu} idGestionnaire={campagne.id_gestionnaire} />
          <p className="text-sm text-amber-800 dark:text-amber-300">
            Campagne venue de Proforma : choisissez son lieu et son gestionnaire dans « Modifier ».
          </p>
        </div>
      )}

      {/* Bannière proforma manquante — bloque les paiements de lot et le budget par ligne (cf. point 1) */}
      {!campagne.id_proforma && (
        <div className="bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-900/50 rounded-xl p-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <AlerteSansProforma />
            <p className="text-sm text-red-700 dark:text-red-300">
              Cette campagne n&apos;est liée à aucune proforma : les paiements groupés et le suivi par ligne de budget sont indisponibles.
            </p>
          </div>
          {peutModifierCampagne(campagne.id_superviseur) && (
            <button
              onClick={() => setIsEditModalOpen(true)}
              className="shrink-0 flex items-center gap-1.5 bg-red-600 hover:bg-red-700 text-white px-3 h-8 rounded-lg text-xs font-medium transition"
            >
              <LinkIcon className="w-3.5 h-3.5" />
              Lier une proforma
            </button>
          )}
        </div>
      )}

      {/* Image de couverture du rapport de campagne */}
      <CoverImageManager
        title="Image de couverture du rapport"
        description="Cette image sera utilisée en page de garde pour l'ensemble des rapports générés pour cette campagne (PDF, exports). Si aucune image n'est téléversée, l'image du service ou l'image par défaut est utilisée."
        currentCoverUrl={campagne.image_couverture}
        fallbackCoverUrl={campagne.service?.image_couverture || getServiceCoverImage(campagne.service?.nom)}
        fallbackBadgeText={campagne.service?.image_couverture ? "Héritée du service" : "Image par défaut système"}
        uploadEndpoint={`/api/campagnes/${id}/cover`}
        deleteEndpoint={`/api/campagnes/${id}/cover`}
        canEdit={peutModifierCampagne(campagne.id_superviseur)}
        onCoverUpdated={(newUrl) => setCampagne((prev) => (prev ? { ...prev, image_couverture: newUrl } : null))}
        repliableSurMobile
      />

      {/* Infos + Stats — collapsible */}
      <SectionRepliable
        icon={<Info className="w-4 h-4 text-gray-500 dark:text-gray-400" />}
        iconBg="bg-gray-100 dark:bg-gray-700"
        title="Informations générales"
      >
        <div className="p-5 grid grid-cols-1 lg:grid-cols-3 gap-5">
          <div className="lg:col-span-2">
            {campagne.description && (
              <p className="text-sm text-gray-500 dark:text-gray-400 mb-4 pb-3 border-b border-gray-100 dark:border-gray-700">{campagne.description}</p>
            )}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-6">
              <InfoRow icon={<Calendar className="w-3.5 h-3.5" />} label="Période" value={`${formaterDateHeureBenin(campagne.date_debut)} → ${formaterDateHeureBenin(campagne.date_fin)}`} />
              <InfoRow icon={<User className="w-3.5 h-3.5" />} label="Client" value={`${campagne.client?.nom ?? ""} ${campagne.client?.prenom ?? ""}${campagne.client?.entreprise ? ` (${campagne.client.entreprise})` : ""}`} />
              <InfoRow icon={<MapPin className="w-3.5 h-3.5" />} label="Lieu" value={`${campagne.lieu?.nom ?? "—"}${campagne.lieu?.ville ? `, ${campagne.lieu.ville}` : ""}`} />
              <InfoRow icon={<ClipboardList className="w-3.5 h-3.5" />} label="Service" value={campagne.service?.nom ?? "—"} />
              <InfoRow icon={<Info className="w-3.5 h-3.5" />} label="Type" value={campagne.type_campagne ?? "—"} />
              <InfoRow icon={<Target className="w-3.5 h-3.5" />} label="Objectif" value={campagne.objectif ?? "—"} />
              <InfoRow icon={<User className="w-3.5 h-3.5" />} label="Gestionnaire" value={campagne.gestionnaire ? `${campagne.gestionnaire.nom} ${campagne.gestionnaire.prenom}` : "À définir"} />
              {campagne.duree_prevue && campagne.unite_duree && (
                <InfoRow
                  icon={<Calendar className="w-3.5 h-3.5" />}
                  label="Durée prévue"
                  value={`${libelleDuree(campagne.duree_prevue, campagne.unite_duree)}${campagne.unite_duree === "JOUR" ? " de déploiement" : ""}`}
                />
              )}
              {campagne.id_proforma && (
                <InfoRow icon={<LinkIcon className="w-3.5 h-3.5" />} label="Proforma liée" value={proformaNumero ?? campagne.id_proforma} />
              )}
            </div>
          </div>
          <div className="flex flex-col gap-4">
            <div className="bg-gray-50 dark:bg-gray-700/50 rounded-xl border border-gray-100 dark:border-gray-600 p-4">
              <div className="flex items-center gap-3 mb-3">
                <div className="w-8 h-8 rounded-xl bg-[#d61353]/10 flex items-center justify-center">
                  <Users className="w-4 h-4 text-[#d61353]" />
                </div>
                <div>
                  <p className="text-xs text-gray-400">Prestataires</p>
                  <p className="text-xl font-bold text-gray-900 dark:text-white">{assigned}<span className="text-sm font-normal text-gray-400">/{total}</span></p>
                </div>
              </div>
              <div className="flex justify-between text-xs text-gray-500 mb-1"><span>{"Taux d'assignation"}</span><span className="font-semibold">{pct}%</span></div>
              <div className="h-2 bg-gray-200 dark:bg-gray-600 rounded-full overflow-hidden">
                <div className={`h-full rounded-full ${pct >= 100 ? "bg-emerald-500" : "bg-[#d61353]"}`} style={{ width: `${Math.min(100, pct)}%` }} />
              </div>
            </div>
            <div className="flex gap-3">
              <div className="flex-1 bg-gray-50 dark:bg-gray-700/50 rounded-xl border border-gray-100 dark:border-gray-600 p-4 flex items-center gap-3">
                <div className="w-8 h-8 rounded-xl bg-violet-50 dark:bg-violet-900/20 flex items-center justify-center">
                  <Paperclip className="w-4 h-4 text-violet-600 dark:text-violet-400" />
                </div>
                <div><p className="text-xs text-gray-400">Fichiers</p><p className="text-xl font-bold text-gray-900 dark:text-white">{campagne._count?.fichiers ?? 0}</p></div>
              </div>
              <div className="flex-1 bg-gray-50 dark:bg-gray-700/50 rounded-xl border border-gray-100 dark:border-gray-600 p-4 flex items-center gap-3">
                <div className="w-8 h-8 rounded-xl bg-sky-50 dark:bg-sky-900/20 flex items-center justify-center">
                  <Camera className="w-4 h-4 text-sky-600 dark:text-sky-400" />
                </div>
                <div><p className="text-xs text-gray-400">Photos</p><p className="text-xl font-bold text-gray-900 dark:text-white">{campagne.affectations?.filter(a => !!a.image_affiche).length ?? 0}</p></div>
              </div>
            </div>
          </div>
        </div>
      </SectionRepliable>

      {/* Fichiers — collapsible, uniquement pour les campagnes originales (pas les renouvellements) */}
      {!estRenouvellement && (
        <SectionRepliable
          icon={<FileText className="w-4 h-4 text-violet-600 dark:text-violet-400" />}
          iconBg="bg-violet-50 dark:bg-violet-900/20"
          title="Fichiers"
          badge={campagne._count?.fichiers ?? 0}
          action={canWrite ? (
            <button onClick={() => setIsUploadDialogOpen(true)}
              className="flex items-center gap-1.5 bg-violet-600 hover:bg-violet-700 text-white px-3 h-7 rounded-lg text-xs font-medium transition">
              <Upload className="w-3 h-3" />Ajouter
            </button>
          ) : undefined}
        >
          {campagne.fichiers && campagne.fichiers.length > 0 ? (
            <div className="divide-y divide-gray-50 dark:divide-gray-700/50">
              {campagne.fichiers.map(f => (
                <div key={f.id_fichier} className="flex items-center gap-4 px-5 py-3 hover:bg-gray-50/70 dark:hover:bg-gray-700/20 transition">
                  <div className="w-8 h-8 rounded-lg bg-gray-100 dark:bg-gray-700 flex items-center justify-center shrink-0">
                    <FileText className="w-4 h-4 text-gray-400" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-medium text-gray-800 dark:text-gray-100 truncate">{f.nom_fichier ?? "Fichier"}</p>
                    <p className="text-xs text-gray-400 mt-0.5">{fileTypeLabel(f)}</p>
                  </div>
                  <span className="text-xs text-gray-400 shrink-0">{f.date_creation ? new Date(f.date_creation).toLocaleDateString("fr-FR") : ""}</span>
                  {f.url && (
                    <a href={f.url} target="_blank" rel="noreferrer" className="p-1.5 rounded-lg bg-gray-100 dark:bg-gray-700 text-gray-500 hover:bg-gray-200 dark:hover:bg-gray-600 transition shrink-0">
                      <Eye className="w-3.5 h-3.5" />
                    </a>
                  )}
                  {canWrite && (
                    <button onClick={() => handleFileDelete(f)} disabled={deletingFileId === f.id_fichier} title="Supprimer le fichier"
                      className="p-1.5 rounded-lg bg-red-50 dark:bg-red-900/20 text-red-500 hover:bg-red-100 dark:hover:bg-red-900/40 disabled:opacity-50 transition shrink-0">
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              ))}
            </div>
          ) : (
            <div className="flex flex-col items-center justify-center py-10 gap-2">
              <FileText className="w-8 h-8 text-gray-200 dark:text-gray-600" />
              <p className="text-sm text-gray-400">Aucun fichier associé</p>
            </div>
          )}
        </SectionRepliable>
      )}

      {/* Album Photos — collapsible */}
      <SectionRepliable
        icon={<Camera className="w-4 h-4 text-sky-600 dark:text-sky-400" />}
        iconBg="bg-sky-50 dark:bg-sky-900/20"
        title="Album photos"
        badge={campagne.affectations?.filter(a => !!a.image_affiche).length ?? 0}
      >
        {campagne.affectations && campagne.affectations.filter(a => !!a.image_affiche).length > 0 ? (
          <div className="p-5 grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-3">
            {campagne.affectations.filter(a => !!a.image_affiche).map((a, idx) => (
              <div key={idx} className="group flex flex-col rounded-xl border border-gray-100 dark:border-gray-700 overflow-hidden bg-white dark:bg-gray-900 hover:shadow-md transition-shadow">
                <button type="button" onClick={() => setLightboxUrl(a.image_affiche!)} className="relative aspect-square bg-gray-100 dark:bg-gray-800 overflow-hidden cursor-zoom-in">
                  <img src={a.image_affiche!} alt="" className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-105" />
                  <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center">
                    <Search className="w-6 h-6 text-white" />
                  </div>
                </button>
                <div className="p-2.5">
                  <p className="text-xs font-semibold text-gray-800 dark:text-gray-100 truncate">{a.prestataire?.nom} {a.prestataire?.prenom}</p>
                  <p className="text-[11px] text-gray-400 mt-0.5">{a.date_creation ? new Date(a.date_creation).toLocaleDateString("fr-FR") : "—"}</p>
                </div>
              </div>
            ))}
          </div>
        ) : (
          <div className="flex flex-col items-center justify-center py-10 gap-2">
            <ImageIcon className="w-8 h-8 text-gray-200 dark:text-gray-600" />
            <p className="text-sm text-gray-400">{"Aucune photo d'affichage"}</p>
          </div>
        )}
      </SectionRepliable>

      {/* Photos Terrain — visible selon rôle et uniquement pour les campagnes originales (pas les renouvellements) */}
      {canSeePhotosTerrain && !estRenouvellement && (
        <SectionRepliable
          icon={<Camera className="w-4 h-4 text-[#d61353]" />}
          iconBg="bg-[#d61353]/10"
          title="Photos terrain"
        >
          <CampagnePhotosTerrain campagneId={id} />
        </SectionRepliable>
      )}

      {/* Rapports journaliers — services à déploiement multi-jours (ex: vélos publicitaires) */}
      {showRapportsJournaliers && (
        <SectionRepliable
          icon={<ClipboardList className="w-4 h-4 text-[#d61353]" />}
          iconBg="bg-[#d61353]/10"
          title="Rapports journaliers"
          badge={campagne._count?.rapports_journaliers ?? 0}
        >
          <CampagneRapportsJournaliers
            campagneId={id}
            idService={campagne.service!.id_service!}
            nomCampagne={campagne.nom_campagne ?? "Campagne"}
            nomService={campagne.service!.nom ?? ""}
            imageCouverture={campagne.image_couverture || campagne.service?.image_couverture}
          />
        </SectionRepliable>
      )}

      {/* Prestataires assignés — collapsible */}
      <SectionRepliable
        icon={<Users className="w-4 h-4 text-[#d61353]" />}
        iconBg="bg-[#d61353]/10"
        title="Prestataires assignés"
        badge={campagne.affectations?.length ?? 0}
        action={
          <div className="flex items-center gap-2" onClick={e => e.stopPropagation()}>
            <div className="relative">
              <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-gray-400" />
              <input type="text" value={assignmentsSearchQuery} onChange={e => setAssignmentsSearchQuery(e.target.value)}
                placeholder="Rechercher..." className="pl-8 pr-3 h-7 text-xs rounded-lg border border-gray-200 dark:border-gray-600 bg-gray-50 dark:bg-gray-700 text-gray-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#d61353]/30 w-36" />
            </div>
            {canGererPrestataires && (
              <button onClick={() => { if (!prestataires.length) fetchPrestataires(); setIsAssignDialogOpen(true); }}
                className="flex items-center gap-1.5 bg-[#d61353] hover:bg-[#b01044] text-white px-3 h-7 rounded-lg text-xs font-medium transition shadow-sm whitespace-nowrap">
                <PlusCircle className="w-3 h-3" />Assigner
              </button>
            )}
          </div>
        }
      >

        {filteredAssignments.length > 0 ? (
          <>
            {/* Summary Cards */}
            {(() => {
              const totals = filteredAssignments.reduce((acc, a) => {
                if (!a) return acc;
                const { paiementFinal, penalite, totalPaye, hasPaiement } = montantsAffectation(a);
                
                if (hasPaiement) {
                  acc.totalAPayer += paiementFinal;
                  acc.totalPenalite += penalite;
                  acc.totalPaye += totalPaye;
                }
                return acc;
              }, { totalAPayer: 0, totalPenalite: 0, totalPaye: 0 });

              const totalReste = totals.totalAPayer - totals.totalPaye;

              return (
                <div className="px-4 sm:px-6 mb-6">
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                    <div className="bg-gradient-to-br from-blue-50 to-blue-50/50 dark:from-blue-900/20 dark:to-blue-900/10 rounded-lg p-3 border border-blue-100 dark:border-blue-800/50">
                      <p className="text-xs font-medium text-blue-600 dark:text-blue-400 uppercase tracking-wider mb-0.5">Total à payer</p>
                      <p className="text-base sm:text-lg font-bold text-blue-700 dark:text-blue-300">{new Intl.NumberFormat("fr-FR", { style: "currency", currency: "XOF", minimumFractionDigits: 0 }).format(totals.totalAPayer)}</p>
                    </div>
                    
                    <div className="bg-gradient-to-br from-red-50 to-red-50/50 dark:from-red-900/20 dark:to-red-900/10 rounded-lg p-3 border border-red-100 dark:border-red-800/50">
                      <p className="text-xs font-medium text-red-600 dark:text-red-400 uppercase tracking-wider mb-0.5">Pénalité totale</p>
                      <p className="text-base sm:text-lg font-bold text-red-700 dark:text-red-300">{new Intl.NumberFormat("fr-FR", { style: "currency", currency: "XOF", minimumFractionDigits: 0 }).format(totals.totalPenalite)}</p>
                    </div>
                    
                    <div className="bg-gradient-to-br from-emerald-50 to-emerald-50/50 dark:from-emerald-900/20 dark:to-emerald-900/10 rounded-lg p-3 border border-emerald-100 dark:border-emerald-800/50">
                      <p className="text-xs font-medium text-emerald-600 dark:text-emerald-400 uppercase tracking-wider mb-0.5">Total payé</p>
                      <p className="text-base sm:text-lg font-bold text-emerald-700 dark:text-emerald-300">{new Intl.NumberFormat("fr-FR", { style: "currency", currency: "XOF", minimumFractionDigits: 0 }).format(totals.totalPaye)}</p>
                    </div>
                    
                    <div className={`bg-gradient-to-br ${totalReste > 0 ? "from-amber-50 to-amber-50/50 dark:from-amber-900/20 dark:to-amber-900/10" : "from-green-50 to-green-50/50 dark:from-green-900/20 dark:to-green-900/10"} rounded-lg p-3 border ${totalReste > 0 ? "border-amber-100 dark:border-amber-800/50" : "border-green-100 dark:border-green-800/50"}`}>
                      <p className={`text-xs font-medium ${totalReste > 0 ? "text-amber-600 dark:text-amber-400" : "text-green-600 dark:text-green-400"} uppercase tracking-wider mb-0.5`}>Reste</p>
                      <p className={`text-base sm:text-lg font-bold ${totalReste > 0 ? "text-amber-700 dark:text-amber-300" : "text-green-700 dark:text-green-300"}`}>{new Intl.NumberFormat("fr-FR", { style: "currency", currency: "XOF", minimumFractionDigits: 0 }).format(totalReste)}</p>
                    </div>
                  </div>
                </div>
              );
            })()}

          <div className="overflow-x-auto">
            <table className="min-w-full tableau-cartes">
              <thead>
                <tr className="border-b border-gray-100 dark:border-gray-700 bg-gray-50/70 dark:bg-gray-700/30">
                  {["Prestataire", "Photo", "Matériel EquiTrack", "Assigné le", "Fin", "Statut", "À payer", "Pénalité", "Payé", "Date paiement", "Reste", "Actions"].map(h => (
                    <th key={h} className="px-4 py-3 text-left text-xs font-semibold text-gray-500 dark:text-gray-400 uppercase tracking-wider whitespace-nowrap">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-50 dark:divide-gray-700/50">
                {filteredAssignments.map((a, idx) => {
                  if (!a) return null;
                  const { paiementFinal, paiementBase, penalite, totalPaye, hasPaiement } = montantsAffectation(a);
                  const reste = Math.max(0, paiementFinal - totalPaye);
                  const detailGroupe = a.prestation_groupee && (
                    <span className="block text-xs font-normal text-gray-500 dark:text-gray-400">
                      Supervision {fmt(a.prestation_groupee.supervision)}<br />+ Prestation {fmt(a.prestation_groupee.montant_prestation)}
                    </span>
                  );
                  // Paiement créé par la vérification matérielle (le paiement de désinstallation ne compte pas)
                  const hasPaiementVerification = !!a.prestation_groupee || (a.paiement ?? []).some((p) => p.type === "INSTALLATION" || p.type === "RENOUVELLEMENT");

                  // Déterminer la date de paiement pour l'affectation : privilégier date_paiement sinon dernière transaction
                  let paiementDate: string | null = a.prestation_groupee?.date_paiement ?? null;
                  if (hasPaiement && !a.prestation_groupee) {
                    // Chercher un paiement avec date_paiement
                    const pWithDate = a.paiement?.find(p => p.date_paiement && p.date_paiement !== null);
                    if (pWithDate) {
                      paiementDate = pWithDate.date_paiement || null;
                    } else {
                      // Prendre la dernière transaction disponible (si fournie par l'API)
                      const txs = a.paiement?.flatMap(p => (p.transactions || [])) || [];
                      // transactions may have date_transaction if API returns it
                      const txWithDate = txs.filter((t: any) => t.date_transaction || t.created_at).sort((x: any, y: any) => new Date(x.date_transaction || x.created_at).getTime() - new Date(y.date_transaction || y.created_at).getTime());
                      if (txWithDate.length > 0) paiementDate = (txWithDate[txWithDate.length - 1].date_transaction ?? txWithDate[txWithDate.length - 1].created_at) ?? null;
                    }
                  }

                  const heures = a.date_creation ? (maintenant - new Date(a.date_creation).getTime()) / (1000 * 60 * 60) : Infinity;
                  const peutDesassigner = heures <= 24 && !a.image_affiche && !hasPaiement && canGererPrestataires;

                  return (
                    <tr key={idx} className={`transition-colors ${a.status === "INACTIF" ? "opacity-50 bg-gray-50/80 dark:bg-gray-800/60" : "hover:bg-gray-50/70 dark:hover:bg-gray-700/20"}`}>
                      <td data-titre className="px-4 py-3">
                        <div className="flex items-center gap-2.5">
                          <div className={`w-8 h-8 rounded-full flex items-center justify-center text-xs font-bold shrink-0 ${a.status === "INACTIF" ? "bg-gray-200 dark:bg-gray-700 text-gray-400" : "bg-[#d61353]/10 text-[#d61353]"}`}>
                            {(a.prestataire?.nom?.[0] ?? "").toUpperCase()}
                          </div>
                          <div>
                            <p className="text-sm font-medium text-gray-900 dark:text-white whitespace-nowrap">
                              <Link href={`/prestataires/${a.prestataire?.id_prestataire}`} className="hover:underline">
                                {a.prestataire?.nom} {a.prestataire?.prenom}
                              </Link>
                            </p>
                            {a.prestataire?.service?.nom && (
                              <p className="text-xs text-gray-400">{a.prestataire.service.nom}</p>
                            )}
                            {!!a.prestataire?.id_utilisateur && a.prestataire.id_utilisateur === campagne.id_superviseur && (
                              <span title="Supervise aussi cette campagne" className="inline-flex items-center px-1.5 py-0.5 mr-1 rounded text-[10px] font-semibold bg-[#d61353]/10 text-[#d61353] mt-0.5">
                                Superviseur
                              </span>
                            )}
                            {a.prestation_groupee && (
                              <span
                                title="Un seul paiement, à régler dans Paiements, onglet Superviseurs"
                                className="inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-semibold bg-blue-50 text-blue-700 dark:bg-blue-900/30 dark:text-blue-300 mt-0.5"
                              >
                                Prestation payée avec la supervision
                              </span>
                            )}
                            {a.status === "INACTIF" && (
                              <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-semibold bg-gray-200 dark:bg-gray-700 text-gray-500 dark:text-gray-400 mt-0.5">
                                Inactif
                              </span>
                            )}
                          </div>
                        </div>
                      </td>

                      <td data-label="Photo" className="px-4 py-3">
                        {a.image_affiche ? (
                          <button type="button" onClick={() => { setLightboxUrl(a.image_affiche!); setLightboxPrestataireId(a.prestataire.id_prestataire); }} className="group relative h-10 w-10 rounded-lg overflow-hidden border border-gray-200 dark:border-gray-600 cursor-zoom-in">
                            <img src={a.image_affiche} alt="Affiche" className="h-full w-full object-cover group-hover:opacity-70 transition" />
                          </button>
                        ) : (
                          <div className="h-10 w-10 rounded-lg bg-gray-100 dark:bg-gray-700 flex items-center justify-center">
                            <ImageIcon className="w-4 h-4 text-gray-300 dark:text-gray-500" />
                          </div>
                        )}
                      </td>

                      <td data-label="Matériel EquiTrack" className="px-4 py-3">
                        <div className="flex flex-wrap items-center gap-1 max-w-[180px] max-md:justify-end">
                          {(a.equipements ?? []).map(eq => (
                            <span
                              key={eq.id_equipement}
                              title={eq.returned_at ? `Retourné le ${new Date(eq.returned_at).toLocaleDateString("fr-FR")}` : "Non retourné"}
                              className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full text-[10px] font-medium ${
                                eq.returned_at
                                  ? "bg-gray-100 text-gray-500 dark:bg-gray-700 dark:text-gray-400"
                                  : "bg-emerald-50 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-400"
                              }`}
                            >
                              <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${eq.returned_at ? "bg-gray-400" : "bg-emerald-500"}`} />
                              {eq.equitrack_equipment_nom}
                            </span>
                          ))}
                          {canGererPrestataires && a.status !== "INACTIF" && (
                            <button
                              type="button"
                              title="Attribuer du matériel EquiTrack"
                              onClick={() => { setSelectedAffectationForEquipement({ id: a.prestataire.id_prestataire, nom: a.prestataire.nom || "", prenom: a.prestataire.prenom || "" }); setIsAssignEquipementModalOpen(true); }}
                              className="p-1 rounded-full bg-sky-50 dark:bg-sky-900/20 text-sky-600 dark:text-sky-400 hover:bg-sky-100 dark:hover:bg-sky-900/40 transition"
                            >
                              <PackagePlus className="w-3 h-3" />
                            </button>
                          )}
                        </div>
                      </td>

                      <td data-label="Assigné le" className="px-4 py-3 text-xs text-gray-500 dark:text-gray-400 whitespace-nowrap">
                        {a.date_creation ? new Date(a.date_creation).toLocaleDateString("fr-FR") : "—"}
                      </td>
                      <td data-label="Fin" className="px-4 py-3 text-xs text-gray-500 dark:text-gray-400 whitespace-nowrap">
                        {a.date_fin ? new Date(a.date_fin).toLocaleDateString("fr-FR") : "—"}
                      </td>
                      <td data-label="Statut" className="px-4 py-3">
                        {canGererPrestataires ? (
                          <select
                            value={a.status ?? ""}
                            disabled={updatingStatusId === a.prestataire.id_prestataire}
                            onClick={e => e.stopPropagation()}
                            onChange={e => handleStatusChange(a.prestataire.id_prestataire, e.target.value)}
                            title="Modifier le statut de cette affectation"
                            className={`text-xs font-medium rounded-full px-2 py-1 border-0 cursor-pointer focus:outline-none focus:ring-2 focus:ring-[#d61353]/40 disabled:opacity-50 disabled:cursor-wait ${
                              a.status === "ACTIF"
                                ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-400 ring-1 ring-emerald-200 dark:ring-emerald-800"
                                : a.status === "INACTIF"
                                ? "bg-gray-100 text-gray-500 dark:bg-gray-700 dark:text-gray-400 ring-1 ring-gray-200 dark:ring-gray-600"
                                : a.status === "TERMINE"
                                ? "bg-blue-50 text-blue-700 dark:bg-blue-900/30 dark:text-blue-400 ring-1 ring-blue-200 dark:ring-blue-800"
                                : a.status === "ANNULE"
                                ? "bg-red-50 text-red-600 dark:bg-red-900/30 dark:text-red-400 ring-1 ring-red-200 dark:ring-red-800"
                                : "bg-gray-100 dark:bg-gray-700 text-gray-600 dark:text-gray-300"
                            }`}
                          >
                            <option value="ACTIF">Actif</option>
                            <option value="INACTIF">Inactif</option>
                            <option value="TERMINE">Terminé</option>
                            <option value="ANNULE">Annulé</option>
                          </select>
                        ) : a.status ? (
                          <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium ${
                            a.status === "ACTIF"
                              ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-400 ring-1 ring-emerald-200 dark:ring-emerald-800"
                              : a.status === "INACTIF"
                              ? "bg-gray-100 text-gray-500 dark:bg-gray-700 dark:text-gray-400 ring-1 ring-gray-200 dark:ring-gray-600"
                              : "bg-gray-100 dark:bg-gray-700 text-gray-600 dark:text-gray-300"
                          }`}>
                            {a.status === "ACTIF" ? "Actif" : a.status === "INACTIF" ? "Inactif" : a.status}
                          </span>
                        ) : <span className="text-xs text-gray-300">—</span>}
                      </td>
                      {/* Colonnes de paiement : ordinateur seulement ; sur téléphone, regroupées dans « Paiement » ci-dessous */}
                      <td data-label="À payer" data-masque-mobile className="px-4 py-3 text-sm font-semibold text-gray-800 dark:text-gray-100 whitespace-nowrap">{hasPaiement ? fmt(paiementBase) : "—"}{detailGroupe}</td>
                      <td data-label="Pénalité" data-masque-mobile className="px-4 py-3 text-sm text-red-500 whitespace-nowrap">{hasPaiement ? `-${fmt(penalite)}` : "—"}</td>
                      <td data-label="Payé" data-masque-mobile className="px-4 py-3 text-sm font-medium text-blue-600 dark:text-blue-400 whitespace-nowrap">{hasPaiement ? fmt(totalPaye) : "—"}</td>
                      <td data-label="Date paiement" data-masque-mobile className="px-4 py-3 text-sm text-gray-500 dark:text-gray-400 whitespace-nowrap">{paiementDate ? new Date(paiementDate).toLocaleDateString("fr-FR") : "—"}</td>
                      <td data-label="Reste" data-masque-mobile className="px-4 py-3 text-sm font-bold whitespace-nowrap">
                        {hasPaiement ? (
                          <span className={reste > 0 ? "text-[#d61353]" : "text-emerald-600"}>{fmt(reste)}</span>
                        ) : "—"}
                      </td>

                      {/* Téléphone : paiement replié, résumé visible (reste à payer, soldé ou rien) */}
                      <td className="md:hidden">
                        <details className="group border-t border-gray-100 dark:border-gray-700">
                          <summary className="min-h-11 flex items-center justify-between gap-2 cursor-pointer list-none [&::-webkit-details-marker]:hidden">
                            <span className="flex items-center gap-1.5 text-sm font-medium text-gray-700 dark:text-gray-200">
                              <ChevronDown className="w-4 h-4 text-gray-400 transition-transform group-open:rotate-180" />
                              Paiement
                            </span>
                            {!hasPaiement ? (
                              <span className="text-sm text-gray-400">—</span>
                            ) : reste > 0 ? (
                              <span className="text-sm font-bold text-[#d61353]">Reste {fmt(reste)}</span>
                            ) : (
                              <span className="text-sm font-bold text-emerald-600">Soldé</span>
                            )}
                          </summary>
                          <dl className="pb-2 space-y-1.5 text-sm">
                            <div className="flex justify-between gap-3"><dt className="text-gray-500 dark:text-gray-400">À payer</dt><dd className="font-semibold text-right text-gray-800 dark:text-gray-100">{hasPaiement ? fmt(paiementBase) : "—"}{detailGroupe}</dd></div>
                            <div className="flex justify-between gap-3"><dt className="text-gray-500 dark:text-gray-400">Pénalité</dt><dd className="text-red-500">{hasPaiement ? `-${fmt(penalite)}` : "—"}</dd></div>
                            <div className="flex justify-between gap-3"><dt className="text-gray-500 dark:text-gray-400">Payé</dt><dd className="font-medium text-blue-600 dark:text-blue-400">{hasPaiement ? fmt(totalPaye) : "—"}</dd></div>
                            <div className="flex justify-between gap-3"><dt className="text-gray-500 dark:text-gray-400">Date paiement</dt><dd className="text-gray-500 dark:text-gray-400">{paiementDate ? new Date(paiementDate).toLocaleDateString("fr-FR") : "—"}</dd></div>
                            <div className="flex justify-between gap-3"><dt className="text-gray-500 dark:text-gray-400">Reste</dt><dd className="font-bold">{hasPaiement ? <span className={reste > 0 ? "text-[#d61353]" : "text-emerald-600"}>{fmt(reste)}</span> : "—"}</dd></div>
                          </dl>
                        </details>
                      </td>

                      <td data-actions className="px-4 py-3">
                        <div className="flex items-center gap-1.5">
                          {/* Actions masquées pour les prestataires inactifs sauf voir profil */}
                          {a.status !== "INACTIF" && canGererPrestataires && !a.image_affiche && (
                            <button
                              title="Ajouter photo"
                              onClick={() => { setSelectedPrestataireForPhoto({ id: a.prestataire.id_prestataire, photo_url: a.image_affiche || null }); setIsPhotoModalOpen(true); }}
                              className="p-1.5 rounded-lg bg-sky-50 dark:bg-sky-900/20 text-sky-600 dark:text-sky-400 hover:bg-sky-100 dark:hover:bg-sky-900/40 transition"
                            >
                              <Camera className="w-3.5 h-3.5" />
                            </button>
                          )}
                          {a.status !== "INACTIF" && canVerifierMateriel && !hasPaiementVerification && (
                            <button
                              title="Vérification matériel"
                              onClick={() => { setSelectedPrestataireForMateriel({ id: a.prestataire.id_prestataire, nom: a.prestataire.nom || "", prenom: a.prestataire.prenom || "" }); setIsMaterielCaseModalOpen(true); }}
                              className="p-1.5 rounded-lg bg-amber-50 dark:bg-amber-900/20 text-amber-600 dark:text-amber-400 hover:bg-amber-100 dark:hover:bg-amber-900/40 transition"
                            >
                              <ClipboardList className="w-3.5 h-3.5" />
                            </button>
                          )}
                          <button title="Voir vérifications matérielles" aria-label="Voir vérifications matérielles" onClick={() => { setSelectedPrestataireIdForMateriels(a.prestataire.id_prestataire); setIsPrestataireMaterielsModalOpen(true); }} className="p-1.5 rounded-lg bg-emerald-50 dark:bg-emerald-900/20 text-emerald-600 dark:text-emerald-400 hover:bg-emerald-100 dark:hover:bg-emerald-900/40 transition">
                            <CircleCheckBig className="w-3.5 h-3.5" />
                          </button>
                          {/* Bouton désinstallation — visible si campagne TERMINEE et pas encore désinstallé et ACTIF */}
                          {/* Small cross-button to trigger désinstallation (explicit) - visible to writers when assignment is active */}
                                                    {a.status !== "INACTIF" && canDesinstaller && !a.date_desinstallation && (
                                                      <button
                                                        title="Désinstaller"
                                                        onClick={() => {
                                                          setSelectedPrestataireForDesinstall({
                                                            id: a.prestataire.id_prestataire,
                                                            nom: a.prestataire.nom || "",
                                                            prenom: a.prestataire.prenom || "",
                                                          });
                                                          setIsDesinstallModalOpen(true);
                                                        }}
                                                        className="p-1.5 rounded-lg bg-red-50 dark:bg-red-900/20 text-red-600 dark:text-red-400 hover:bg-red-100 dark:hover:bg-red-900/40 transition"
                                                      >
                                                        <X className="w-3.5 h-3.5" />
                                                      </button>
                                                    )}

                                                    {/* If campaign is finished we keep the package open CTA as well for clarity (keeps previous behaviour) */}
                                                    {campagne.status === "TERMINEE" && canDesinstaller && !a.date_desinstallation && a.status !== "INACTIF" && (
                                                      <button
                                                        title="Désinstaller (via fin de campagne)"
                                                        onClick={() => {
                                                          setSelectedPrestataireForDesinstall({
                                                            id: a.prestataire.id_prestataire,
                                                            nom: a.prestataire.nom || "",
                                                            prenom: a.prestataire.prenom || "",
                                                          });
                                                          setIsDesinstallModalOpen(true);
                                                        }}
                                                        className="p-1.5 rounded-lg bg-orange-50 dark:bg-orange-900/20 text-orange-600 dark:text-orange-400 hover:bg-orange-100 dark:hover:bg-orange-900/40 transition"
                                                      >
                                                        <PackageOpen className="w-3.5 h-3.5" />
                                                      </button>
                                                    )}
                          {/* Badge si déjà désinstallé */}
                          {a.date_desinstallation && (
                            <span title={`Désinstallé le ${new Date(a.date_desinstallation).toLocaleDateString("fr-FR")}`}
                              className="p-1.5 rounded-lg bg-emerald-50 dark:bg-emerald-900/20 text-emerald-600 dark:text-emerald-400">
                              <CheckCircle className="w-3.5 h-3.5" />
                            </span>
                          )}
                          {peutDesassigner && (
                            <button
                              title="Désassigner"
                              onClick={() => { setSelectedPrestataireToUnassign({ id: a.prestataire.id_prestataire, nom: a.prestataire.nom || "", prenom: a.prestataire.prenom || "" }); setIsUnassignModalOpen(true); }}
                              className="p-1.5 rounded-lg bg-red-50 dark:bg-red-900/20 text-red-500 dark:text-red-400 hover:bg-red-100 dark:hover:bg-red-900/40 transition"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
         </>
        ) : (
         <div className="flex flex-col items-center justify-center py-10 gap-2">
           <Users className="w-8 h-8 text-gray-200 dark:text-gray-600" />
           <p className="text-sm text-gray-400">Aucun prestataire assigné</p>
         </div>
        )}
      </SectionRepliable>

      {/* Modal Upload Fichier */}
      {isUploadDialogOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 max-sm:items-end max-sm:p-0">
          <div className="fixed inset-0 bg-black/50 backdrop-blur-sm" onClick={closeUploadDialog} />
          <div className="relative z-10 w-full max-w-sm bg-white dark:bg-gray-800 rounded-2xl shadow-2xl overflow-hidden max-sm:w-full max-sm:rounded-b-none max-sm:max-h-[92dvh] max-sm:overflow-y-auto max-sm:border-b-[length:env(safe-area-inset-bottom)] max-sm:border-b-transparent max-sm:animate-in max-sm:slide-in-from-bottom max-sm:duration-200">
            <div className="flex items-center justify-between px-5 py-4 border-b border-gray-100 dark:border-gray-700">
              <div className="flex items-center gap-3">
                <div className="w-8 h-8 rounded-xl bg-violet-50 dark:bg-violet-900/20 flex items-center justify-center">
                  <Upload className="w-4 h-4 text-violet-600" />
                </div>
                <h2 className="text-base font-bold text-gray-900 dark:text-white">Ajouter un fichier</h2>
              </div>
              <button onClick={closeUploadDialog} className="w-8 h-8 flex items-center justify-center rounded-lg text-gray-400 hover:bg-gray-100 dark:hover:bg-gray-700 transition max-sm:min-w-11 max-sm:min-h-11 max-sm:inline-flex max-sm:items-center max-sm:justify-center">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="px-5 py-5 space-y-4">
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-gray-600 dark:text-gray-300">Type de fichier</label>
                <Select onValueChange={setFileType} value={fileType}>
                  <SelectTrigger className="h-9 text-sm">
                    <SelectValue placeholder="Sélectionner un type" />
                  </SelectTrigger>
                  <SelectContent>
                    {fileTypes.map(t => <SelectItem key={t} value={t}>{FILE_TYPE_LABELS[t] ?? t}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
              {fileType === "AUTRE" && (
                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-gray-600 dark:text-gray-300">Préciser le type</label>
                  <input type="text" value={fileTypeAutre} onChange={e => setFileTypeAutre(e.target.value)} maxLength={60}
                    placeholder="Ex. Bon de commande"
                    className="w-full h-9 px-3 text-sm border border-gray-200 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-700 text-gray-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-violet-500/30"
                  />
                </div>
              )}
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-gray-600 dark:text-gray-300">Fichier (10 Mo max)</label>
                <input type="file" onChange={e => setFileUpload(e.target.files?.[0] || null)}
                  className="w-full text-sm text-gray-600 dark:text-gray-300 border border-gray-200 dark:border-gray-600 rounded-lg px-3 py-2 bg-gray-50 dark:bg-gray-700 file:mr-3 file:py-1 file:px-3 file:rounded-md file:border-0 file:text-xs file:font-medium file:bg-[#d61353]/10 file:text-[#d61353] hover:file:bg-[#d61353]/20"
                />
              </div>
            </div>
            <div className="flex items-center justify-end gap-3 px-5 py-4 border-t border-gray-100 dark:border-gray-700 bg-gray-50/50 dark:bg-gray-800/50">
              <button onClick={closeUploadDialog} className="px-4 h-9 rounded-lg text-sm font-medium text-gray-600 dark:text-gray-300 bg-white dark:bg-gray-700 border border-gray-200 dark:border-gray-600 hover:bg-gray-50 dark:hover:bg-gray-600 transition max-sm:h-11 max-sm:flex-1">
                Annuler
              </button>
              <button onClick={handleFileUpload} disabled={!fileUpload || !fileType || (fileType === "AUTRE" && !fileTypeAutre.trim()) || isUploading} className="px-5 h-9 bg-violet-600 hover:bg-violet-700 disabled:opacity-50 disabled:cursor-not-allowed text-white text-sm font-semibold rounded-lg shadow-sm transition max-sm:h-11 max-sm:flex-1">
                {isUploading ? "Envoi…" : "Uploader"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal Assigner Prestataire */}
      {isAssignDialogOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 max-sm:items-end max-sm:p-0">
          <div className="fixed inset-0 bg-black/50 backdrop-blur-sm" onClick={() => { setIsAssignDialogOpen(false); setSelectedPrestataires([]); }} />
          <div className="relative z-10 w-full max-w-2xl bg-white dark:bg-gray-800 rounded-2xl shadow-2xl flex flex-col max-h-[90vh] overflow-hidden max-sm:w-full max-sm:rounded-b-none max-sm:max-h-[92dvh] max-sm:border-b-[length:env(safe-area-inset-bottom)] max-sm:border-b-transparent max-sm:animate-in max-sm:slide-in-from-bottom max-sm:duration-200">
            <QuickAddPrestataireModal isOpen={isQuickAddOpen} onClose={() => setIsQuickAddOpen(false)} onSuccess={handleQuickAddSuccess} defaultServiceId={campagne.service?.id_service} defaultServiceName={campagne.service?.nom} />
            {/* Header */}
            <div className="flex items-center justify-between px-5 py-4 border-b border-gray-100 dark:border-gray-700 shrink-0">
              <div className="flex items-center gap-3">
                <div className="w-8 h-8 rounded-xl bg-[#d61353]/10 flex items-center justify-center">
                  <Users className="w-4 h-4 text-[#d61353]" />
                </div>
                <h2 className="text-base font-bold text-gray-900 dark:text-white">Assigner un prestataire</h2>
              </div>
              <div className="flex items-center gap-2">
                <button onClick={() => setIsQuickAddOpen(true)} className="flex items-center gap-1.5 px-3 h-8 bg-gray-100 dark:bg-gray-700 hover:bg-gray-200 dark:hover:bg-gray-600 text-gray-700 dark:text-gray-300 rounded-lg text-xs font-medium transition max-sm:min-w-11 max-sm:min-h-11 max-sm:inline-flex max-sm:items-center max-sm:justify-center">
                  <PlusCircle className="w-3.5 h-3.5" /> Nouveau
                </button>
                <button onClick={() => { setIsAssignDialogOpen(false); setSelectedPrestataires([]); }} className="w-8 h-8 flex items-center justify-center rounded-lg text-gray-400 hover:bg-gray-100 dark:hover:bg-gray-700 transition">
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>
            {/* Search */}
            <div className="px-5 pt-4 shrink-0">
              <div className="relative">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
                <input type="text" value={searchQuery} onChange={e => setSearchQuery(e.target.value)} placeholder="Rechercher par nom, service, plaque..." className="w-full pl-9 pr-3 h-9 text-sm rounded-lg border border-gray-200 dark:border-gray-600 bg-gray-50 dark:bg-gray-700 text-gray-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#d61353]/30" />
              </div>
              {selectedPrestataires.length > 0 && (
                <p className="text-xs text-[#d61353] font-medium mt-2">{selectedPrestataires.length} sélectionné(s)</p>
              )}
            </div>
            {/* List */}
            <div className="flex-1 overflow-y-auto px-5 py-4 space-y-2 min-h-0">
              {prestataires.length === 0 ? (
                <div className="flex flex-col items-center justify-center py-10 gap-2">
                  <Users className="w-8 h-8 text-gray-200 dark:text-gray-600" />
                  <p className="text-sm text-gray-400">Aucun prestataire disponible</p>
                </div>
              ) : filteredPrestataires.length === 0 ? (
                <p className="text-center text-sm text-gray-400 py-6">Aucun résultat pour &ldquo;{searchQuery}&rdquo;</p>
              ) : (
                filteredPrestataires.map(p => renderPrestataireAssignable(p))
              )}

              {/* Prestataires d'autres services de la même famille */}
              {peutAjouterServicePrestataire && (
              <div className="pt-3">
                <button
                  type="button"
                  onClick={() => {
                    const ouvrir = !showCompatibles;
                    setShowCompatibles(ouvrir);
                    if (ouvrir && prestatairesCompatibles === null) fetchPrestatairesCompatibles();
                  }}
                  className="text-xs font-medium text-[#d61353] hover:underline"
                >
                  {showCompatibles ? "Masquer" : "Afficher"} les prestataires compatibles d&apos;autres services
                </button>
                {showCompatibles && (
                  <div className="mt-2 space-y-2">
                    <p className="text-xs text-gray-400">
                      Prestataires de la même famille de services qui n&apos;ont pas encore « {campagne.service?.nom} ».
                      S&apos;ils sont assignés, ce service est ajouté à leur fiche en service secondaire.
                    </p>
                    {prestatairesCompatibles === null ? (
                      <p className="text-xs text-gray-400">Chargement…</p>
                    ) : filteredCompatibles.length === 0 ? (
                      <p className="text-xs text-gray-400">Aucun prestataire compatible.</p>
                    ) : (
                      filteredCompatibles.map(p => renderPrestataireAssignable(p, true))
                    )}
                  </div>
                )}
              </div>
              )}
            </div>
            {/* Footer */}
            <div className="flex items-center justify-end gap-3 px-5 py-4 border-t border-gray-100 dark:border-gray-700 bg-gray-50/50 dark:bg-gray-800/50 shrink-0">
              <button onClick={() => { setIsAssignDialogOpen(false); setSelectedPrestataires([]); }} className="px-4 h-9 rounded-lg text-sm font-medium text-gray-600 dark:text-gray-300 bg-white dark:bg-gray-700 border border-gray-200 dark:border-gray-600 hover:bg-gray-50 transition max-sm:h-11 max-sm:flex-1">
                Annuler
              </button>
              <button onClick={handleAssignClick} disabled={selectedPrestataires.length === 0 || isAssigning} className="px-5 h-9 bg-[#d61353] hover:bg-[#b01044] disabled:opacity-50 disabled:cursor-not-allowed text-white text-sm font-semibold rounded-lg shadow-sm transition flex items-center gap-2 max-sm:h-11 max-sm:flex-1">
                {isAssigning && <span className="w-4 h-4 border-2 border-white/40 border-t-white rounded-full animate-spin" />}
                {isAssigning ? "Assignation..." : `Assigner${selectedPrestataires.length > 0 ? ` (${selectedPrestataires.length})` : ""}`}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Champs obligatoires manquants pour le service de la campagne */}
      {aCompleterChamps && campagne.service?.id_service && (
        <CompleterChampsPrestataireModal
          key={aCompleterChamps.prestataire.id_prestataire}
          prestataire={aCompleterChamps.prestataire}
          idService={campagne.service.id_service}
          nomService={campagne.service.nom ?? ""}
          champs={aCompleterChamps.champs}
          onClose={() => setACompleterChamps(null)}
          onComplete={() => { setACompleterChamps(null); performAssign(); }}
        />
      )}

      {/* Avertissement : incident(s) grave(s) signalé(s) sur un prestataire sélectionné */}
      {graveWarningList && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center p-4 max-sm:items-end max-sm:p-0">
          <div className="fixed inset-0 bg-black/50 backdrop-blur-sm" onClick={() => setGraveWarningList(null)} />
          <div className="relative z-10 w-full max-w-md bg-white dark:bg-gray-800 rounded-2xl shadow-2xl p-5 space-y-4 max-sm:w-full max-sm:rounded-b-none max-sm:max-h-[92dvh] max-sm:overflow-y-auto max-sm:border-b-[length:env(safe-area-inset-bottom)] max-sm:border-b-transparent max-sm:animate-in max-sm:slide-in-from-bottom max-sm:duration-200">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-full bg-red-50 dark:bg-red-900/30 flex items-center justify-center shrink-0">
                <AlertTriangle className="w-5 h-5 text-red-500" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-gray-900 dark:text-white">Incident grave signalé</h3>
                <p className="text-xs text-gray-400">Vérifiez avant de confirmer l&apos;affectation</p>
              </div>
            </div>
            <div className="space-y-3 max-h-64 overflow-y-auto">
              {graveWarningList.map(p => {
                const inc = p.incidents?.[0];
                return (
                  <div key={p.id_prestataire} className="rounded-xl border border-red-100 dark:border-red-900/40 bg-red-50/50 dark:bg-red-900/10 p-3">
                    <p className="text-sm font-semibold text-gray-900 dark:text-white">{p.nom} {p.prenom}</p>
                    {inc && (
                      <>
                        <div className="flex items-center gap-2 mt-1.5">
                          <GraviteBadge gravite="GRAVE" />
                          <span className="text-xs text-gray-400">{inc.type_incident.nom} · {new Date(inc.date_incident).toLocaleDateString("fr-FR")}</span>
                        </div>
                        <p className="text-xs text-gray-500 dark:text-gray-400 mt-1.5 line-clamp-2">{inc.commentaire}</p>
                      </>
                    )}
                  </div>
                );
              })}
            </div>
            <div className="flex items-center justify-end gap-2 pt-1">
              <button onClick={() => setGraveWarningList(null)} className="px-4 h-9 rounded-lg text-sm font-medium text-gray-600 dark:text-gray-300 bg-white dark:bg-gray-700 border border-gray-200 dark:border-gray-600 hover:bg-gray-50 transition max-sm:min-h-11 max-sm:flex-1">
                Annuler
              </button>
              <button onClick={performAssign} disabled={isAssigning} className="px-4 h-9 rounded-lg text-sm font-semibold text-white bg-red-600 hover:bg-red-700 disabled:opacity-50 transition flex items-center gap-2 max-sm:min-h-11 max-sm:flex-1">
                {isAssigning && <span className="w-4 h-4 border-2 border-white/40 border-t-white rounded-full animate-spin" />}
                Assigner quand même
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Lightbox */}
      {lightboxUrl && (
        <div className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/85 backdrop-blur-sm" onClick={() => { setLightboxUrl(null); setLightboxPrestataireId(null); }}>
          {canGererPrestataires && lightboxPrestataireId && (
            <button
              type="button"
              onClick={e => {
                e.stopPropagation();
                setSelectedPrestataireForPhoto({ id: lightboxPrestataireId, photo_url: lightboxUrl });
                setIsPhotoModalOpen(true);
                setLightboxUrl(null);
                setLightboxPrestataireId(null);
              }}
              className="absolute top-4 left-4 flex items-center gap-2 px-3 h-10 rounded-full bg-white/10 text-white text-sm font-medium hover:bg-white/20 transition"
              title="Remplacer cette photo (en cas d'erreur d'assignation)"
            >
              <Camera className="w-4 h-4" />
              Remplacer la photo
            </button>
          )}
          <button onClick={() => { setLightboxUrl(null); setLightboxPrestataireId(null); }} className="absolute top-4 right-4 w-10 h-10 flex items-center justify-center rounded-full bg-white/10 text-white hover:bg-white/20 transition">
            <X className="w-5 h-5" />
          </button>
          <div className="relative max-w-[90vw] max-h-[90vh]" onClick={e => e.stopPropagation()}>
            <img src={lightboxUrl} alt="Aperçu" className="max-w-full max-h-[90vh] rounded-xl shadow-2xl object-contain" />
          </div>
        </div>
      )}

      {/* Modaux */}
      {selectedPrestataireForMateriel && (
        <AddMaterielCaseModal
          isOpen={isMaterielCaseModalOpen}
          onClose={() => { setIsMaterielCaseModalOpen(false); setSelectedPrestataireForMateriel(null); }}
          prestataireId={selectedPrestataireForMateriel.id}
          idService={campagne?.service?.id_service}
          affectations={[{ campagne: { id_campagne: campagne?.id_campagne || "", nom_campagne: campagne?.nom_campagne || "" } }]}
          onIncidentAdded={() => { fetchCampagne(); toast.success("Vérification enregistrée"); }}
        />
      )}

      {/* Prestataire materiels viewer modal */}
      {isPrestataireMaterielsModalOpen && selectedPrestataireIdForMateriels && (
        <PrestataireMaterielsModal
          isOpen={isPrestataireMaterielsModalOpen}
          prestataireId={selectedPrestataireIdForMateriels}
          onClose={() => { setIsPrestataireMaterielsModalOpen(false); setSelectedPrestataireIdForMateriels(null); }}
          campagneId={id}
          peutSupprimer={canSupprimerVerification}
          onChange={fetchCampagne}
        />
      )}

      {selectedPrestataireForPhoto && (
        <UpdateCampaignPhotoModal
          isOpen={isPhotoModalOpen}
          onClose={() => setIsPhotoModalOpen(false)}
          campagneId={id}
          prestataireId={selectedPrestataireForPhoto.id}
          initialPhotoUrl={selectedPrestataireForPhoto.photo_url}
          onPhotoUpdated={() => { fetchCampagne(); toast.success("Photo mise à jour"); }}
        />
      )}

      {aInstaller && aInstaller.liste[aInstaller.rang] && (
        <InstallationApresAffectation
          key={aInstaller.liste[aInstaller.rang].id_prestataire}
          campagneId={id}
          prestataire={aInstaller.liste[aInstaller.rang]}
          position={aInstaller.rang + 1}
          total={aInstaller.liste.length}
          avecPhoto={canGererPrestataires}
          avecVerification={canVerifierMateriel}
          onPlusTard={() => setAInstaller(f => f && f.rang + 1 < f.liste.length ? { ...f, rang: f.rang + 1 } : null)}
          onEnregistre={() => {
            fetchCampagne();
            setAInstaller(f => f && f.rang + 1 < f.liste.length ? { ...f, rang: f.rang + 1 } : null);
          }}
          onFermer={() => setAInstaller(null)}
        />
      )}

      {selectedAffectationForEquipement && (
        <AssignEquitrackEquipementModal
          isOpen={isAssignEquipementModalOpen}
          onClose={() => { setIsAssignEquipementModalOpen(false); setSelectedAffectationForEquipement(null); }}
          campagneId={id}
          prestataireId={selectedAffectationForEquipement.id}
          prestataireNom={`${selectedAffectationForEquipement.nom} ${selectedAffectationForEquipement.prenom}`.trim()}
          onAssigned={() => { fetchCampagne(); toast.success("Matériel attribué"); }}
        />
      )}

      <UnassignPrestataireModal
        isOpen={isUnassignModalOpen}
        onClose={() => { setIsUnassignModalOpen(false); setSelectedPrestataireToUnassign(null); }}
        prestataire={selectedPrestataireToUnassign}
        onUnassigned={() => { setIsUnassignModalOpen(false); setSelectedPrestataireToUnassign(null); fetchCampagne(); }}
        onUnassign={async (prestataireId) => {
          const res = await apiClient(`/api/campagnes/${id}/prestataires/${prestataireId}`, { method: "DELETE" });
          const data = await res.json();
          if (!res.ok) throw new Error(data.error || "Erreur lors de la désassignation");
          toast.success("Prestataire désassigné");
        }}
      />

      {/* Modal désinstallation depuis la page détail */}
      {selectedPrestataireForDesinstall && (
        <EndAssignmentModal
          isOpen={isDesinstallModalOpen}
          onClose={() => { setIsDesinstallModalOpen(false); setSelectedPrestataireForDesinstall(null); }}
          onSuccess={() => { fetchCampagne(); }}
          campagneId={id}
          prestataireId={selectedPrestataireForDesinstall.id}
          prestataireName={`${selectedPrestataireForDesinstall.prenom} ${selectedPrestataireForDesinstall.nom}`}
        />
      )}

      {isRenewModalOpen && campagne && (
        <RenewCampaignModal
          isOpen={isRenewModalOpen}
          onClose={() => setIsRenewModalOpen(false)}
          campagneId={campagne.id_campagne}
          nomCampagne={campagne.nom_campagne || ""}
          prochainRenouvellementLabel={campagne.prochain_renouvellement_label || null}
          prestataires={campagne.affectations?.map(a => ({
            id_prestataire: a.prestataire.id_prestataire,
            nom: a.prestataire.nom || "",
            prenom: a.prestataire.prenom || "",
            contact: a.prestataire.contact || "",
            disponible: true,
          })) || []}
        />
      )}

      {isEditModalOpen && campagne && (
        <EditCampagneModal
          isOpen={isEditModalOpen}
          campagne={campagne as any}
          onClose={() => setIsEditModalOpen(false)}
          onEditCampagne={() => { setIsEditModalOpen(false); fetchCampagne(); }}
        />
      )}
    </div>
   </>
  );
}
