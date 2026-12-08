"use client"

import { useState, useEffect, useCallback, useRef } from "react"
import { Pencil, Trash2, Plus, Users, Eye, Search, Filter, Camera, FileText, ChevronLeft, ChevronRight, Clock, LayoutGrid, AlertTriangle, Download, Copy } from "lucide-react"
import AddPrestaireModal from "@/components/prestataires/AddPrestataire"
import EditPrestaireModal from "@/components/prestataires/EditPrestataire"
import DeletePrestaireModal from "@/components/prestataires/DeletePrestataire"
import QuickAddPhotoModal from "@/components/prestataires/QuickAddPhotoModal"
import QuickAddFileModal from "@/components/prestataires/QuickAddFileModal"
import PrestatairesBreadcrumb from "@/components/prestataires/PrestatairesBreadcrumb"
import Link from "next/link"
import { useAuth } from "@/app/context/AuthContext"
import { toast } from "react-toastify"
import { Paginate } from "../Paginate";
import { useSearchParams, useRouter, usePathname } from "next/navigation";
import { Input } from "@/components/ui/input"

interface Prestataire {
  id_prestataire: string
  nom: string
  prenom: string
  contact?: string
  modele?: string
  type_panneau?: string
  couleur?: string
  marque?: string
  plaque?: string
  id_verification?: string
  service?: { nom?: string }
  services_secondaires?: { service: { id_service: string; nom: string } }[]
  disponible: boolean
  contrat_valide?: boolean | null
  statut_activite?: "ACTIF" | "PASSIF"
  jours_inactivite?: number
  derniere_campagne_date?: string | null
  derniere_campagne_nom?: string | null
}

interface Campagne {
  id_campagne: string
  nom_campagne: string
}

interface Service {
  id_service: string
  nom: string
  code?: string
  famille?: string
  _count?: { prestataires?: number }
}

