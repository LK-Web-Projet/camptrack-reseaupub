"use client"

import { useState, useEffect, useCallback } from "react"
import { useRouter } from "next/navigation"
import Link from "next/link"
import {
  ArrowLeft,
  Phone,
  PhoneIncoming,
  PhoneOutgoing,
  User,
  Calendar,
  Clock,
  MessageSquare,
  FileText,
  Pencil,
  Trash2,
  RefreshCw,
  Timer,
} from "lucide-react"
import { useAuth } from "@/app/context/AuthContext"
import { toast } from "react-toastify"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import EditAppelModal from "./EditAppelModal"
import DeleteAppelModal from "./DeleteAppelModal"
import type { Appel } from "./AppelTable"

function formatDate(iso?: string | null) {
  if (!iso) return "—"
  return new Date(iso).toLocaleDateString("fr-FR", {
    day: "2-digit",
    month: "long",
    year: "numeric",
  })
}

function formatDateTime(iso?: string | null) {
  if (!iso) return "—"
  return new Date(iso).toLocaleString("fr-FR", {
    day: "2-digit",
    month: "long",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  })
}

function formatDuration(minutes?: number | null) {
  if (!minutes) return "—"
  if (minutes < 60) return `${minutes} min`
  const h = Math.floor(minutes / 60)
  const m = minutes % 60
  return m > 0 ? `${h}h ${m}min` : `${h}h`
}

