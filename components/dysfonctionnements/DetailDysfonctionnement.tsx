"use client"

import { chargerToutesLesPages } from "@/lib/utils/toutesLesPages"
import { useState, useEffect, useCallback } from "react"
import { useRouter } from "next/navigation"
import Link from "next/link"
import {
  ArrowLeft, AlertTriangle, CheckCircle2, Clock, Briefcase,
  User, Calendar, CalendarCheck, Pencil, Trash2, BookOpen,
} from "lucide-react"
import { useAuth } from "@/app/context/AuthContext"
import { toast } from "react-toastify"
import EditDysfonctionnementModal from "./EditDysfonctionnementModal"
import DeleteDysfonctionnementModal from "./DeleteDysfonctionnementModal"

interface Service { id_service: string; nom: string; description?: string }
interface UserInfo { id_user: string; nom: string; prenom: string }
interface Dysfonctionnement {
  id_dysfonctionnement: string; titre: string; description: string;
  statut: "OUVERT" | "EN_COURS" | "RESOLU";
  priorite: "FAIBLE" | "MOYENNE" | "ELEVEE" | "CRITIQUE";
  solution?: string | null; date_occurrence: string; date_resolution?: string | null;
  created_at: string; updated_at: string;
  service?: Service | null; createur?: UserInfo | null; modificateur?: UserInfo | null;
}

const STATUT_CONFIG = {
  OUVERT:   { label: "Ouvert",   className: "bg-red-50 text-red-700 ring-1 ring-red-200 dark:bg-red-900/30 dark:text-red-400 dark:ring-red-800",    icon: AlertTriangle, accent: "bg-red-50 dark:bg-red-900/20",    iconClass: "text-red-600 dark:text-red-400" },
  EN_COURS: { label: "En cours", className: "bg-amber-50 text-amber-700 ring-1 ring-amber-200 dark:bg-amber-900/30 dark:text-amber-400 dark:ring-amber-800", icon: Clock,          accent: "bg-amber-50 dark:bg-amber-900/20", iconClass: "text-amber-600 dark:text-amber-400" },
  RESOLU:   { label: "Résolu",   className: "bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200 dark:bg-emerald-900/30 dark:text-emerald-400 dark:ring-emerald-800", icon: CheckCircle2,   accent: "bg-emerald-50 dark:bg-emerald-900/20", iconClass: "text-emerald-600 dark:text-emerald-400" },
}

const PRIORITE_CONFIG = {
  FAIBLE:   { label: "Faible",   className: "bg-gray-100 text-gray-600 ring-1 ring-gray-200 dark:bg-gray-700 dark:text-gray-300 dark:ring-gray-600" },
  MOYENNE:  { label: "Moyenne",  className: "bg-blue-50 text-blue-700 ring-1 ring-blue-200 dark:bg-blue-900/30 dark:text-blue-400 dark:ring-blue-800" },
  ELEVEE:   { label: "Élevée",   className: "bg-orange-50 text-orange-700 ring-1 ring-orange-200 dark:bg-orange-900/30 dark:text-orange-400 dark:ring-orange-800" },
  CRITIQUE: { label: "Critique", className: "bg-red-50 text-red-700 ring-1 ring-red-200 dark:bg-red-900/30 dark:text-red-400 dark:ring-red-800" },
}

const fmtDate = (d: string) => new Date(d).toLocaleDateString("fr-FR", { day: "2-digit", month: "long", year: "numeric" })
const fmtDateTime = (d: string) => new Date(d).toLocaleString("fr-FR", { day: "2-digit", month: "long", year: "numeric", hour: "2-digit", minute: "2-digit" })

