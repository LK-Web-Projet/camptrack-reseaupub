"use client"

import { useState, useEffect, useCallback } from "react"
import { useRouter } from "next/navigation"
import Link from "next/link"
import {
  ArrowLeft,
  AlertTriangle,
  CheckCircle2,
  Clock,
  Briefcase,
  User,
  Calendar,
  CalendarCheck,
  Pencil,
  Trash2,
  RefreshCw,
  BookOpen,
} from "lucide-react"
import { useAuth } from "@/app/context/AuthContext"
import { toast } from "react-toastify"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import EditDysfonctionnementModal from "./EditDysfonctionnementModal"
import DeleteDysfonctionnementModal from "./DeleteDysfonctionnementModal"

interface Service {
  id_service: string
  nom: string
  description?: string
}

interface UserInfo {
  id_user: string
  nom: string
  prenom: string
}

interface Dysfonctionnement {
  id_dysfonctionnement: string
  titre: string
  description: string
  statut: "OUVERT" | "EN_COURS" | "RESOLU"
  priorite: "FAIBLE" | "MOYENNE" | "ELEVEE" | "CRITIQUE"
  solution?: string | null
  date_occurrence: string
  date_resolution?: string | null
  created_at: string
  updated_at: string
  service?: Service | null
  createur?: UserInfo | null
  modificateur?: UserInfo | null
}

const STATUT_CONFIG = {
  OUVERT: { label: "Ouvert", color: "bg-red-100 text-red-700 dark:bg-red-900/30 dark:text-red-400", icon: AlertTriangle },
  EN_COURS: { label: "En cours", color: "bg-yellow-100 text-yellow-700 dark:bg-yellow-900/30 dark:text-yellow-400", icon: Clock },
  RESOLU: { label: "Résolu", color: "bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-400", icon: CheckCircle2 },
}

const PRIORITE_CONFIG = {
  FAIBLE: { label: "Faible", color: "bg-gray-100 text-gray-600 dark:bg-gray-700 dark:text-gray-300" },
  MOYENNE: { label: "Moyenne", color: "bg-blue-100 text-blue-700 dark:bg-blue-900/30 dark:text-blue-400" },
  ELEVEE: { label: "Élevée", color: "bg-orange-100 text-orange-700 dark:bg-orange-900/30 dark:text-orange-400" },
  CRITIQUE: { label: "Critique", color: "bg-red-100 text-red-700 dark:bg-red-900/30 dark:text-red-400" },
}

function formatDate(date: string) {
  return new Date(date).toLocaleDateString("fr-FR", {
    day: "2-digit",
    month: "long",
    year: "numeric",
  })
}

function formatDateTime(date: string) {
  return new Date(date).toLocaleString("fr-FR", {
    day: "2-digit",
    month: "long",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  })
}

