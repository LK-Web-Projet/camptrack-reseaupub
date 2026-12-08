"use client"

import {
  ArrowLeft, Users, User, Phone, Briefcase, Car, Palette, Fingerprint,
  ShieldCheck, Wrench, Calendar, Hash, AlertTriangle, FileText, Star,
  TrendingUp, Camera, Image as ImageIcon, CheckCircle, XCircle, X, Eye, Plus,
} from "lucide-react"
import Link from "next/link"
import { useState, useEffect, useCallback } from "react"
import { useAuth } from "@/app/context/AuthContext"
import { ouvrirFichierSigne } from "@/components/shared/ouvrirFichierSigne"
import { toast } from "react-toastify"
import AddMaterielCaseModal from "./AddMaterielCaseModal"
import AddIncidentModal from "./AddIncidentModal"
import DeletePhotoModal from "./DeletePhotoModal"
import QuickAddPhotoModal from "./QuickAddPhotoModal"
import QuickAddFileModal from "./QuickAddFileModal"
import DownloadHistoryButton from "./DownloadHistoryButton"
import PrestatairesBreadcrumb from "./PrestatairesBreadcrumb"
import GraviteBadge, { type GraviteIncident } from "./GraviteBadge"
import BadgeExpiration, { statutExpiration } from "./BadgeExpiration"
import { estReponseRepetee, fusionnerChamps, type ChampFusionne } from "@/lib/business/reglesServicesPrestataire"
import type { ServiceChampPrestataire } from "@/components/services/ServiceChampPrestataireFormModal"

interface Service { id_service: string; nom: string; code?: string; famille?: string; description?: string; necessite_vehicule?: boolean }
interface Affectation {
  campagne: { id_campagne: string; nom_campagne: string; date_debut: string; date_fin: string; status: string; service?: { id_service: string; nom: string } }
  date_creation: string; status?: string; image_affiche?: string | null
}
interface Dommage {
  id_materiels_case: string; etat: string; description: string; montant_penalite: number;
  penalite_appliquer: boolean; date_creation: string; photo_url?: string | null; preuve_media?: string | null;
  campagne?: { nom_campagne: string }
}
interface IncidentPhoto { id_photo: string; url: string; created_at: string }
interface Incident {
  id_incident: string; id_prestataire: string; date_incident: string; commentaire: string; created_at: string;
  gravite: GraviteIncident;
  type_incident: { id_type_incident: string; nom: string; description?: string }; photos: IncidentPhoto[]
}
interface PrestatairePhoto { id_photo: string; url: string }
interface PrestataireFichier { id_fichier: string; url: string; nom: string; type?: string; date_expiration?: string | null }
interface Prestataire {
  id_prestataire: string; nom: string; prenom: string; contact: string; disponible: boolean;
  type_panneau?: string | null; couleur?: string | null; marque?: string | null; modele?: string | null;
  plaque?: string | null; id_verification?: string | null; contrat_valide?: boolean | null;
  equipe_gps?: boolean | null; etat_vehicule?: number | null; score?: number | null;
  numero_momo?: string | null; nom_compte_momo?: string | null;
  donnees?: Record<string, unknown> | null;
  service?: Service; created_at?: string; updated_at?: string;
  services_secondaires?: { service: Service }[];
  affectations?: Affectation[]; dommages?: Dommage[]; incidents?: Incident[];
  photos?: PrestatairePhoto[]; fichiers?: PrestataireFichier[];
  _count?: { affectations: number; dommages: number; incidents: number }
}

const STATUS_CONFIG: Record<string, { label: string; className: string }> = {
  EN_COURS:  { label: "En cours",  className: "bg-blue-50 text-blue-700 dark:bg-blue-900/30 dark:text-blue-400 ring-1 ring-blue-200 dark:ring-blue-800" },
  TERMINEE:  { label: "Terminée",  className: "bg-emerald-50 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-400 ring-1 ring-emerald-200 dark:ring-emerald-800" },
  PLANIFIEE: { label: "Planifiée", className: "bg-amber-50 text-amber-700 dark:bg-amber-900/30 dark:text-amber-400 ring-1 ring-amber-200 dark:ring-amber-800" },
  ANNULEE:   { label: "Annulée",   className: "bg-red-50 text-red-600 dark:bg-red-900/30 dark:text-red-400 ring-1 ring-red-200 dark:ring-red-800" },
}