export default function DetailDysfonctionnement({ id }: { id: string }) {
  const { apiClient, hasPermission } = useAuth()
  // Même permission que PUT/DELETE /api/dysfonctionnements/[id]
  const peutGerer = hasPermission("dysfonctionnements.validation")
  const router = useRouter()
  const [data, setData] = useState<Dysfonctionnement | null>(null)
  const [services, setServices] = useState<Service[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [isEditOpen, setIsEditOpen] = useState(false)
  const [isDeleteOpen, setIsDeleteOpen] = useState(false)

  const fetchDetail = useCallback(async () => {
    setLoading(true); setError(null)
    try {
      const res = await apiClient(`/api/dysfonctionnements/${id}`)
      if (!res.ok) { const b = await res.json().catch(() => ({})) as Record<string, unknown>; throw new Error(typeof b?.error === "string" ? b.error : `Erreur ${res.status}`) }
      setData(await res.json())
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Erreur lors du chargement"
      setError(msg); toast.error(msg)
    } finally { setLoading(false) }
  }, [apiClient, id])

  useEffect(() => {
    fetchDetail()
    const fetchServices = async () => {
      try {
        const tous = await chargerToutesLesPages<any>(apiClient, "/api/services", "services")
        if (tous) setServices(tous)
      } catch { /* ignore */ }
    }
    fetchServices()
  }, [fetchDetail, apiClient])

  if (loading) return (
    <div className="flex flex-col items-center justify-center py-24 gap-3">
      <div className="w-10 h-10 border-4 border-[#d61353]/20 border-t-[#d61353] rounded-full animate-spin" />
      <p className="text-sm text-gray-400">Chargement...</p>
    </div>
  )

  if (error || !data) return (
    <div className="flex flex-col items-center justify-center py-24 gap-3">
      <p className="text-sm text-red-500">{error || "Dysfonctionnement introuvable"}</p>
      <Link href="/dysfonctionnements" className="text-sm text-[#d61353] hover:underline flex items-center gap-1">
        <ArrowLeft className="w-4 h-4" /> Retour
      </Link>
    </div>
  )

  const statut = STATUT_CONFIG[data.statut]
  const priorite = PRIORITE_CONFIG[data.priorite]
  const StatutIcon = statut.icon

  return (
    <div className="min-h-screen bg-gray-50 dark:bg-gray-900 p-4 sm:p-6 space-y-5 max-w-4xl mx-auto">

      {/* Header */}
      <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-100 dark:border-gray-700 shadow-sm p-4">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <Link href="/dysfonctionnements" className="flex items-center justify-center w-9 h-9 rounded-lg bg-gray-100 dark:bg-gray-700 text-gray-500 hover:bg-gray-200 dark:hover:bg-gray-600 transition shrink-0">
              <ArrowLeft className="w-4 h-4" />
            </Link>
            <div className="min-w-0">
              <p className="text-xs text-gray-400">Détail dysfonctionnement</p>
              <h1 className="text-sm font-bold text-gray-900 dark:text-white truncate">{data.titre}</h1>
            </div>
          </div>
          {peutGerer && (
          <div className="flex items-center gap-2 shrink-0">
            <button onClick={() => setIsEditOpen(true)} className="flex items-center gap-1.5 px-3 h-8 rounded-lg bg-blue-50 dark:bg-blue-900/20 text-blue-600 dark:text-blue-400 hover:bg-blue-100 dark:hover:bg-blue-900/40 text-xs font-medium transition">
              <Pencil className="w-3.5 h-3.5" /> Modifier
            </button>
            <button onClick={() => setIsDeleteOpen(true)} className="flex items-center gap-1.5 px-3 h-8 rounded-lg bg-red-50 dark:bg-red-900/20 text-red-500 dark:text-red-400 hover:bg-red-100 dark:hover:bg-red-900/40 text-xs font-medium transition">
              <Trash2 className="w-3.5 h-3.5" /> Supprimer
            </button>
          </div>
          )}
        </div>
      </div>

      {/* Hero */}
      <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-100 dark:border-gray-700 shadow-sm p-5">
        <div className="flex items-start gap-4">
          <div className={`w-14 h-14 rounded-2xl flex items-center justify-center shrink-0 ${statut.accent}`}>
            <StatutIcon className={`w-7 h-7 ${statut.iconClass}`} />
          </div>
          <div className="flex-1 min-w-0">
            <h2 className="text-base font-bold text-gray-900 dark:text-white mb-2">{data.titre}</h2>
            <div className="flex flex-wrap gap-2">
              <span className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold ${statut.className}`}>
                <StatutIcon className="w-3 h-3" /> {statut.label}
              </span>
              <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold ${priorite.className}`}>
                Priorité: {priorite.label}
              </span>
              {data.service && (
                <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold bg-violet-50 text-violet-700 ring-1 ring-violet-200 dark:bg-violet-900/30 dark:text-violet-400 dark:ring-violet-800">
                  {data.service.nom}
                </span>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Main grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">

        {/* Description */}
        <div className="md:col-span-2 bg-white dark:bg-gray-800 rounded-xl border border-gray-100 dark:border-gray-700 shadow-sm p-5">
          <div className="flex items-center gap-2 mb-3">
            <AlertTriangle className="w-4 h-4 text-red-500" />
            <h3 className="text-sm font-bold text-gray-800 dark:text-white">Description du problème</h3>
          </div>
          <p className="text-sm text-gray-700 dark:text-gray-300 leading-relaxed whitespace-pre-wrap">{data.description}</p>
        </div>

        {/* Solution */}
        <div className={`md:col-span-2 bg-white dark:bg-gray-800 rounded-xl border shadow-sm p-5 ${data.solution ? "border-emerald-200 dark:border-emerald-800" : "border-gray-100 dark:border-gray-700 border-dashed"}`}>
          <div className="flex items-center gap-2 mb-3">
            <BookOpen className={`w-4 h-4 ${data.solution ? "text-emerald-600 dark:text-emerald-400" : "text-gray-400"}`} />
            <h3 className={`text-sm font-bold ${data.solution ? "text-gray-800 dark:text-white" : "text-gray-400"}`}>Solution apportée</h3>
          </div>
          {data.solution ? (
            <div className="bg-emerald-50 dark:bg-emerald-900/20 rounded-xl p-4">
              <p className="text-sm text-gray-700 dark:text-gray-300 leading-relaxed whitespace-pre-wrap">{data.solution}</p>
            </div>
          ) : (
            <div className="flex flex-col items-center py-6 gap-2 text-gray-400">
              <BookOpen className="w-8 h-8 opacity-30" />
              <p className="text-sm">Aucune solution enregistrée</p>
              <button onClick={() => setIsEditOpen(true)} className="text-sm text-[#d61353] hover:underline mt-1">Ajouter une solution</button>
            </div>
          )}
        </div>

        {/* Infos générales */}
        <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-100 dark:border-gray-700 shadow-sm p-5">
          <div className="flex items-center gap-2 mb-4">
            <Briefcase className="w-4 h-4 text-[#d61353]" />
            <h3 className="text-sm font-bold text-gray-800 dark:text-white">Informations générales</h3>
          </div>
          <div className="space-y-3">
            <div className="flex items-start gap-3 p-3 rounded-xl bg-gray-50 dark:bg-gray-700/30">
              <div className="w-8 h-8 rounded-lg bg-violet-50 dark:bg-violet-900/20 flex items-center justify-center shrink-0">
                <Briefcase className="w-3.5 h-3.5 text-violet-600 dark:text-violet-400" />
              </div>
              <div>
                <p className="text-[11px] font-medium text-gray-400 uppercase tracking-wider">Service</p>
                <p className="text-sm font-semibold text-gray-800 dark:text-gray-100 mt-0.5">
                  {data.service?.nom ?? <span className="italic font-normal text-gray-400">Non spécifié</span>}
                </p>
                {data.service?.description && <p className="text-xs text-gray-400 mt-0.5">{data.service.description}</p>}
              </div>
            </div>
            <div className="flex items-start gap-3 p-3 rounded-xl bg-gray-50 dark:bg-gray-700/30">
              <div className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${statut.accent}`}>
                <StatutIcon className={`w-3.5 h-3.5 ${statut.iconClass}`} />
              </div>
              <div>
                <p className="text-[11px] font-medium text-gray-400 uppercase tracking-wider">Statut</p>
                <span className={`inline-flex items-center gap-1 mt-1 px-2 py-0.5 rounded-full text-xs font-semibold ${statut.className}`}>{statut.label}</span>
              </div>
            </div>
            <div className="flex items-start gap-3 p-3 rounded-xl bg-gray-50 dark:bg-gray-700/30">
              <div className="w-8 h-8 rounded-lg bg-gray-100 dark:bg-gray-700 flex items-center justify-center shrink-0">
                <AlertTriangle className="w-3.5 h-3.5 text-gray-500" />
              </div>
              <div>
                <p className="text-[11px] font-medium text-gray-400 uppercase tracking-wider">Priorité</p>
                <span className={`inline-flex items-center mt-1 px-2 py-0.5 rounded-full text-xs font-semibold ${priorite.className}`}>{priorite.label}</span>
              </div>
            </div>
          </div>
        </div>

        {/* Chronologie */}
        <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-100 dark:border-gray-700 shadow-sm p-5">
          <div className="flex items-center gap-2 mb-4">
            <Calendar className="w-4 h-4 text-[#d61353]" />
            <h3 className="text-sm font-bold text-gray-800 dark:text-white">Chronologie</h3>
          </div>
          <div className="space-y-3">
            <div className="flex items-start gap-3 p-3 rounded-xl bg-gray-50 dark:bg-gray-700/30">
              <div className="w-8 h-8 rounded-lg bg-red-50 dark:bg-red-900/20 flex items-center justify-center shrink-0">
                <Calendar className="w-3.5 h-3.5 text-red-500" />
              </div>
              <div>
                <p className="text-[11px] font-medium text-gray-400 uppercase tracking-wider">Date d&apos;occurrence</p>
                <p className="text-sm font-semibold text-gray-800 dark:text-gray-100 mt-0.5">{fmtDate(data.date_occurrence)}</p>
              </div>
            </div>
            {data.date_resolution && (
              <div className="flex items-start gap-3 p-3 rounded-xl bg-emerald-50 dark:bg-emerald-900/10">
                <div className="w-8 h-8 rounded-lg bg-emerald-100 dark:bg-emerald-900/30 flex items-center justify-center shrink-0">
                  <CalendarCheck className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                </div>
                <div>
                  <p className="text-[11px] font-medium text-emerald-600 dark:text-emerald-400 uppercase tracking-wider">Date de résolution</p>
                  <p className="text-sm font-semibold text-emerald-700 dark:text-emerald-300 mt-0.5">{fmtDate(data.date_resolution)}</p>
                </div>
              </div>
            )}
            <div className="flex items-start gap-3 p-3 rounded-xl bg-gray-50 dark:bg-gray-700/30">
              <div className="w-8 h-8 rounded-lg bg-gray-100 dark:bg-gray-700 flex items-center justify-center shrink-0">
                <Clock className="w-3.5 h-3.5 text-gray-400" />
              </div>
              <div>
                <p className="text-[11px] font-medium text-gray-400 uppercase tracking-wider">Signalé le</p>
                <p className="text-sm font-semibold text-gray-800 dark:text-gray-100 mt-0.5">{fmtDateTime(data.created_at)}</p>
              </div>
            </div>
            <div className="flex items-start gap-3 p-3 rounded-xl bg-gray-50 dark:bg-gray-700/30">
              <div className="w-8 h-8 rounded-lg bg-gray-100 dark:bg-gray-700 flex items-center justify-center shrink-0">
                <Clock className="w-3.5 h-3.5 text-gray-400" />
              </div>
              <div>
                <p className="text-[11px] font-medium text-gray-400 uppercase tracking-wider">Dernière modification</p>
                <p className="text-sm font-semibold text-gray-800 dark:text-gray-100 mt-0.5">{fmtDateTime(data.updated_at)}</p>
              </div>
            </div>
          </div>
        </div>

        {/* Personnes */}
        <div className="md:col-span-2 bg-white dark:bg-gray-800 rounded-xl border border-gray-100 dark:border-gray-700 shadow-sm p-5">
          <div className="flex items-center gap-2 mb-4">
            <User className="w-4 h-4 text-[#d61353]" />
            <h3 className="text-sm font-bold text-gray-800 dark:text-white">Personnes impliquées</h3>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="flex items-center gap-3 p-3 rounded-xl bg-gray-50 dark:bg-gray-700/30">
              <div className="w-10 h-10 rounded-full bg-[#d61353]/10 flex items-center justify-center shrink-0 text-[#d61353] font-bold text-sm">
                {data.createur ? `${data.createur.prenom[0]}${data.createur.nom[0]}`.toUpperCase() : "?"}
              </div>
              <div>
                <p className="text-[11px] font-medium text-gray-400 uppercase tracking-wider">Signalé par</p>
                <p className="text-sm font-semibold text-gray-800 dark:text-gray-100">
                  {data.createur ? `${data.createur.prenom} ${data.createur.nom}` : <span className="italic font-normal text-gray-400">Inconnu</span>}
                </p>
              </div>
            </div>
            {data.modificateur && (
              <div className="flex items-center gap-3 p-3 rounded-xl bg-gray-50 dark:bg-gray-700/30">
                <div className="w-10 h-10 rounded-full bg-blue-50 dark:bg-blue-900/20 flex items-center justify-center shrink-0">
                  <Pencil className="w-4 h-4 text-blue-500 dark:text-blue-400" />
                </div>
                <div>
                  <p className="text-[11px] font-medium text-gray-400 uppercase tracking-wider">Modifié par</p>
                  <p className="text-sm font-semibold text-gray-800 dark:text-gray-100">
                    {`${data.modificateur.prenom} ${data.modificateur.nom}`}
                  </p>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Modals */}
      {data && (
        <EditDysfonctionnementModal isOpen={isEditOpen} dysfonctionnement={data} services={services} onClose={() => setIsEditOpen(false)} onSuccess={() => { setIsEditOpen(false); fetchDetail() }} />
      )}
      {data && (
        <DeleteDysfonctionnementModal isOpen={isDeleteOpen} dysfonctionnement={data} onClose={() => setIsDeleteOpen(false)} onSuccess={() => { setIsDeleteOpen(false); router.push("/dysfonctionnements") }} />
      )}
    </div>
  )
}
