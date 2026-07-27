"use client"

import { useState, useEffect, useCallback } from "react"
import { useRouter } from "next/navigation"
import Link from "next/link"
import {
  ArrowLeft, Phone, PhoneIncoming, PhoneOutgoing, User, Calendar,
  Clock, MessageSquare, FileText, Pencil, Trash2, Timer,
} from "lucide-react"
import { useAuth } from "@/app/context/AuthContext"
import { toast } from "react-toastify"
import EditAppelModal from "./EditAppelModal"
import DeleteAppelModal from "./DeleteAppelModal"
import type { Appel } from "./AppelTable"

function formatDateTime(iso?: string | null) {
  if (!iso) return "—"
  return new Date(iso).toLocaleString("fr-FR", { day: "2-digit", month: "long", year: "numeric", hour: "2-digit", minute: "2-digit" })
}

function formatDuration(minutes?: number | null) {
  if (!minutes) return "—"
  if (minutes < 60) return `${minutes} min`
  const h = Math.floor(minutes / 60)
  const m = minutes % 60
  return m > 0 ? `${h}h ${m}min` : `${h}h`
}

const InfoBlock = ({ icon, label, value, accent }: { icon: React.ReactNode; label: string; value: React.ReactNode; accent?: string }) => (
  <div className="flex items-start gap-3 p-4 rounded-xl bg-gray-50 dark:bg-gray-700/30">
    <div className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${accent ?? "bg-gray-100 dark:bg-gray-700"}`}>
      {icon}
    </div>
    <div className="min-w-0">
      <p className="text-[11px] font-medium text-gray-400 dark:text-gray-500 uppercase tracking-wider">{label}</p>
      <div className="text-sm font-semibold text-gray-800 dark:text-gray-100 mt-0.5">{value}</div>
    </div>
  </div>
)

export default function DetailAppel({ id }: { id: string }) {
  const { apiClient, user } = useAuth()
  const router = useRouter()
  const canWrite = user?.type_user === "ADMIN" || user?.type_user === "SUPERVISEUR_CAMPAGNE" || user?.type_user === "OPERATIONNEL" || user?.type_user === "EQUIPE"
  const [appel, setAppel] = useState<Appel | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [isEditOpen, setIsEditOpen] = useState(false)
  const [isDeleteOpen, setIsDeleteOpen] = useState(false)

  const fetchAppel = useCallback(async () => {
    setLoading(true); setError(null)
    try {
      const res = await apiClient(`/api/appels/${id}`)
      if (!res.ok) { const b = await res.json().catch(() => ({})) as Record<string, unknown>; throw new Error(typeof b.error === "string" ? b.error : `Erreur ${res.status}`) }
      setAppel(await res.json())
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Erreur de chargement"
      setError(msg); toast.error(msg)
    } finally { setLoading(false) }
  }, [apiClient, id])

  useEffect(() => { fetchAppel() }, [fetchAppel])

  if (loading) return (
    <div className="flex flex-col items-center justify-center py-24 gap-3">
      <div className="w-10 h-10 border-4 border-[#d61353]/20 border-t-[#d61353] rounded-full animate-spin" />
      <p className="text-sm text-gray-400">Chargement...</p>
    </div>
  )

  if (error || !appel) return (
    <div className="flex flex-col items-center justify-center py-24 gap-3">
      <p className="text-sm text-red-500">{error || "Appel introuvable"}</p>
      <Link href="/dashboard/appels" className="text-sm text-[#d61353] hover:underline flex items-center gap-1">
        <ArrowLeft className="w-4 h-4" /> Retour
      </Link>
    </div>
  )

  const isEntrant = appel.direction === "ENTRANT"

  return (
    <div className="min-h-screen bg-gray-50 dark:bg-gray-900 p-4 sm:p-6 space-y-5 max-w-3xl mx-auto">

      {/* Header */}
      <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-100 dark:border-gray-700 shadow-sm p-4">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <Link href="/dashboard/appels" className="flex items-center justify-center w-9 h-9 rounded-lg bg-gray-100 dark:bg-gray-700 text-gray-500 hover:bg-gray-200 dark:hover:bg-gray-600 transition shrink-0">
              <ArrowLeft className="w-4 h-4" />
            </Link>
            <div className="min-w-0">
              <p className="text-xs text-gray-400">Détail appel</p>
              <h1 className="text-sm font-bold text-gray-900 dark:text-white truncate">{appel.motif}</h1>
            </div>
          </div>
          {canWrite && (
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

      {/* Hero card */}
      <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-100 dark:border-gray-700 shadow-sm p-5">
        <div className="flex items-start gap-4">
          <div className={`w-14 h-14 rounded-2xl flex items-center justify-center shrink-0 ${isEntrant ? "bg-emerald-50 dark:bg-emerald-900/20" : "bg-blue-50 dark:bg-blue-900/20"}`}>
            {isEntrant
              ? <PhoneIncoming className="w-7 h-7 text-emerald-600 dark:text-emerald-400" />
              : <PhoneOutgoing className="w-7 h-7 text-blue-600 dark:text-blue-400" />
            }
          </div>
          <div className="flex-1 min-w-0">
            <div className="flex flex-wrap items-center gap-2 mb-2">
              <span className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold ring-1 ${isEntrant ? "bg-emerald-50 text-emerald-700 ring-emerald-200 dark:bg-emerald-900/30 dark:text-emerald-400 dark:ring-emerald-800" : "bg-blue-50 text-blue-700 ring-blue-200 dark:bg-blue-900/30 dark:text-blue-400 dark:ring-blue-800"}`}>
                {isEntrant ? <PhoneIncoming className="w-3 h-3" /> : <PhoneOutgoing className="w-3 h-3" />}
                {isEntrant ? "Appel entrant" : "Appel sortant"}
              </span>
              {appel.duree_minutes && (
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-gray-100 dark:bg-gray-700 text-gray-600 dark:text-gray-300 ring-1 ring-gray-200 dark:ring-gray-600">
                  <Timer className="w-3 h-3" /> {formatDuration(appel.duree_minutes)}
                </span>
              )}
            </div>
            <h2 className="text-base font-bold text-gray-900 dark:text-white leading-snug">{appel.motif}</h2>
            <p className="text-xs text-gray-400 mt-1.5 flex items-center gap-1">
              <Calendar className="w-3 h-3" /> {formatDateTime(appel.date_appel)}
            </p>
          </div>
        </div>
      </div>

      {/* Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">

        {/* Prestataire */}
        <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-100 dark:border-gray-700 shadow-sm p-5">
          <div className="flex items-center gap-2 mb-4">
            <User className="w-4 h-4 text-[#d61353]" />
            <h3 className="text-sm font-bold text-gray-800 dark:text-white">Prestataire</h3>
          </div>
          {appel.prestataire ? (
            <div className="flex items-center gap-3">
              <div className="w-11 h-11 rounded-full bg-[#d61353]/10 flex items-center justify-center shrink-0 text-[#d61353] font-bold text-sm">
                {(appel.prestataire.prenom?.[0] ?? "").toUpperCase()}{(appel.prestataire.nom?.[0] ?? "").toUpperCase()}
              </div>
              <div>
                <p className="text-sm font-semibold text-gray-900 dark:text-white">{appel.prestataire.prenom} {appel.prestataire.nom}</p>
                {appel.prestataire.contact && (
                  <p className="text-xs text-gray-400 flex items-center gap-1 mt-0.5">
                    <Phone className="w-3 h-3" /> {appel.prestataire.contact}
                  </p>
                )}
                <Link href={`/prestataires/${appel.prestataire.id_prestataire}`} className="text-xs text-[#d61353] hover:underline mt-1 inline-block">
                  Voir le profil →
                </Link>
              </div>
            </div>
          ) : (
            <p className="text-sm text-gray-400 italic">Non renseigné</p>
          )}
        </div>

        {/* Infos appel */}
        <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-100 dark:border-gray-700 shadow-sm p-5">
          <div className="flex items-center gap-2 mb-4">
            <Phone className="w-4 h-4 text-[#d61353]" />
            <h3 className="text-sm font-bold text-gray-800 dark:text-white">Détails de l&apos;appel</h3>
          </div>
          <div className="space-y-3">
            <InfoBlock
              icon={isEntrant ? <PhoneIncoming className="w-4 h-4 text-emerald-600 dark:text-emerald-400" /> : <PhoneOutgoing className="w-4 h-4 text-blue-600 dark:text-blue-400" />}
              label="Direction"
              value={<span className={isEntrant ? "text-emerald-600 dark:text-emerald-400" : "text-blue-600 dark:text-blue-400"}>{isEntrant ? "Entrant" : "Sortant"}</span>}
              accent={isEntrant ? "bg-emerald-50 dark:bg-emerald-900/20" : "bg-blue-50 dark:bg-blue-900/20"}
            />
            <InfoBlock icon={<Timer className="w-4 h-4 text-gray-500" />} label="Durée" value={formatDuration(appel.duree_minutes)} />
            <InfoBlock icon={<Calendar className="w-4 h-4 text-gray-500" />} label="Date de l'appel" value={formatDateTime(appel.date_appel)} />
            <InfoBlock
              icon={<User className="w-4 h-4 text-[#d61353]" />}
              label="Passé par"
              value={appel.utilisateur ? `${appel.utilisateur.prenom} ${appel.utilisateur.nom}` : <span className="text-gray-400 italic font-normal">Non renseigné</span>}
              accent="bg-[#d61353]/10"
            />
          </div>
        </div>

        {/* Motif */}
        <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-100 dark:border-gray-700 shadow-sm p-5">
          <div className="flex items-center gap-2 mb-3">
            <FileText className="w-4 h-4 text-[#d61353]" />
            <h3 className="text-sm font-bold text-gray-800 dark:text-white">Motif</h3>
          </div>
          <p className="text-sm text-gray-700 dark:text-gray-300 leading-relaxed whitespace-pre-wrap">{appel.motif}</p>
        </div>

        {/* Commentaire */}
        <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-100 dark:border-gray-700 shadow-sm p-5">
          <div className="flex items-center gap-2 mb-3">
            <MessageSquare className="w-4 h-4 text-[#d61353]" />
            <h3 className="text-sm font-bold text-gray-800 dark:text-white">Commentaire</h3>
          </div>
          {appel.commentaire ? (
            <p className="text-sm text-gray-700 dark:text-gray-300 leading-relaxed whitespace-pre-wrap">{appel.commentaire}</p>
          ) : (
            <p className="text-sm text-gray-400 italic">Aucun commentaire</p>
          )}
        </div>

        {/* Horodatage */}
        <div className="md:col-span-2 bg-white dark:bg-gray-800 rounded-xl border border-gray-100 dark:border-gray-700 shadow-sm p-5">
          <div className="flex items-center gap-2 mb-4">
            <Clock className="w-4 h-4 text-[#d61353]" />
            <h3 className="text-sm font-bold text-gray-800 dark:text-white">Horodatage</h3>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <InfoBlock icon={<Calendar className="w-4 h-4 text-gray-400" />} label="Enregistré le" value={formatDateTime(appel.created_at)} />
            <InfoBlock icon={<Clock className="w-4 h-4 text-gray-400" />} label="Dernière modification" value={formatDateTime(appel.updated_at)} />
          </div>
        </div>
      </div>

      {/* Modals */}
      {appel && (
        <EditAppelModal isOpen={isEditOpen} onClose={() => setIsEditOpen(false)} appel={appel} onEditAppel={(updated) => { setAppel(updated); setIsEditOpen(false) }} />
      )}
      <DeleteAppelModal isOpen={isDeleteOpen} onClose={() => setIsDeleteOpen(false)} onConfirm={async () => {
        try {
          const res = await apiClient(`/api/appels/${id}`, { method: "DELETE" })
          if (!res.ok) throw new Error("Erreur suppression")
          toast.success("Appel supprimé avec succès")
          router.push("/dashboard/appels")
        } catch { toast.error("Erreur lors de la suppression") }
        finally { setIsDeleteOpen(false) }
      }} />
    </div>
  )
}