const ETAT_CONFIG: Record<string, { label: string; className: string }> = {
  BON:     { label: "Bon",    className: "bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200 dark:bg-emerald-900/30 dark:text-emerald-400 dark:ring-emerald-800" },
  MOYEN:   { label: "Moyen", className: "bg-amber-50 text-amber-700 ring-1 ring-amber-200 dark:bg-amber-900/30 dark:text-amber-400 dark:ring-amber-800" },
  MAUVAIS: { label: "Mauvais", className: "bg-red-50 text-red-600 ring-1 ring-red-200 dark:bg-red-900/30 dark:text-red-400 dark:ring-red-800" },
}

const InfoRow = ({ icon, label, value }: { icon: React.ReactNode; label: string; value: React.ReactNode }) => (
  <div className="flex items-start gap-3 py-2.5 border-b border-gray-50 dark:border-gray-700/50 last:border-0">
    <div className="w-7 h-7 rounded-lg bg-gray-100 dark:bg-gray-700 flex items-center justify-center shrink-0 mt-0.5 text-gray-500 dark:text-gray-400">{icon}</div>
    <div className="min-w-0">
      <p className="text-[11px] font-medium text-gray-400 dark:text-gray-500 uppercase tracking-wider">{label}</p>
      <div className="text-sm font-semibold text-gray-800 dark:text-gray-100 mt-0.5">{value || "—"}</div>
    </div>
  </div>
)