export default function DetailDysfonctionnement({ id }: { id: string }) {
  const { apiClient } = useAuth()
  const router = useRouter()
  const [data, setData] = useState<Dysfonctionnement | null>(null)
  const [services, setServices] = useState<Service[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [isEditOpen, setIsEditOpen] = useState(false)
  const [isDeleteOpen, setIsDeleteOpen] = useState(false)

  const fetchDetail = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const res = await apiClient(`/api/dysfonctionnements/${id}`)
      if (!res.ok) {
        const body = await res.json().catch(() => ({})) as Record<string, unknown>
        throw new Error(typeof body?.error === "string" ? body.error : `Erreur ${res.status}`)
      }
      const json = await res.json()
      setData(json)
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : "Erreur lors du chargement"
      setError(message)
      toast.error(message)
    } finally {
      setLoading(false)
    }
  }, [apiClient, id])

  useEffect(() => {
    fetchDetail()
    const fetchServices = async () => {
      try {
        const res = await apiClient("/api/services?page=1&limit=100")
        if (res.ok) {
          const json = await res.json()
          setServices(json.services || [])
        }
      } catch { /* ignore */ }
    }
    fetchServices()
  }, [fetchDetail, apiClient])

  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center h-64">
        <div className="w-10 h-10 border-4 border-[#d61353]/30 border-t-[#d61353] rounded-full animate-spin" />
        <p className="mt-3 text-gray-500">Chargement...</p>
      </div>
    )
  }

  if (error || !data) {
    return (
      <div className="p-6 text-center">
        <p className="text-red-500 mb-4">{error || "Dysfonctionnement introuvable"}</p>
        <Link href="/dysfonctionnements">
          <button className="flex items-center gap-2 mx-auto text-[#d61353] hover:underline">
            <ArrowLeft className="w-4 h-4" /> Retour à la liste
          </button>
        </Link>
      </div>
    )
  }

  const statut = STATUT_CONFIG[data.statut]
  const priorite = PRIORITE_CONFIG[data.priorite]
  const StatutIcon = statut.icon

  return (
    <div className="p-6 max-w-4xl mx-auto space-y-6">
      {/* HEADER */}
      <div className="flex items-center justify-between">
        <Link href="/dysfonctionnements">
          <button className="flex items-center gap-2 text-gray-500 hover:text-[#d61353] transition text-sm">
            <ArrowLeft className="w-4 h-4" />
            Retour à la liste
          </button>
        </Link>
        <div className="flex items-center gap-2">
          <button
            onClick={fetchDetail}
            className="p-2 rounded-lg bg-gray-100 dark:bg-gray-800 hover:bg-gray-200 dark:hover:bg-gray-700 transition"
            title="Rafraîchir"
          >
            <RefreshCw className="w-4 h-4 text-gray-500" />
          </button>
          <button
            onClick={() => setIsEditOpen(true)}
            className="flex items-center gap-2 px-3 py-2 rounded-lg bg-blue-50 dark:bg-blue-900/30 text-blue-600 dark:text-blue-400 hover:bg-blue-100 transition text-sm"
          >
            <Pencil className="w-4 h-4" />
            Modifier
          </button>
          <button
            onClick={() => setIsDeleteOpen(true)}
            className="flex items-center gap-2 px-3 py-2 rounded-lg bg-red-50 dark:bg-red-900/30 text-red-600 dark:text-red-400 hover:bg-red-100 transition text-sm"
          >
            <Trash2 className="w-4 h-4" />
            Supprimer
          </button>
        </div>
      </div>

      {/* TITRE + BADGES */}
      <div className="bg-white dark:bg-gray-900 rounded-2xl shadow-md border border-gray-100 dark:border-gray-800 p-6">
        <div className="flex items-start gap-4">
          <div className={`p-3 rounded-xl ${data.statut === "RESOLU" ? "bg-green-100 dark:bg-green-900/30" : data.statut === "EN_COURS" ? "bg-yellow-100 dark:bg-yellow-900/30" : "bg-red-100 dark:bg-red-900/30"}`}>
            <StatutIcon className={`w-6 h-6 ${data.statut === "RESOLU" ? "text-green-600" : data.statut === "EN_COURS" ? "text-yellow-600" : "text-red-600"}`} />
          </div>
          <div className="flex-1 min-w-0">
            <h1 className="text-xl font-bold text-gray-900 dark:text-white mb-2">{data.titre}</h1>
            <div className="flex flex-wrap gap-2">
              <span className={`px-3 py-1 rounded-full text-xs font-semibold ${statut.color}`}>
                {statut.label}
              </span>
              <span className={`px-3 py-1 rounded-full text-xs font-semibold ${priorite.color}`}>
                Priorité : {priorite.label}
              </span>
              {data.service && (
                <span className="px-3 py-1 rounded-full text-xs font-semibold bg-purple-100 text-purple-700 dark:bg-purple-900/30 dark:text-purple-400">
                  {data.service.nom}
                </span>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* GRILLE PRINCIPALE */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">

        {/* DESCRIPTION DU PROBLÈME */}
        <Card className="md:col-span-2 dark:bg-gray-900 dark:border-gray-800">
          <CardHeader className="pb-3">
            <CardTitle className="flex items-center gap-2 text-base text-red-600">
              <AlertTriangle className="w-5 h-5" />
              Description du problème
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-gray-700 dark:text-gray-300 text-sm leading-relaxed whitespace-pre-wrap">
              {data.description}
            </p>
          </CardContent>
        </Card>

        {/* SOLUTION */}
        <Card className={`md:col-span-2 dark:bg-gray-900 dark:border-gray-800 ${data.solution ? "border-green-300 dark:border-green-700" : "border-dashed"}`}>
          <CardHeader className="pb-3">
            <CardTitle className={`flex items-center gap-2 text-base ${data.solution ? "text-green-600" : "text-gray-400"}`}>
              <BookOpen className="w-5 h-5" />
              Solution apportée
            </CardTitle>
          </CardHeader>
          <CardContent>
            {data.solution ? (
              <div className="bg-green-50 dark:bg-green-900/20 rounded-xl p-4">
                <p className="text-gray-700 dark:text-gray-300 text-sm leading-relaxed whitespace-pre-wrap">
                  {data.solution}
                </p>
              </div>
            ) : (
              <div className="text-center py-6 text-gray-400">
                <BookOpen className="w-10 h-10 mx-auto mb-2 opacity-30" />
                <p className="text-sm">Aucune solution enregistrée pour le moment.</p>
                <button
                  onClick={() => setIsEditOpen(true)}
                  className="mt-3 text-sm text-[#d61353] hover:underline"
                >
                  Ajouter une solution
                </button>
              </div>
            )}
          </CardContent>
        </Card>

        {/* INFORMATIONS GÉNÉRALES */}
        <Card className="dark:bg-gray-900 dark:border-gray-800">
          <CardHeader className="pb-3">
            <CardTitle className="flex items-center gap-2 text-base text-gray-700 dark:text-gray-300">
              <Briefcase className="w-5 h-5" />
              Informations générales
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex items-start gap-3">
              <Briefcase className="w-4 h-4 text-gray-400 mt-0.5 shrink-0" />
              <div>
                <p className="text-xs text-gray-400 font-medium">Service concerné</p>
                <p className="text-sm text-gray-800 dark:text-gray-200 font-semibold">
                  {data.service?.nom ?? <span className="text-gray-400 font-normal italic">Non spécifié</span>}
                </p>
                {data.service?.description && (
                  <p className="text-xs text-gray-400 mt-0.5">{data.service.description}</p>
                )}
              </div>
            </div>

            <div className="flex items-start gap-3">
              <AlertTriangle className="w-4 h-4 text-gray-400 mt-0.5 shrink-0" />
              <div>
                <p className="text-xs text-gray-400 font-medium">Statut actuel</p>
                <span className={`inline-block mt-1 px-2 py-0.5 rounded-full text-xs font-semibold ${statut.color}`}>
                  {statut.label}
                </span>
              </div>
            </div>

            <div className="flex items-start gap-3">
              <AlertTriangle className="w-4 h-4 text-gray-400 mt-0.5 shrink-0" />
              <div>
                <p className="text-xs text-gray-400 font-medium">Niveau de priorité</p>
                <span className={`inline-block mt-1 px-2 py-0.5 rounded-full text-xs font-semibold ${priorite.color}`}>
                  {priorite.label}
                </span>
              </div>
            </div>
          </CardContent>
        </Card>

        {/* DATES */}
        <Card className="dark:bg-gray-900 dark:border-gray-800">
          <CardHeader className="pb-3">
            <CardTitle className="flex items-center gap-2 text-base text-gray-700 dark:text-gray-300">
              <Calendar className="w-5 h-5" />
              Chronologie
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex items-start gap-3">
              <Calendar className="w-4 h-4 text-red-400 mt-0.5 shrink-0" />
              <div>
                <p className="text-xs text-gray-400 font-medium">Date d&apos;occurrence</p>
                <p className="text-sm text-gray-800 dark:text-gray-200 font-semibold">
                  {formatDate(data.date_occurrence)}
                </p>
              </div>
            </div>

            {data.date_resolution && (
              <div className="flex items-start gap-3">
                <CalendarCheck className="w-4 h-4 text-green-500 mt-0.5 shrink-0" />
                <div>
                  <p className="text-xs text-gray-400 font-medium">Date de résolution</p>
                  <p className="text-sm text-green-600 dark:text-green-400 font-semibold">
                    {formatDate(data.date_resolution)}
                  </p>
                </div>
              </div>
            )}

            <div className="flex items-start gap-3">
              <Clock className="w-4 h-4 text-gray-400 mt-0.5 shrink-0" />
              <div>
                <p className="text-xs text-gray-400 font-medium">Signalé le</p>
                <p className="text-sm text-gray-600 dark:text-gray-400">
                  {formatDateTime(data.created_at)}
                </p>
              </div>
            </div>

            <div className="flex items-start gap-3">
              <Clock className="w-4 h-4 text-gray-400 mt-0.5 shrink-0" />
              <div>
                <p className="text-xs text-gray-400 font-medium">Dernière modification</p>
                <p className="text-sm text-gray-600 dark:text-gray-400">
                  {formatDateTime(data.updated_at)}
                </p>
              </div>
            </div>
          </CardContent>
        </Card>

        {/* RESPONSABLES */}
        <Card className="md:col-span-2 dark:bg-gray-900 dark:border-gray-800">
          <CardHeader className="pb-3">
            <CardTitle className="flex items-center gap-2 text-base text-gray-700 dark:text-gray-300">
              <User className="w-5 h-5" />
              Personnes impliquées
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="flex items-center gap-3 p-3 rounded-xl bg-gray-50 dark:bg-gray-800">
                <div className="w-9 h-9 rounded-full bg-[#d61353]/10 flex items-center justify-center shrink-0">
                  <User className="w-4 h-4 text-[#d61353]" />
                </div>
                <div>
                  <p className="text-xs text-gray-400 font-medium">Signalé par</p>
                  <p className="text-sm font-semibold text-gray-800 dark:text-gray-200">
                    {data.createur
                      ? `${data.createur.prenom} ${data.createur.nom}`
                      : <span className="text-gray-400 font-normal italic">Inconnu</span>
                    }
                  </p>
                </div>
              </div>

              {data.modificateur && (
                <div className="flex items-center gap-3 p-3 rounded-xl bg-gray-50 dark:bg-gray-800">
                  <div className="w-9 h-9 rounded-full bg-blue-100 dark:bg-blue-900/30 flex items-center justify-center shrink-0">
                    <Pencil className="w-4 h-4 text-blue-500" />
                  </div>
                  <div>
                    <p className="text-xs text-gray-400 font-medium">Dernière modification par</p>
                    <p className="text-sm font-semibold text-gray-800 dark:text-gray-200">
                      {`${data.modificateur.prenom} ${data.modificateur.nom}`}
                    </p>
                  </div>
                </div>
              )}
            </div>
          </CardContent>
        </Card>

      </div>

      {/* MODALS */}
      {data && (
        <EditDysfonctionnementModal
          isOpen={isEditOpen}
          dysfonctionnement={data}
          services={services}
          onClose={() => setIsEditOpen(false)}
          onSuccess={() => { setIsEditOpen(false); fetchDetail() }}
        />
      )}

      {data && (
        <DeleteDysfonctionnementModal
          isOpen={isDeleteOpen}
          dysfonctionnement={data}
          onClose={() => setIsDeleteOpen(false)}
          onSuccess={() => { setIsDeleteOpen(false); router.push("/dysfonctionnements") }}
        />
      )}
    </div>
  )
}