export default function DetailAppel({ id }: { id: string }) {
  const { apiClient } = useAuth()
  const router = useRouter()
  const [appel, setAppel] = useState<Appel | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [isEditOpen, setIsEditOpen] = useState(false)
  const [isDeleteOpen, setIsDeleteOpen] = useState(false)

  const fetchAppel = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const res = await apiClient(`/api/appels/${id}`)
      if (!res.ok) {
        const body = await res.json().catch(() => ({})) as Record<string, unknown>
        throw new Error(typeof body.error === "string" ? body.error : `Erreur ${res.status}`)
      }
      setAppel(await res.json())
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Erreur de chargement"
      setError(msg)
      toast.error(msg)
    } finally {
      setLoading(false)
    }
  }, [apiClient, id])

  useEffect(() => { fetchAppel() }, [fetchAppel])

  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center h-64">
        <div className="w-10 h-10 border-4 border-[#d61353]/30 border-t-[#d61353] rounded-full animate-spin" />
        <p className="mt-3 text-gray-500">Chargement...</p>
      </div>
    )
  }

  if (error || !appel) {
    return (
      <div className="p-6 text-center">
        <p className="text-red-500 mb-4">{error || "Appel introuvable"}</p>
        <Link href="/dashboard/appels">
          <button className="flex items-center gap-2 mx-auto text-[#d61353] hover:underline text-sm">
            <ArrowLeft className="w-4 h-4" /> Retour à la liste
          </button>
        </Link>
      </div>
    )
  }

  const isEntrant = appel.direction === "ENTRANT"

  return (
    <div className="p-6 max-w-3xl mx-auto space-y-6">

      {/* NAVIGATION */}
      <div className="flex items-center justify-between flex-wrap gap-3">
        <Link href="/dashboard/appels">
          <button className="flex items-center gap-2 text-gray-500 hover:text-[#d61353] transition text-sm">
            <ArrowLeft className="w-4 h-4" /> Retour à la liste
          </button>
        </Link>
        <div className="flex items-center gap-2">
          <button
            onClick={fetchAppel}
            className="p-2 rounded-lg bg-gray-100 dark:bg-gray-800 hover:bg-gray-200 dark:hover:bg-gray-700 transition"
            title="Rafraîchir"
          >
            <RefreshCw className="w-4 h-4 text-gray-500" />
          </button>
          <button
            onClick={() => setIsEditOpen(true)}
            className="flex items-center gap-2 px-3 py-2 rounded-lg bg-blue-50 dark:bg-blue-900/30 text-blue-600 dark:text-blue-400 hover:bg-blue-100 transition text-sm"
          >
            <Pencil className="w-4 h-4" /> Modifier
          </button>
          <button
            onClick={() => setIsDeleteOpen(true)}
            className="flex items-center gap-2 px-3 py-2 rounded-lg bg-red-50 dark:bg-red-900/30 text-red-600 dark:text-red-400 hover:bg-red-100 transition text-sm"
          >
            <Trash2 className="w-4 h-4" /> Supprimer
          </button>
        </div>
      </div>

      {/* EN-TÊTE — résumé de l'appel */}
      <div className="bg-white dark:bg-gray-900 rounded-2xl shadow-md border border-gray-100 dark:border-gray-800 p-6">
        <div className="flex items-start gap-4">
          <div className={`p-4 rounded-xl shrink-0 ${isEntrant ? "bg-green-100 dark:bg-green-900/30" : "bg-blue-100 dark:bg-blue-900/30"}`}>
            {isEntrant
              ? <PhoneIncoming className="w-7 h-7 text-green-600 dark:text-green-400" />
              : <PhoneOutgoing className="w-7 h-7 text-blue-600 dark:text-blue-400" />
            }
          </div>
          <div className="flex-1 min-w-0">
            <div className="flex flex-wrap items-center gap-2 mb-2">
              <span className={`px-3 py-1 rounded-full text-xs font-semibold ${isEntrant
                ? "bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-400"
                : "bg-blue-100 text-blue-700 dark:bg-blue-900/30 dark:text-blue-400"
              }`}>
                {isEntrant ? "Appel entrant" : "Appel sortant"}
              </span>
              {appel.duree_minutes && (
                <span className="px-3 py-1 rounded-full text-xs font-semibold bg-gray-100 text-gray-600 dark:bg-gray-700 dark:text-gray-300 flex items-center gap-1">
                  <Timer className="w-3 h-3" />
                  {formatDuration(appel.duree_minutes)}
                </span>
              )}
            </div>
            <h1 className="text-lg font-bold text-gray-900 dark:text-white leading-snug">
              {appel.motif}
            </h1>
            <p className="text-sm text-gray-400 mt-1 flex items-center gap-1">
              <Calendar className="w-3.5 h-3.5" />
              {formatDateTime(appel.date_appel)}
            </p>
          </div>
        </div>
      </div>

      {/* GRILLE DÉTAILS */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">

        {/* PRESTATAIRE */}
        <Card className="dark:bg-gray-900 dark:border-gray-800">
          <CardHeader className="pb-3">
            <CardTitle className="flex items-center gap-2 text-base text-gray-700 dark:text-gray-300">
              <User className="w-5 h-5 text-[#d61353]" />
              Prestataire
            </CardTitle>
          </CardHeader>
          <CardContent>
            {appel.prestataire ? (
              <div className="flex items-center gap-3">
                <div className="w-11 h-11 rounded-full bg-[#d61353]/10 flex items-center justify-center shrink-0 text-[#d61353] font-bold text-sm">
                  {appel.prestataire.prenom[0]}{appel.prestataire.nom[0]}
                </div>
                <div>
                  <p className="font-semibold text-gray-900 dark:text-white">
                    {appel.prestataire.prenom} {appel.prestataire.nom}
                  </p>
                  {appel.prestataire.contact && (
                    <p className="text-sm text-gray-500 flex items-center gap-1 mt-0.5">
                      <Phone className="w-3.5 h-3.5" />
                      {appel.prestataire.contact}
                    </p>
                  )}
                  <Link href={`/prestataires/${appel.prestataire.id_prestataire}`}>
                    <span className="text-xs text-[#d61353] hover:underline mt-1 inline-block">
                      Voir le profil →
                    </span>
                  </Link>
                </div>
              </div>
            ) : (
              <p className="text-sm text-gray-400 italic">Prestataire non renseigné</p>
            )}
          </CardContent>
        </Card>

        {/* INFORMATIONS APPEL */}
        <Card className="dark:bg-gray-900 dark:border-gray-800">
          <CardHeader className="pb-3">
            <CardTitle className="flex items-center gap-2 text-base text-gray-700 dark:text-gray-300">
              <Phone className="w-5 h-5 text-[#d61353]" />
              Informations appel
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="flex items-center gap-3">
              <div className={`p-2 rounded-lg ${isEntrant ? "bg-green-100 dark:bg-green-900/30" : "bg-blue-100 dark:bg-blue-900/30"}`}>
                {isEntrant
                  ? <PhoneIncoming className="w-4 h-4 text-green-600 dark:text-green-400" />
                  : <PhoneOutgoing className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                }
              </div>
              <div>
                <p className="text-xs text-gray-400 font-medium">Direction</p>
                <p className={`text-sm font-semibold ${isEntrant ? "text-green-600 dark:text-green-400" : "text-blue-600 dark:text-blue-400"}`}>
                  {isEntrant ? "Entrant" : "Sortant"}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-3">
              <div className="p-2 rounded-lg bg-gray-100 dark:bg-gray-800">
                <Timer className="w-4 h-4 text-gray-500" />
              </div>
              <div>
                <p className="text-xs text-gray-400 font-medium">Durée</p>
                <p className="text-sm font-semibold text-gray-800 dark:text-gray-200">
                  {formatDuration(appel.duree_minutes)}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-3">
              <div className="p-2 rounded-lg bg-gray-100 dark:bg-gray-800">
                <Calendar className="w-4 h-4 text-gray-500" />
              </div>
              <div>
                <p className="text-xs text-gray-400 font-medium">Date de l&apos;appel</p>
                <p className="text-sm font-semibold text-gray-800 dark:text-gray-200">
                  {formatDateTime(appel.date_appel)}
                </p>
              </div>
            </div>
          </CardContent>
        </Card>

        {/* MOTIF */}
        <Card className="dark:bg-gray-900 dark:border-gray-800">
          <CardHeader className="pb-3">
            <CardTitle className="flex items-center gap-2 text-base text-gray-700 dark:text-gray-300">
              <FileText className="w-5 h-5 text-[#d61353]" />
              Motif de l&apos;appel
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-sm text-gray-700 dark:text-gray-300 leading-relaxed whitespace-pre-wrap">
              {appel.motif}
            </p>
          </CardContent>
        </Card>

        {/* COMMENTAIRE */}
        <Card className="dark:bg-gray-900 dark:border-gray-800">
          <CardHeader className="pb-3">
            <CardTitle className="flex items-center gap-2 text-base text-gray-700 dark:text-gray-300">
              <MessageSquare className="w-5 h-5 text-[#d61353]" />
              Commentaire
            </CardTitle>
          </CardHeader>
          <CardContent>
            {appel.commentaire ? (
              <p className="text-sm text-gray-700 dark:text-gray-300 leading-relaxed whitespace-pre-wrap">
                {appel.commentaire}
              </p>
            ) : (
              <p className="text-sm text-gray-400 italic">Aucun commentaire enregistré</p>
            )}
          </CardContent>
        </Card>

        {/* HORODATAGE */}
        <Card className="md:col-span-2 dark:bg-gray-900 dark:border-gray-800">
          <CardHeader className="pb-3">
            <CardTitle className="flex items-center gap-2 text-base text-gray-700 dark:text-gray-300">
              <Clock className="w-5 h-5 text-[#d61353]" />
              Horodatage
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="flex items-center gap-3 p-3 rounded-xl bg-gray-50 dark:bg-gray-800">
                <Calendar className="w-4 h-4 text-gray-400 shrink-0" />
                <div>
                  <p className="text-xs text-gray-400 font-medium">Enregistré le</p>
                  <p className="text-sm text-gray-700 dark:text-gray-300">{formatDateTime(appel.created_at)}</p>
                </div>
              </div>
              <div className="flex items-center gap-3 p-3 rounded-xl bg-gray-50 dark:bg-gray-800">
                <Clock className="w-4 h-4 text-gray-400 shrink-0" />
                <div>
                  <p className="text-xs text-gray-400 font-medium">Dernière modification</p>
                  <p className="text-sm text-gray-700 dark:text-gray-300">{formatDateTime(appel.updated_at)}</p>
                </div>
              </div>
            </div>
          </CardContent>
        </Card>

      </div>

      {/* MODALS */}
      {appel && (
        <EditAppelModal
          isOpen={isEditOpen}
          onClose={() => setIsEditOpen(false)}
          appel={appel}
          onEditAppel={(updated) => { setAppel(updated); setIsEditOpen(false) }}
        />
      )}

      <DeleteAppelModal
        isOpen={isDeleteOpen}
        onClose={() => setIsDeleteOpen(false)}
        onConfirm={async () => {
          try {
            const res = await apiClient(`/api/appels/${id}`, { method: "DELETE" })
            if (!res.ok) throw new Error("Erreur lors de la suppression")
            toast.success("Appel supprimé avec succès")
            router.push("/dashboard/appels")
          } catch {
            toast.error("Erreur lors de la suppression")
          } finally {
            setIsDeleteOpen(false)
          }
        }}
      />
    </div>
  )
}