export default function PrestataireTable() {
  const { apiClient } = useAuth()
  const [prestataires, setPrestataires] = useState<Prestataire[]>([])
  const [campagnes, setCampagnes] = useState<Campagne[]>([])
  const [services, setServices] = useState<Service[]>([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [searchQuery, setSearchQuery] = useState("")
  const [showFilters, setShowFilters] = useState(false)
  const [isExporting, setIsExporting] = useState(false)

  const router = useRouter();
  const pathname = usePathname();
  const searchParam = useSearchParams();

  // Filtres
  const [selectedCampagne, setSelectedCampagne] = useState<string>("")
  const [dateDebut, setDateDebut] = useState<string>("")
  const [dateFin, setDateFin] = useState<string>("")
  const [filterContratValide, setFilterContratValide] = useState<string>("")
  // Initialisé depuis l'URL : les liens « Disponibles / Indisponibles » du tableau de bord ouvrent la liste déjà filtrée.
  const [filterDisponible, setFilterDisponible] = useState<string>(searchParam?.get("disponible") || "")
  const page = parseInt(searchParam?.get("page") || "1");
  const searchFromUrl = searchParam?.get("search") || "";
  const serviceFromUrl = searchParam?.get("serviceId") || "";
  const viewFromUrl = (searchParam?.get("view") || "recent") as "recent" | "all";
  const statutFromUrl = searchParam?.get("statut") || "";
  const [totalPages, setTotalPages] = useState(1);
  const filterScrollRef = useRef<HTMLDivElement>(null);
  const scrollFilters = (direction: "left" | "right") => {
    filterScrollRef.current?.scrollBy({ left: direction === "left" ? -200 : 200, behavior: "smooth" });
  };

  // État local de l'input
  const [searchInput, setSearchInput] = useState(searchFromUrl);

  // Debounce : mettre à jour l'URL 400ms après la dernière frappe
  useEffect(() => {
    if (searchInput === searchFromUrl) return;
    const timer = setTimeout(() => {
      const params = new URLSearchParams(searchParam?.toString());
      if (searchInput) {
        params.set("search", searchInput);
      } else {
        params.delete("search");
      }
      params.set("page", "1");
      router.push(`${pathname}?${params.toString()}`);
    }, 400);
    return () => clearTimeout(timer);
  }, [searchInput, searchFromUrl, searchParam, pathname, router]);

  // Charger les campagnes et les services au montage
  useEffect(() => {
    const fetchCampagnes = async () => {
      try {
        const res = await apiClient(`/api/campagnes?limit=500`)
        if (res.ok) {
          const data = await res.json()
          setCampagnes(data.campagnes || [])
        }
      } catch (err) {
        console.error("Erreur campagnes:", err)
      }
    }

    const fetchServices = async () => {
      try {
        const res = await apiClient("/api/services?page=1&limit=100")
        if (res.ok) {
          const data = await res.json()
          const sorted = [...(data.services || [])].sort(
            (a, b) => (b._count?.prestataires || 0) - (a._count?.prestataires || 0)
          )
          setServices(sorted)
        }
      } catch (err) {
        console.error("Erreur services:", err)
      }
    }

    fetchCampagnes()
    fetchServices()
  }, [apiClient])

  const fetchPrestataires = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const limit = viewFromUrl === "recent" ? "8" : "7"
      const params = new URLSearchParams({
        page: viewFromUrl === "recent" ? "1" : String(page),
        limit,
        ...(searchFromUrl && { search: searchFromUrl }),
        ...(serviceFromUrl && { serviceId: serviceFromUrl }),
        ...(selectedCampagne && { campagne: selectedCampagne }),
        ...(dateDebut && { dateDebut }),
        ...(dateFin && { dateFin }),
        ...(filterContratValide && { contratValide: filterContratValide }),
        ...(filterDisponible && { disponible: filterDisponible }),
        ...(statutFromUrl && { statutActivite: statutFromUrl })
      })
      const res = await apiClient(`/api/prestataires?${params.toString()}`)
      if (!res.ok) {
        const body = await res.json().catch(() => ({})) as Record<string, unknown>
        const errMsg = typeof body?.error === 'string' ? body.error : `Erreur ${res.status}`
        throw new Error(errMsg)
      }
      const data = await res.json()
      setPrestataires(data.prestataires || [])
      setTotalPages(data?.pagination?.totalPages || 1);
    } catch (err: unknown) {
      console.error("Erreur fetch prestataires:", err)
      const message = err instanceof Error ? err.message : "Erreur lors du chargement des prestataires"
      setError(message)
      toast.error(message)
    } finally {
      setLoading(false)
    }
  }, [apiClient, page, searchFromUrl, serviceFromUrl, viewFromUrl, selectedCampagne, dateDebut, dateFin, filterContratValide, filterDisponible, statutFromUrl])

  useEffect(() => {
    fetchPrestataires()
  }, [fetchPrestataires])

  // Plus de filtre local - la recherche est faite côté serveur via l'URL

  const [isModalOpen, setIsModalOpen] = useState(false)
  const [isEditModalOpen, setIsEditModalOpen] = useState(false)
  const [isDeleteOpen, setIsDeleteOpen] = useState(false)
  const [isPhotoModalOpen, setIsPhotoModalOpen] = useState(false)
  const [isFileModalOpen, setIsFileModalOpen] = useState(false)
  const [prestaireToDelete, setPrestaireToDelete] = useState<Prestataire | null>(null)
  const [prestaireToEdit, setPrestaireToEdit] = useState<Prestataire | null>(null)
  const [editLoadingId, setEditLoadingId] = useState<string | null>(null)
  const [prestaireForPhoto, setPrestaireForPhoto] = useState<Prestataire | null>(null)
  const [prestaireForFile, setPrestaireForFile] = useState<Prestataire | null>(null)

  // Handlers
  const handleAddPrestataire = (newPrestataire: Prestataire) => {
    setPrestataires((prev) => [...prev, newPrestataire])
    setIsModalOpen(false)
  }

  // La liste ne contient qu'un résumé (ni champs additionnels, ni photos, ni documents) : le formulaire
  // a besoin de la fiche complète, sinon les informations déjà saisies y apparaissent vides.
  const ouvrirModification = async (id: string) => {
    if (editLoadingId) return
    setEditLoadingId(id)
    try {
      const res = await apiClient(`/api/prestataires/${id}`)
      const data = await res.json().catch(() => ({}))
      if (!res.ok || !data.prestataire) throw new Error(data?.error || "Impossible de charger la fiche du prestataire")
      setPrestaireToEdit(data.prestataire)
      setIsEditModalOpen(true)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Impossible de charger la fiche du prestataire")
    } finally {
      setEditLoadingId(null)
    }
  }

  const handleEditPrestataire = (updatedPrestataire: Prestataire) => {
    setPrestataires((prev) => prev.map((p) => (p.id_prestataire === updatedPrestataire.id_prestataire ? updatedPrestataire : p)))
    setIsEditModalOpen(false)
  }

  const handleDeletePrestataire = () => {
    if (prestaireToDelete) {
      setPrestataires((prev) => prev.filter((p) => p.id_prestataire !== prestaireToDelete.id_prestataire))
      setIsDeleteOpen(false)
      setPrestaireToDelete(null)
    }
  }

  const onSelectRecent = () => {
    const params = new URLSearchParams(searchParam?.toString());
    params.set('view', 'recent');
    params.delete('serviceId');
    params.delete('statut');
    params.set('page', '1');
    router.push(`${pathname}?${params.toString()}`);
  };

  const onSelectAll = () => {
    const params = new URLSearchParams(searchParam?.toString());
    params.set('view', 'all');
    params.delete('serviceId');
    params.delete('statut');
    params.set('page', '1');
    router.push(`${pathname}?${params.toString()}`);
  };

  const onSelectStatut = (statut: string) => {
    const params = new URLSearchParams(searchParam?.toString());
    if (statutFromUrl === statut) {
      // Désactiver le filtre si déjà actif
      params.delete('statut');
    } else {
      params.set('statut', statut);
      params.set('view', 'all');
      params.delete('serviceId');
    }
    params.set('page', '1');
    router.push(`${pathname}?${params.toString()}`);
  };

  const onSelectService = (id: string) => {
    const params = new URLSearchParams(searchParam?.toString());
    if (serviceFromUrl === id) {
      params.delete('serviceId');
      params.set('view', 'recent');
    } else {
      params.set('serviceId', id);
      params.set('view', 'all');
    }
    params.set('page', '1');
    router.push(`${pathname}?${params.toString()}`);
  };

  const handleExport = useCallback(async () => {
    setIsExporting(true);
    try {
      const params = new URLSearchParams({
        ...(searchFromUrl && { search: searchFromUrl }),
        ...(serviceFromUrl && { serviceId: serviceFromUrl }),
        ...(selectedCampagne && { campagne: selectedCampagne }),
        ...(dateDebut && { dateDebut }),
        ...(dateFin && { dateFin }),
        ...(filterContratValide && { contratValide: filterContratValide }),
        ...(filterDisponible && { disponible: filterDisponible }),
        ...(statutFromUrl && { statutActivite: statutFromUrl }),
      });

      const res = await apiClient(`/api/prestataires/export?${params.toString()}`);
      if (!res.ok) {
        throw new Error("Erreur lors de la génération de l'export");
      }

      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      const today = new Date().toISOString().slice(0, 10);
      const suffix = statutFromUrl ? `_${statutFromUrl.toLowerCase()}` : "";
      a.href = url;
      a.download = `prestataires${suffix}_export_${today}.xlsx`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      toast.success("Export des prestataires téléchargé avec succès !");
    } catch (err: unknown) {
      console.error("Erreur export prestataires:", err);
      const message = err instanceof Error ? err.message : "Erreur lors de l'export";
      toast.error(message);
    } finally {
      setIsExporting(false);
    }
  }, [apiClient, searchFromUrl, serviceFromUrl, selectedCampagne, dateDebut, dateFin, filterContratValide, filterDisponible, statutFromUrl]);

  const handleResetFilters = () => {
    setSearchInput("")
    setSelectedCampagne("")
    setDateDebut("")
    setDateFin("")
    setFilterContratValide("")
    setFilterDisponible("")
    // Réinitialiser l'URL (efface aussi statut)
    router.push(pathname);
  }

  const { user, hasPermission } = useAuth()
  const canWrite = hasPermission("prestataires.ecriture")
  // Même permission que la route appelée (PUT / DELETE /api/prestataires/[id])
  const canEdit = hasPermission("prestataires.modification")
  const canDelete = hasPermission("prestataires.suppression")
  const canExport = hasPermission("prestataires.export")
  const canFusion = hasPermission("prestataires.fusion")

  return (
    <div className="min-h-screen bg-gray-50 dark:bg-gray-900 p-4 sm:p-6">

      <PrestatairesBreadcrumb items={[{ label: "Prestataires" }]} />

      {/* En-tête */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 mb-6">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-[#d61353]/10 flex items-center justify-center shrink-0">
            <Users className="w-5 h-5 text-[#d61353]" />
          </div>
          <div>
            <h1 className="text-lg font-bold text-gray-900 dark:text-white">Prestataires</h1>
            <p className="text-xs text-gray-400 dark:text-gray-500">{prestataires.length} résultat{prestataires.length > 1 ? "s" : ""}</p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative flex-1 sm:w-56">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
            <Input placeholder="Rechercher..." value={searchInput} onChange={(e) => setSearchInput(e.target.value)} className="pl-9 h-9 bg-white dark:bg-gray-800 border-gray-200 dark:border-gray-700 text-sm" />
          </div>
          <button
            onClick={() => setShowFilters(!showFilters)}
            className={`flex items-center gap-1.5 px-3 h-9 rounded-lg text-sm font-medium transition border ${showFilters ? "bg-[#d61353]/10 text-[#d61353] border-[#d61353]/30" : "bg-white dark:bg-gray-800 text-gray-600 dark:text-gray-300 border-gray-200 dark:border-gray-700 hover:bg-gray-50 dark:hover:bg-gray-700"}`}
          >
            <Filter className="w-4 h-4" /> Filtres
          </button>
          {canExport && (
            <button
              onClick={handleExport}
              disabled={isExporting}
              className="flex items-center gap-1.5 px-3.5 h-9 rounded-lg text-sm font-medium transition border bg-white dark:bg-gray-800 text-gray-700 dark:text-gray-200 border-gray-200 dark:border-gray-700 hover:bg-gray-50 dark:hover:bg-gray-700 shadow-sm disabled:opacity-50 disabled:cursor-not-allowed"
              title="Exporter les prestataires selon les filtres actifs (.xlsx)"
            >
              {isExporting ? (
                <>
                  <span className="w-4 h-4 border-2 border-gray-300 border-t-[#d61353] rounded-full animate-spin" />
                  <span className="hidden sm:inline">Export...</span>
                </>
              ) : (
                <>
                  <Download className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                  <span className="hidden sm:inline">Exporter (.xlsx)</span>
                  <span className="sm:hidden">Export</span>
                </>
              )}
            </button>
          )}
          <Link
            href="/prestataires/incidents"
            className="flex items-center gap-1.5 px-3 h-9 rounded-lg text-sm font-medium transition border bg-white dark:bg-gray-800 text-amber-600 dark:text-amber-400 border-amber-200 dark:border-amber-800 hover:bg-amber-50 dark:hover:bg-amber-900/20"
          >
            <AlertTriangle className="w-4 h-4" /> <span className="hidden sm:inline">Incidents déclarés</span>
          </Link>
          {canFusion && (
            <Link
              href="/prestataires/doublons"
              className="flex items-center gap-1.5 px-3 h-9 rounded-lg text-sm font-medium transition border bg-white dark:bg-gray-800 text-gray-600 dark:text-gray-300 border-gray-200 dark:border-gray-700 hover:bg-gray-50 dark:hover:bg-gray-700"
            >
              <Copy className="w-4 h-4" /> <span className="hidden sm:inline">Doublons</span>
            </Link>
          )}
          {canWrite && (
            <button onClick={() => setIsModalOpen(true)} className="flex items-center gap-2 bg-[#d61353] hover:bg-[#b01044] text-white px-4 h-9 rounded-lg transition text-sm font-medium shadow-sm whitespace-nowrap">
              <Plus className="w-4 h-4" />
              <span className="hidden sm:inline">Nouveau prestataire</span>
              <span className="sm:hidden">Ajouter</span>
            </button>
          )}
        </div>
      </div>

      {/* Badges de filtre rapide */}
      <div className="flex items-center gap-1 mb-4">
        <button
          onClick={() => scrollFilters("left")}
          aria-label="Défiler vers la gauche"
          className="shrink-0 p-1.5 rounded-full bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 text-gray-500 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-700/50 transition"
        >
          <ChevronLeft className="w-4 h-4" />
        </button>

        <div ref={filterScrollRef} className="flex items-center gap-2 overflow-x-auto scrollbar-hide pb-1 flex-1">
          <button
            onClick={onSelectRecent}
            className={`shrink-0 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-medium whitespace-nowrap transition ${
              viewFromUrl === 'recent' && !serviceFromUrl && !statutFromUrl
                ? 'bg-[#d61353] text-white shadow-sm'
                : 'bg-white dark:bg-gray-800 text-gray-600 dark:text-gray-300 border border-gray-200 dark:border-gray-700 hover:bg-gray-50 dark:hover:bg-gray-700/50'
            }`}
          >
            <Clock className="w-3.5 h-3.5" />
            Récents
          </button>
          <button
            onClick={onSelectAll}
            className={`shrink-0 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-medium whitespace-nowrap transition ${
              viewFromUrl === 'all' && !serviceFromUrl && !statutFromUrl
                ? 'bg-[#d61353] text-white shadow-sm'
                : 'bg-white dark:bg-gray-800 text-gray-600 dark:text-gray-300 border border-gray-200 dark:border-gray-700 hover:bg-gray-50 dark:hover:bg-gray-700/50'
            }`}
          >
            <LayoutGrid className="w-3.5 h-3.5" />
            Tout
          </button>

          {/* Filtres rapides d'activité (règle 3 mois) */}
          <span className="shrink-0 w-px h-5 bg-gray-200 dark:bg-gray-700 mx-1" />

          <button
            onClick={() => onSelectStatut("ACTIF")}
            className={`shrink-0 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap transition ${
              statutFromUrl === "ACTIF"
                ? "bg-emerald-600 text-white shadow-sm shadow-emerald-600/30 ring-2 ring-emerald-400"
                : "bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-800 hover:bg-emerald-100"
            }`}
          >
            <span className={`w-1.5 h-1.5 rounded-full bg-emerald-500 ${statutFromUrl === "ACTIF" ? "animate-pulse" : ""}`} />
            Actifs (&lt; 3 mois)
          </button>

          <button
            onClick={() => onSelectStatut("PASSIF")}
            className={`shrink-0 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap transition ${
              statutFromUrl === "PASSIF"
                ? "bg-gray-700 text-white shadow-sm ring-2 ring-gray-400"
                : "bg-gray-100 dark:bg-gray-800 text-gray-600 dark:text-gray-300 border border-gray-200 dark:border-gray-700 hover:bg-gray-200"
            }`}
          >
            <span className="w-1.5 h-1.5 rounded-full bg-gray-400" />
            Passifs (≥ 3 mois)
          </button>

          {services.length > 0 && (
            <span className="shrink-0 w-px h-5 bg-gray-200 dark:bg-gray-700 mx-1" />
          )}

          {services.map((s) => (
            <button
              key={s.id_service}
              onClick={() => onSelectService(s.id_service)}
              title={s.nom}
              className={`shrink-0 inline-flex items-center px-3 py-1.5 rounded-full text-xs font-medium whitespace-nowrap transition ${
                serviceFromUrl === s.id_service
                  ? 'bg-[#d61353] text-white shadow-sm'
                  : 'bg-white dark:bg-gray-800 text-gray-600 dark:text-gray-300 border border-gray-200 dark:border-gray-700 hover:bg-gray-50 dark:hover:bg-gray-700/50'
              }`}
            >
              {s.nom}
            </button>
          ))}
        </div>

        <button
          onClick={() => scrollFilters("right")}
          aria-label="Défiler vers la droite"
          className="shrink-0 p-1.5 rounded-full bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 text-gray-500 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-700/50 transition"
        >
          <ChevronRight className="w-4 h-4" />
        </button>
      </div>

      {/* Filtres */}
      {showFilters && (
        <div className="mb-5 p-4 bg-white dark:bg-gray-800 rounded-xl border border-gray-100 dark:border-gray-700 shadow-sm">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            {[
              { label: "Campagne", value: selectedCampagne, onChange: setSelectedCampagne, options: [["", "Toutes les campagnes"], ...campagnes.map(c => [c.id_campagne, c.nom_campagne])] },
              { label: "Activité (3 mois)", value: statutFromUrl, onChange: (v: string) => onSelectStatut(v), options: [["", "Tous les statuts"], ["ACTIF", "Actif (< 3 mois)"], ["PASSIF", "Passif (≥ 3 mois)"]] },
              { label: "Contrat validé", value: filterContratValide, onChange: setFilterContratValide, options: [["", "Tous"], ["true", "Oui"], ["false", "Non"]] },
              { label: "Disponibilité", value: filterDisponible, onChange: setFilterDisponible, options: [["", "Tous"], ["true", "Disponible"], ["false", "Indisponible"]] },
            ].map(({ label, value, onChange, options }) => (
              <div key={label}>
                <label className="block text-xs font-semibold text-gray-500 dark:text-gray-400 uppercase tracking-wide mb-1.5">{label}</label>
                <select value={value} onChange={(e) => onChange(e.target.value)} className="w-full px-3 py-2 border border-gray-200 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-700 text-sm text-gray-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#d61353]/30">
                  {options.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
                </select>
              </div>
            ))}
            <div>
              <label className="block text-xs font-semibold text-gray-500 dark:text-gray-400 uppercase tracking-wide mb-1.5">Date début</label>
              <input type="date" value={dateDebut} onChange={(e) => setDateDebut(e.target.value)} className="w-full px-3 py-2 border border-gray-200 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-700 text-sm text-gray-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#d61353]/30" />
            </div>
            <div>
              <label className="block text-xs font-semibold text-gray-500 dark:text-gray-400 uppercase tracking-wide mb-1.5">Date fin</label>
              <input type="date" value={dateFin} onChange={(e) => setDateFin(e.target.value)} className="w-full px-3 py-2 border border-gray-200 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-700 text-sm text-gray-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#d61353]/30" />
            </div>
          </div>
          <div className="flex justify-end mt-3">
            <button onClick={handleResetFilters} className="text-xs text-gray-500 dark:text-gray-400 hover:text-[#d61353] transition px-3 py-1.5 rounded-lg hover:bg-gray-50 dark:hover:bg-gray-700">
              Réinitialiser les filtres
            </button>
          </div>
        </div>
      )}

      {/* Table */}
      <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-100 dark:border-gray-700 shadow-sm overflow-hidden">
        {loading ? (
          <div className="flex flex-col items-center justify-center py-16 gap-3">
            <div className="w-8 h-8 border-4 border-[#d61353]/20 border-t-[#d61353] rounded-full animate-spin" />
            <p className="text-sm text-gray-400">Chargement des prestataires...</p>
          </div>
        ) : prestataires.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-16 gap-3">
            <div className="w-14 h-14 rounded-2xl bg-gray-100 dark:bg-gray-700 flex items-center justify-center">
              <Users className="w-7 h-7 text-gray-300 dark:text-gray-500" />
            </div>
            <p className="text-sm text-gray-500 dark:text-gray-400">Aucun prestataire trouvé</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full tableau-cartes">
              <thead>
                <tr className="border-b border-gray-100 dark:border-gray-700 bg-gray-50/70 dark:bg-gray-700/30">
                  {["Prestataire", "Contact", "Service", "Plaque", "Activité", "Contrat", "Dispo", "Actions"].map(h => (
                    <th key={h} className="px-4 py-3 text-left text-xs font-semibold text-gray-500 dark:text-gray-400 uppercase tracking-wider">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-50 dark:divide-gray-700/50">
                {prestataires.map((p) => (
                  <tr key={p.id_prestataire} className="hover:bg-gray-50/70 dark:hover:bg-gray-700/20 transition-colors">
                    <td data-titre className="px-4 py-3.5">
                      <div className="flex items-center gap-3">
                        <div className="w-9 h-9 rounded-full bg-[#d61353]/10 flex items-center justify-center shrink-0">
                          <span className="text-sm font-bold text-[#d61353]">{p.nom[0]?.toUpperCase()}</span>
                        </div>
                        <div>
                          <p className="text-sm font-semibold text-gray-900 dark:text-white">{p.nom} {p.prenom}</p>
                          {p.id_verification && <p className="text-xs text-gray-400">#{p.id_verification}</p>}
                        </div>
                      </div>
                    </td>
                    <td data-label="Contact" className="px-4 py-3.5 text-sm text-gray-600 dark:text-gray-300">{p.contact ?? "—"}</td>
                    <td data-label="Service" className="px-4 py-3.5"><div>
                      {p.service?.nom ? (
                        <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-orange-50 text-orange-700 dark:bg-orange-900/20 dark:text-orange-400 ring-1 ring-orange-200 dark:ring-orange-800">
                          {p.service.nom}
                        </span>
                      ) : <span className="text-gray-400 text-sm">—</span>}
                      {(p.services_secondaires?.length ?? 0) > 0 && (
                        <p className="text-xs text-gray-400 mt-1" title="Services secondaires">
                          + {p.services_secondaires!.map((s) => s.service.nom).join(", ")}
                        </p>
                      )}
                    </div></td>
                    <td data-label="Plaque" className="px-4 py-3.5 text-sm text-gray-500 dark:text-gray-400">
                      {p.plaque ? (
                        <span className="font-mono font-medium text-gray-700 dark:text-gray-300">{p.plaque}</span>
                      ) : "—"}
                    </td>
                    {/* Colonne Activité (Actif / Passif) */}
                    <td data-label="Activité" className="px-4 py-3.5">
                      {p.statut_activite === "ACTIF" ? (
                        <div className="flex flex-col items-start">
                          <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-emerald-50 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-400 ring-1 ring-emerald-200 dark:ring-emerald-800">
                            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                            Actif
                          </span>
                          <span className="text-[11px] text-gray-400 mt-0.5">
                            {p.jours_inactivite === 0 ? "En cours / Récent" : `Il y a ${p.jours_inactivite}j`}
                          </span>
                        </div>
                      ) : (
                        <div className="flex flex-col items-start">
                          <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-gray-100 text-gray-600 dark:bg-gray-700 dark:text-gray-300 ring-1 ring-gray-200 dark:ring-gray-600">
                            <span className="w-1.5 h-1.5 rounded-full bg-gray-400" />
                            Passif
                          </span>
                          <span className="text-[11px] text-gray-400 mt-0.5">
                            {p.jours_inactivite ? `Inactif +${p.jours_inactivite}j` : "Inactif > 3 mois"}
                          </span>
                        </div>
                      )}
                    </td>
                    <td data-label="Contrat" className="px-4 py-3.5">
                      <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium ring-1 ${p.contrat_valide ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-400 ring-emerald-200 dark:ring-emerald-800" : "bg-red-50 text-red-600 dark:bg-red-900/30 dark:text-red-400 ring-red-200 dark:ring-red-800"}`}>
                        {p.contrat_valide ? "✓ Validé" : "✗ Non"}
                      </span>
                    </td>
                    <td data-label="Dispo" className="px-4 py-3.5">
                      <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium ring-1 ${p.disponible ? "bg-blue-50 text-blue-700 dark:bg-blue-900/30 dark:text-blue-400 ring-blue-200 dark:ring-blue-800" : "bg-gray-100 text-gray-500 dark:bg-gray-700 dark:text-gray-400 ring-gray-200 dark:ring-gray-600"}`}>
                        {p.disponible ? "Disponible" : "Indispo"}
                      </span>
                    </td>
                    <td data-actions className="px-4 py-3.5">
                      <div className="flex items-center gap-1.5">
                        <Link href={`/prestataires/${p.id_prestataire}`}>
                          <button title="Voir" aria-label="Voir" className="p-1.5 rounded-lg bg-emerald-50 dark:bg-emerald-900/20 text-emerald-600 dark:text-emerald-400 hover:bg-emerald-100 dark:hover:bg-emerald-900/40 transition">
                            <Eye className="w-4 h-4" />
                          </button>
                        </Link>
                        {canEdit && (
                          <button title="Modifier" aria-label="Modifier" onClick={() => ouvrirModification(p.id_prestataire)} disabled={editLoadingId !== null} className="p-1.5 rounded-lg bg-blue-50 dark:bg-blue-900/20 text-blue-600 dark:text-blue-400 hover:bg-blue-100 dark:hover:bg-blue-900/40 disabled:opacity-50 transition">
                            <Pencil className={`w-4 h-4 ${editLoadingId === p.id_prestataire ? "animate-pulse" : ""}`} />
                          </button>
                        )}
                        {canWrite && (
                          <>
                            <button title="Photos" aria-label="Photos" onClick={() => { setPrestaireForPhoto(p); setIsPhotoModalOpen(true); }} className="p-1.5 rounded-lg bg-purple-50 dark:bg-purple-900/20 text-purple-600 dark:text-purple-400 hover:bg-purple-100 dark:hover:bg-purple-900/40 transition">
                              <Camera className="w-4 h-4" />
                            </button>
                            <button title="Documents" aria-label="Documents" onClick={() => { setPrestaireForFile(p); setIsFileModalOpen(true); }} className="p-1.5 rounded-lg bg-orange-50 dark:bg-orange-900/20 text-orange-600 dark:text-orange-400 hover:bg-orange-100 dark:hover:bg-orange-900/40 transition">
                              <FileText className="w-4 h-4" />
                            </button>
                          </>
                        )}
                        {canDelete && (
                          <button title="Supprimer" aria-label="Supprimer" onClick={() => { setPrestaireToDelete(p); setIsDeleteOpen(true); }} className="p-1.5 rounded-lg bg-red-50 dark:bg-red-900/20 text-red-500 dark:text-red-400 hover:bg-red-100 dark:hover:bg-red-900/40 transition">
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {viewFromUrl === 'all' && totalPages > 1 && <div className="border-t border-gray-100 dark:border-gray-700"><Paginate pages={totalPages} currentPage={page} /></div>}
          </div>
        )}
      </div>

      <AddPrestaireModal isOpen={isModalOpen} onClose={() => setIsModalOpen(false)} onAddPrestataire={handleAddPrestataire} />
      {prestaireToEdit && <EditPrestaireModal isOpen={isEditModalOpen} prestataire={prestaireToEdit as any} services={services} onClose={() => setIsEditModalOpen(false)} onEditPrestataire={handleEditPrestataire} />}
      {prestaireForPhoto && (
        <QuickAddPhotoModal 
          isOpen={isPhotoModalOpen} 
          prestataireId={prestaireForPhoto.id_prestataire} 
          onClose={() => { setIsPhotoModalOpen(false); setPrestaireForPhoto(null); }} 
          onPhotosAdded={() => { setIsPhotoModalOpen(false); setPrestaireForPhoto(null); fetchPrestataires(); }} 
        />
      )}
      {prestaireForFile && (
        <QuickAddFileModal 
          isOpen={isFileModalOpen} 
          prestataireId={prestaireForFile.id_prestataire} 
          onClose={() => { setIsFileModalOpen(false); setPrestaireForFile(null); }} 
          onFilesAdded={() => { setIsFileModalOpen(false); setPrestaireForFile(null); fetchPrestataires(); }} 
        />
      )}
      <DeletePrestaireModal isOpen={isDeleteOpen} prestataire={prestaireToDelete} onClose={() => { setIsDeleteOpen(false); setPrestaireToDelete(null); }} onConfirm={handleDeletePrestataire} />
    </div>
  )
}