export default function DetailPrestataire({ id }: { id: string }) {
  const { apiClient, hasPermission } = useAuth()
  const canWrite = hasPermission("prestataires.ecriture")
  // Même droit que POST /api/materiels-cases (un superviseur reste limité à ses campagnes côté API)
  const canVerifierMateriel = hasPermission("materiels_cases.ecriture")
  // EQUIPE a accès en lecture seule à la fiche prestataire, mais peut déclarer un incident
  const canAddIncident = hasPermission("incidents.ecriture")
  const [prestataire, setPrestataire] = useState<Prestataire | null>(null)
  const [incidents, setIncidents] = useState<Incident[]>([])
  const [champsPrestataire, setChampsPrestataire] = useState<ServiceChampPrestataire[]>([])
  // Champs communs à plusieurs services réunis, pour n'afficher leur réponse qu'une fois
  const [champsReunis, setChampsReunis] = useState<ChampFusionne<ServiceChampPrestataire>[]>([])
  const [loading, setLoading] = useState(true)
  const [isMaterielCaseModalOpen, setIsMaterielCaseModalOpen] = useState(false)
  const [isIncidentModalOpen, setIsIncidentModalOpen] = useState(false)
  const [deleteModalOpen, setDeleteModalOpen] = useState(false)
  const [photoToDelete, setPhotoToDelete] = useState<string | null>(null)
  const [loadingDelete, setLoadingDelete] = useState(false)
  const [lightboxUrl, setLightboxUrl] = useState<string | null>(null)
  const [isPhotoModalOpen, setIsPhotoModalOpen] = useState(false)
  const [isFileModalOpen, setIsFileModalOpen] = useState(false)

  const fetchPrestataire = useCallback(async () => {
    if (!id) return;
    setLoading(true)
    try {
      const res = await apiClient(`/api/prestataires/${id}`)
      if (!res.ok) throw new Error("Erreur lors du chargement")
      const data = await res.json()
      setPrestataire(data.prestataire)
      const idService = data.prestataire?.service?.id_service
      if (idService) {
        // Liste complète (y compris désactivés) pour résoudre le label des champs personnalisés
        // déjà saisis même si le champ a depuis été désactivé — cf. HISTORIQUE.md.
        // Service principal d'abord, puis services secondaires : leurs champs sont aussi dans la fiche.
        const idsServices: string[] = [
          idService,
          ...(data.prestataire.services_secondaires ?? []).map((s: { service: { id_service: string } }) => s.service.id_service),
        ]
        const listes = await Promise.all(idsServices.map(async (idDuService) => {
          const champsRes = await apiClient(`/api/services/${idDuService}/champs-prestataire`)
          return champsRes.ok ? ((await champsRes.json()).champs ?? []) as ServiceChampPrestataire[] : []
        }))
        setChampsPrestataire(listes.flat())
        setChampsReunis(fusionnerChamps(listes))
      }
    } catch (err) { toast.error(err instanceof Error ? err.message : "Erreur chargement") }
    finally { setLoading(false) }
  }, [id, apiClient])

  const fetchIncidents = useCallback(async () => {
    if (!id) return;
    try {
      const res = await apiClient(`/api/incidents?prestataireId=${id}`)
      if (!res.ok) return
      setIncidents(await res.json())
    } catch { /* ignore */ }
  }, [id, apiClient])

  const confirmDeletePhoto = useCallback(async () => {
    if (!photoToDelete || !prestataire) return;
    setLoadingDelete(true)
    try {
      const res = await apiClient(`/api/prestataires/${prestataire.id_prestataire}/photos/${photoToDelete}`, { method: "DELETE" })
      if (!res.ok) throw new Error("Erreur suppression photo")
      toast.success("Photo supprimée")
      await fetchPrestataire()
    } catch { toast.error("Erreur lors de la suppression") }
    finally { setLoadingDelete(false); setDeleteModalOpen(false); setPhotoToDelete(null) }
  }, [photoToDelete, prestataire, apiClient, fetchPrestataire])

  useEffect(() => { fetchPrestataire(); fetchIncidents() }, [fetchPrestataire, fetchIncidents])

  if (loading) return (
    <div className="flex flex-col items-center justify-center py-24 gap-3">
      <div className="w-10 h-10 border-4 border-[#d61353]/20 border-t-[#d61353] rounded-full animate-spin" />
      <p className="text-sm text-gray-400">Chargement...</p>
    </div>
  )

  if (!prestataire) return (
    <div className="flex flex-col items-center justify-center py-24 gap-3">
      <p className="text-sm text-gray-500">Prestataire introuvable.</p>
      <Link href="/prestataires" className="text-sm text-[#d61353] hover:underline flex items-center gap-1">
        <ArrowLeft className="w-4 h-4" /> Retour
      </Link>
    </div>
  )

  const necessiteVehicule = prestataire.service?.necessite_vehicule ?? true
  const donneesEntries = Object.entries(prestataire.donnees ?? {})
    .filter(([cle, valeur]) => valeur !== null && valeur !== "" && !estReponseRepetee(champsReunis, prestataire.donnees ?? {}, cle))

  return (
    <div className="min-h-screen bg-gray-50 dark:bg-gray-900 p-4 sm:p-6 space-y-5">

      <PrestatairesBreadcrumb items={[{ label: "Prestataires", href: "/prestataires" }, { label: `${prestataire.nom} ${prestataire.prenom}` }]} />

      {/* Header */}
      <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-100 dark:border-gray-700 shadow-sm p-4">
        <div className="flex flex-col sm:flex-row sm:items-center gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <Link href="/prestataires" className="flex items-center justify-center w-9 h-9 rounded-lg bg-gray-100 dark:bg-gray-700 text-gray-500 hover:bg-gray-200 dark:hover:bg-gray-600 transition shrink-0">
              <ArrowLeft className="w-4 h-4" />
            </Link>
            <div className="w-12 h-12 rounded-full bg-[#d61353]/10 flex items-center justify-center shrink-0 text-[#d61353] font-bold text-base">
              {prestataire.nom[0]?.toUpperCase()}{prestataire.prenom[0]?.toUpperCase()}
            </div>
            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h1 className="text-base font-bold text-gray-900 dark:text-white">{prestataire.nom} {prestataire.prenom}</h1>
                <span className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold ring-1 ${prestataire.disponible ? "bg-emerald-50 text-emerald-700 ring-emerald-200 dark:bg-emerald-900/30 dark:text-emerald-400 dark:ring-emerald-800" : "bg-gray-100 text-gray-600 ring-gray-200 dark:bg-gray-700 dark:text-gray-400 dark:ring-gray-600"}`}>
                  {prestataire.disponible ? <CheckCircle className="w-3 h-3" /> : <XCircle className="w-3 h-3" />}
                  {prestataire.disponible ? "Disponible" : "Indisponible"}
                </span>
                {prestataire.contrat_valide && (
                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-blue-50 text-blue-700 ring-1 ring-blue-200 dark:bg-blue-900/30 dark:text-blue-400 dark:ring-blue-800">
                    <ShieldCheck className="w-3 h-3" /> Contrat valide
                  </span>
                )}
              </div>
              <div className="flex items-center gap-1.5 mt-0.5 min-w-0">
                <span className="text-xs text-gray-400 truncate">{prestataire.service?.nom ?? "Service non défini"}</span>
                <span className="text-xs text-gray-400 shrink-0">·</span>
                <span className="text-xs text-gray-400 shrink-0">{prestataire.contact}</span>
              </div>
            </div>
          </div>
          <div className="shrink-0 sm:ml-auto">
            <DownloadHistoryButton
              prestataireId={id}
              prestataireNom={prestataire.nom}
              prestatairePrenom={prestataire.prenom}
              apiClient={apiClient}
              className="w-full sm:w-auto"
            />
          </div>
        </div>
      </div>

      {/* Infos + Stats */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        {/* Informations */}
        <div className="lg:col-span-2 bg-white dark:bg-gray-800 rounded-xl border border-gray-100 dark:border-gray-700 shadow-sm p-5">
          <h2 className="text-sm font-bold text-gray-800 dark:text-white mb-3">Informations du prestataire</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-6">
            <InfoRow icon={<Phone className="w-3.5 h-3.5" />} label="Contact" value={prestataire.contact} />
            <InfoRow icon={<Briefcase className="w-3.5 h-3.5" />} label="Service principal" value={prestataire.service?.nom} />
            <InfoRow icon={<Briefcase className="w-3.5 h-3.5" />} label="Services secondaires" value={(prestataire.services_secondaires ?? []).map((s) => s.service.nom).join(", ") || null} />
            {necessiteVehicule && (
              <>
                <InfoRow icon={<Car className="w-3.5 h-3.5" />} label="Véhicule" value={`${prestataire.marque ?? ""} ${prestataire.modele ?? ""}`.trim() || null} />
                <InfoRow icon={<Fingerprint className="w-3.5 h-3.5" />} label="Plaque" value={prestataire.plaque} />
                <InfoRow icon={<Palette className="w-3.5 h-3.5" />} label="Couleur" value={prestataire.couleur} />
                <InfoRow icon={<ShieldCheck className="w-3.5 h-3.5" />} label="Type panneau" value={prestataire.type_panneau} />
              </>
            )}
            <InfoRow icon={<Hash className="w-3.5 h-3.5" />} label="ID Vérification" value={prestataire.id_verification} />
            {/* 👇 AJOUTER CES DEUX LIGNES 👇 */}
            <InfoRow icon={<Phone className="w-3.5 h-3.5" />} label="Numéro MoMo" value={prestataire.numero_momo} />
            <InfoRow icon={<User className="w-3.5 h-3.5" />} label="Nom du compte MoMo" value={prestataire.nom_compte_momo} />

            <InfoRow icon={<Calendar className="w-3.5 h-3.5" />} label="Créé le" value={prestataire.created_at ? new Date(prestataire.created_at).toLocaleDateString("fr-FR") : null} />
          </div>
        </div>

        {/* Stats rapides */}
        <div className="flex flex-col gap-4">
          {/* Score */}
          {prestataire.score !== null && prestataire.score !== undefined && (
            <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-100 dark:border-gray-700 shadow-sm p-5">
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-xl bg-amber-50 dark:bg-amber-900/20 flex items-center justify-center">
                  <TrendingUp className="w-4 h-4 text-amber-600 dark:text-amber-400" />
                </div>
                <div>
                  <p className="text-xs text-gray-400">Score</p>
                  <p className="text-xl font-bold text-gray-900 dark:text-white">{prestataire.score.toFixed(2)}</p>
                </div>
              </div>
            </div>
          )}
          {/* Etat véhicule */}
          {necessiteVehicule && prestataire.etat_vehicule && (
            <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-100 dark:border-gray-700 shadow-sm p-5">
              <p className="text-xs text-gray-400 mb-2">État du véhicule</p>
              <div className="flex items-center gap-1">
                {[...Array(5)].map((_, i) => (
                  <Star key={i} className={`w-5 h-5 ${i < (prestataire.etat_vehicule || 0) ? "fill-amber-400 text-amber-400" : "text-gray-200 dark:text-gray-600"}`} />
                ))}
                <span className="ml-2 text-sm font-semibold text-gray-700 dark:text-gray-300">{prestataire.etat_vehicule}/5</span>
              </div>
            </div>
          )}
          {/* Compteurs */}
          <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-100 dark:border-gray-700 shadow-sm p-5 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs text-gray-400">Campagnes</span>
              <span className="text-sm font-bold text-gray-800 dark:text-white">{prestataire._count?.affectations ?? 0}</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-xs text-gray-400">Incidents</span>
              <span className="text-sm font-bold text-gray-800 dark:text-white">{incidents.length}</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-xs text-gray-400">Dommages</span>
              <span className="text-sm font-bold text-gray-800 dark:text-white">{prestataire._count?.dommages ?? 0}</span>
            </div>
          </div>
        </div>
      </div>

      {/* Photos */}
      <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-100 dark:border-gray-700 shadow-sm p-5">
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-2">
            <Camera className="w-4 h-4 text-sky-600 dark:text-sky-400" />
            <h2 className="text-sm font-bold text-gray-800 dark:text-white">Photos du prestataire / Véhicule</h2>
            <span className="text-xs text-gray-400">({prestataire.photos?.length ?? 0})</span>
          </div>
          {canWrite && (
            <button
              type="button"
              onClick={() => setIsPhotoModalOpen(true)}
              className="flex items-center gap-1.5 px-3 py-1.5 bg-[#d61353] hover:bg-[#b01044] text-white rounded-lg text-xs font-medium transition shadow-sm"
            >
              <Plus className="w-3.5 h-3.5" /> Gérer les photos
            </button>
          )}
        </div>
        {prestataire.photos && prestataire.photos.length > 0 ? (
          <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-6 gap-3">
            {prestataire.photos.map((photo) => (
              <div key={photo.id_photo} className="relative aspect-square group rounded-xl overflow-hidden border border-gray-100 dark:border-gray-700">
                <img src={photo.url} alt="Prestataire" className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-105 cursor-zoom-in" onClick={() => setLightboxUrl(photo.url)} />
                {canWrite && (
                  <button type="button" onClick={() => { setPhotoToDelete(photo.id_photo); setDeleteModalOpen(true); }} disabled={loadingDelete} className="absolute top-1 right-1 w-6 h-6 pointer-coarse:w-8 pointer-coarse:h-8 flex items-center justify-center rounded-full bg-black/60 text-white hover:bg-black/80 transition opacity-0 group-hover:opacity-100 pointer-coarse:opacity-100">
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            ))}
          </div>
        ) : (
          <div className="text-center py-6 text-xs text-gray-400 border border-dashed border-gray-100 dark:border-gray-700 rounded-xl">
            Aucune photo enregistrée
          </div>
        )}
        <DeletePhotoModal isOpen={deleteModalOpen} onClose={() => { setDeleteModalOpen(false); setPhotoToDelete(null); }} onConfirm={confirmDeletePhoto} />
      </div>

      {/* Champs personnalisés du service */}
      {donneesEntries.length > 0 && (
        <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-100 dark:border-gray-700 shadow-sm p-5">
          <h2 className="text-sm font-bold text-gray-800 dark:text-white mb-3">Champs additionnels</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-6">
            {donneesEntries.map(([cle, valeur]) => {
              // Résolution y compris sur les champs désactivés depuis — une donnée déjà saisie ne
              // doit pas disparaître de l'affichage juste parce que le champ a été désactivé.
              const champ = champsPrestataire.find((c) => c.cle === cle)
              const label = champ?.label ?? cle
              let affichage: string
              if (champ?.type_champ === "BOOLEEN") affichage = valeur ? "Oui" : "Non"
              else affichage = `${String(valeur)}${champ?.unite ? ` ${champ.unite}` : ""}`
              return <InfoRow key={cle} icon={<Hash className="w-3.5 h-3.5" />} label={label} value={affichage} />
            })}
          </div>
        </div>
      )}

      {/* === INFOS MOMO === */}
      {(prestataire.numero_momo || prestataire.nom_compte_momo) && (
        <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-100 dark:border-gray-700 shadow-sm p-5">
          <div className="flex items-center gap-2 mb-4">
            <div className="w-7 h-7 rounded-lg bg-emerald-50 dark:bg-emerald-900/20 flex items-center justify-center">
              <Phone className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
            </div>
            <h2 className="text-sm font-bold text-gray-800 dark:text-white">Informations de paiement MoMo</h2>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="p-3 rounded-lg bg-gray-50 dark:bg-gray-700/30">
              <p className="text-xs text-gray-400 uppercase tracking-wider">Numéro MoMo</p>
              <p className="text-sm font-semibold text-gray-800 dark:text-white mt-1">
                {prestataire.numero_momo || "—"}
              </p>
            </div>
            <div className="p-3 rounded-lg bg-gray-50 dark:bg-gray-700/30">
              <p className="text-xs text-gray-400 uppercase tracking-wider">Nom du compte</p>
              <p className="text-sm font-semibold text-gray-800 dark:text-white mt-1">
                {prestataire.nom_compte_momo || "—"}
              </p>
            </div>
          </div>
        </div>
      )}

      {/* Documents */}
      <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-100 dark:border-gray-700 shadow-sm overflow-hidden">
        <div className="flex items-center justify-between px-5 py-4 border-b border-gray-100 dark:border-gray-700">
          <div className="flex items-center gap-2">
            <FileText className="w-4 h-4 text-violet-600 dark:text-violet-400" />
            <h2 className="text-sm font-bold text-gray-800 dark:text-white">Documents administratifs</h2>
            <span className="text-xs text-gray-400">({prestataire.fichiers?.length ?? 0})</span>
            {(() => {
              const expires = prestataire.fichiers?.filter((f) => statutExpiration(f.date_expiration) === "expire").length ?? 0
              const bientot = prestataire.fichiers?.filter((f) => statutExpiration(f.date_expiration) === "bientot").length ?? 0
              return (
                <>
                  {expires > 0 && <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded-md bg-red-100 text-red-700 dark:bg-red-900/30 dark:text-red-300">{expires} expiré{expires > 1 ? "s" : ""}</span>}
                  {bientot > 0 && <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded-md bg-amber-100 text-amber-700 dark:bg-amber-900/30 dark:text-amber-300">{bientot} bientôt expiré{bientot > 1 ? "s" : ""}</span>}
                </>
              )
            })()}
          </div>
          {canWrite && (
            <button
              type="button"
              onClick={() => setIsFileModalOpen(true)}
              className="flex items-center gap-1.5 px-3 py-1.5 bg-violet-600 hover:bg-violet-700 text-white rounded-lg text-xs font-medium transition shadow-sm"
            >
              <Plus className="w-3.5 h-3.5" /> Gérer les documents
            </button>
          )}
        </div>
        {prestataire.fichiers && prestataire.fichiers.length > 0 ? (
          <div className="p-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {prestataire.fichiers.map((file) => (
              <a key={file.id_fichier} href={file.url} target="_blank" rel="noopener noreferrer" onClick={(e) => { e.preventDefault(); ouvrirFichierSigne(apiClient, `/api/prestataires/${prestataire.id_prestataire}/files/${file.id_fichier}`, "Impossible d'ouvrir le document") }} className="flex items-center gap-3 p-3 rounded-xl border border-gray-100 dark:border-gray-700 hover:bg-gray-50 dark:hover:bg-gray-700/30 transition">
                <div className="w-9 h-9 rounded-xl bg-violet-50 dark:bg-violet-900/20 flex items-center justify-center shrink-0">
                  <FileText className="w-4 h-4 text-violet-600 dark:text-violet-400" />
                </div>
                <div className="min-w-0">
                  <p className="text-sm font-medium text-gray-800 dark:text-gray-100 truncate">{file.nom}</p>
                  <p className="text-xs text-gray-400">{file.type || "Document"}</p>
                  <BadgeExpiration date={file.date_expiration} className="mt-1" />
                </div>
              </a>
            ))}
          </div>
        ) : (
          <div className="text-center py-6 text-xs text-gray-400">
            Aucun document administratif enregistré
          </div>
        )}
      </div>

      {/* Affectations */}
      <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-100 dark:border-gray-700 shadow-sm overflow-hidden">
        <div className="flex items-center gap-3 px-5 py-4 border-b border-gray-100 dark:border-gray-700">
          <Users className="w-4 h-4 text-[#d61353]" />
          <h2 className="text-sm font-bold text-gray-800 dark:text-white">Affectations en campagnes</h2>
          <span className="ml-auto text-xs text-gray-400">{prestataire._count?.affectations ?? 0}</span>
        </div>
        {prestataire.affectations && prestataire.affectations.length > 0 ? (
          <div className="overflow-x-auto">
            <table className="min-w-full tableau-cartes">
              <thead>
                <tr className="border-b border-gray-100 dark:border-gray-700 bg-gray-50/70 dark:bg-gray-700/30">
                  {["Campagne", "Début", "Fin", "Statut", "Photo"].map(h => (
                    <th key={h} className="px-4 py-3 text-left text-xs font-semibold text-gray-500 dark:text-gray-400 uppercase tracking-wider">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-50 dark:divide-gray-700/50">
                {prestataire.affectations.map((aff) => {
                  const sc = STATUS_CONFIG[aff.campagne.status] ?? { label: aff.campagne.status, className: "bg-gray-100 text-gray-600 ring-1 ring-gray-200" }
                  return (
                    <tr key={aff.campagne.id_campagne} className="hover:bg-gray-50/70 dark:hover:bg-gray-700/20 transition-colors">
                      <td data-titre className="px-4 py-3">
                        <Link href={`/dashboard/campagnes/${aff.campagne.id_campagne}`} className="text-sm font-medium text-gray-900 dark:text-white hover:text-[#d61353] transition">{aff.campagne.nom_campagne}</Link>
                        {aff.campagne.service && <p className="text-xs text-gray-400">{aff.campagne.service.nom}</p>}
                      </td>
                      <td data-label="Début" className="px-4 py-3 text-xs text-gray-500 dark:text-gray-400 whitespace-nowrap">{new Date(aff.campagne.date_debut).toLocaleDateString("fr-FR")}</td>
                      <td data-label="Fin" className="px-4 py-3 text-xs text-gray-500 dark:text-gray-400 whitespace-nowrap">{aff.campagne.date_fin ? new Date(aff.campagne.date_fin).toLocaleDateString("fr-FR") : "—"}</td>
                      <td data-label="Statut" className="px-4 py-3">
                        <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium ${sc.className}`}>{sc.label}</span>
                      </td>
                      <td data-label="Photo" className="px-4 py-3">
                        {aff.image_affiche ? (
                          <button type="button" onClick={() => setLightboxUrl(aff.image_affiche!)} className="group relative w-10 h-10 rounded-lg overflow-hidden border border-gray-200 dark:border-gray-600 cursor-zoom-in">
                            <img src={aff.image_affiche} alt="" className="w-full h-full object-cover group-hover:opacity-70 transition" />
                          </button>
                        ) : (
                          <span className="text-xs text-gray-400 flex items-center gap-1"><ImageIcon className="w-3 h-3" /> Aucune</span>
                        )}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="flex flex-col items-center justify-center py-10 gap-2">
            <Users className="w-8 h-8 text-gray-200 dark:text-gray-600" />
            <p className="text-sm text-gray-400">Aucune affectation</p>
          </div>
        )}
      </div>

      {/* Incidents */}
      <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-100 dark:border-gray-700 shadow-sm overflow-hidden">
        <div className="flex items-center justify-between px-5 py-4 border-b border-gray-100 dark:border-gray-700">
          <div className="flex items-center gap-3">
            <AlertTriangle className="w-4 h-4 text-amber-500" />
            <h2 className="text-sm font-bold text-gray-800 dark:text-white">Incidents déclarés</h2>
            <span className="text-xs text-gray-400">{incidents.length}</span>
          </div>
          {canAddIncident && (
            <button onClick={() => setIsIncidentModalOpen(true)} className="flex items-center gap-1.5 px-3 h-8 bg-amber-500 hover:bg-amber-600 text-white rounded-lg text-xs font-medium transition">
              <AlertTriangle className="w-3.5 h-3.5" /> Déclarer
            </button>
          )}
        </div>
        {incidents.length > 0 ? (
          <div className="divide-y divide-gray-50 dark:divide-gray-700/50 p-5 space-y-3">
            {incidents.map((inc) => (
              <div key={inc.id_incident} className="p-4 rounded-xl border border-gray-100 dark:border-gray-700 bg-gray-50/50 dark:bg-gray-700/20">
                <div className="flex items-start justify-between gap-3 mb-2">
                  <div>
                    <div className="flex items-center gap-2 flex-wrap mb-1">
                      <p className="text-sm font-semibold text-gray-800 dark:text-white">{inc.type_incident?.nom}</p>
                      <GraviteBadge gravite={inc.gravite} />
                    </div>
                    <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">{inc.commentaire}</p>
                  </div>
                  <span className="text-xs text-gray-400 shrink-0">{new Date(inc.date_incident).toLocaleDateString("fr-FR")}</span>
                </div>
                {inc.photos && inc.photos.length > 0 && (
                  <div className="flex gap-2 mt-3 flex-wrap">
                    {inc.photos.map((p) => (
                      <button key={p.id_photo} type="button" onClick={() => setLightboxUrl(p.url)} className="w-16 h-16 rounded-lg overflow-hidden border border-gray-200 dark:border-gray-600 cursor-zoom-in">
                        <img src={p.url} alt="" className="w-full h-full object-cover" />
                      </button>
                    ))}
                  </div>
                )}
              </div>
            ))}
          </div>
        ) : (
          <div className="flex flex-col items-center justify-center py-10 gap-2">
            <AlertTriangle className="w-8 h-8 text-gray-200 dark:text-gray-600" />
            <p className="text-sm text-gray-400">Aucun incident enregistré</p>
          </div>
        )}
      </div>

      {/* Dommages */}
      <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-100 dark:border-gray-700 shadow-sm overflow-hidden">
        <div className="flex items-center justify-between px-5 py-4 border-b border-gray-100 dark:border-gray-700">
          <div className="flex items-center gap-3">
            <Wrench className="w-4 h-4 text-orange-500" />
            <h2 className="text-sm font-bold text-gray-800 dark:text-white">Dommages et cas matériels</h2>
            <span className="text-xs text-gray-400">{prestataire._count?.dommages ?? 0}</span>
          </div>
          {canVerifierMateriel && (
            <button onClick={() => setIsMaterielCaseModalOpen(true)} className="flex items-center gap-1.5 px-3 h-8 bg-orange-500 hover:bg-orange-600 text-white rounded-lg text-xs font-medium transition">
              <Wrench className="w-3.5 h-3.5" /> Vérification
            </button>
          )}
        </div>
        {prestataire.dommages && prestataire.dommages.length > 0 ? (
          <div className="p-5 space-y-3">
            {prestataire.dommages.map((dmg) => {
              let photos: string[] = []
              if (dmg.preuve_media) { try { photos = JSON.parse(dmg.preuve_media) } catch { if (dmg.photo_url) photos = [dmg.photo_url] } }
              else if (dmg.photo_url) photos = [dmg.photo_url]
              const etatCfg = ETAT_CONFIG[dmg.etat] ?? { label: dmg.etat, className: "bg-gray-100 text-gray-600 ring-1 ring-gray-200" }

              return (
                <div key={dmg.id_materiels_case} className="p-4 rounded-xl border border-gray-100 dark:border-gray-700 bg-gray-50/50 dark:bg-gray-700/20">
                  <div className="flex items-start justify-between gap-3 mb-2">
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-gray-800 dark:text-white truncate">{dmg.campagne?.nom_campagne ?? "Campagne non spécifiée"}</p>
                      <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">{dmg.description ?? "Pas de description"}</p>
                      <p className="text-xs text-gray-400 mt-1">{new Date(dmg.date_creation).toLocaleDateString("fr-FR")}</p>
                    </div>
                    <div className="shrink-0 flex flex-col items-end gap-1">
                      <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-semibold ${etatCfg.className}`}>{etatCfg.label}</span>
                      {dmg.montant_penalite > 0 && <p className="text-sm font-bold text-[#d61353]">{dmg.montant_penalite.toLocaleString("fr-FR")} FCFA</p>}
                      {dmg.penalite_appliquer && <p className="text-xs text-emerald-600 font-medium">Pénalité appliquée</p>}
                    </div>
                  </div>
                  {photos.length > 0 && (
                    <div className="flex gap-2 mt-3 overflow-x-auto pb-1">
                      {photos.map((url, i) => (
                        <button key={i} type="button" onClick={() => setLightboxUrl(url)} className="shrink-0 w-16 h-16 rounded-lg overflow-hidden border border-gray-200 dark:border-gray-600 cursor-zoom-in">
                          <img src={url} alt="" className="w-full h-full object-cover hover:scale-105 transition-transform" />
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )
            })}
          </div>
        ) : (
          <div className="flex flex-col items-center justify-center py-10 gap-2">
            <Wrench className="w-8 h-8 text-gray-200 dark:text-gray-600" />
            <p className="text-sm text-gray-400">Aucun dommage enregistré</p>
          </div>
        )}
      </div>

      {/* Lightbox */}
      {lightboxUrl && (
        <div className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/85 backdrop-blur-sm" onClick={() => setLightboxUrl(null)}>
          <button onClick={() => setLightboxUrl(null)} className="absolute top-4 right-4 w-10 h-10 flex items-center justify-center rounded-full bg-white/10 text-white hover:bg-white/20 transition">
            <X className="w-5 h-5" />
          </button>
          <div className="relative max-w-[90vw] max-h-[90vh]" onClick={e => e.stopPropagation()}>
            <img src={lightboxUrl} alt="Aperçu" className="max-w-full max-h-[90vh] rounded-xl shadow-2xl object-contain" />
          </div>
        </div>
      )}

      {/* Modals */}
      <AddIncidentModal isOpen={isIncidentModalOpen} onClose={() => setIsIncidentModalOpen(false)} prestataireId={id} onIncidentAdded={() => { fetchPrestataire(); fetchIncidents() }} />
      <AddMaterielCaseModal isOpen={isMaterielCaseModalOpen} onClose={() => setIsMaterielCaseModalOpen(false)} prestataireId={id} idService={prestataire.service?.id_service} affectations={prestataire.affectations || []} onIncidentAdded={fetchPrestataire} />
      <QuickAddPhotoModal isOpen={isPhotoModalOpen} onClose={() => setIsPhotoModalOpen(false)} prestataireId={id} onPhotosAdded={fetchPrestataire} />
      <QuickAddFileModal isOpen={isFileModalOpen} onClose={() => setIsFileModalOpen(false)} prestataireId={id} onFilesAdded={fetchPrestataire} />
    </div>
  )
}
