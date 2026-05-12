"use client"

import { useState, useEffect, useCallback } from "react"
import { useRouter } from "next/navigation"
import Link from "next/link"
import {
  ArrowLeft, BookOpen, Briefcase, Calendar, User, Download,
  Trash2, FileText, FileType, Maximize2, Minimize2,
} from "lucide-react"
import { useAuth } from "@/app/context/AuthContext"
import { toast } from "react-toastify"
import DocumentViewer from "./DocumentViewer"
import DeleteDocumentModal from "./DeleteDocumentModal"

interface Document {
  id_document: string; titre: string; description?: string | null;
  type_fichier: "TXT" | "MD" | "PDF" | "DOCX" | "DOC";
  nom_fichier: string; url_fichier: string; taille_octets: number;
  created_at: string; updated_at: string;
  service?: { id_service: string; nom: string; description?: string } | null;
  createur?: { id_user: string; nom: string; prenom: string } | null;
}

const TYPE_CONFIG: Record<string, { label: string; color: string; icon: React.ElementType; description: string }> = {
  TXT:  { label: "Texte brut", color: "bg-gray-100 text-gray-700 dark:bg-gray-700 dark:text-gray-300 ring-1 ring-gray-200 dark:ring-gray-600",                  icon: FileText, description: "Fichier texte simple" },
  MD:   { label: "Markdown",   color: "bg-blue-50 text-blue-700 dark:bg-blue-900/30 dark:text-blue-400 ring-1 ring-blue-200 dark:ring-blue-800",                  icon: FileText, description: "Documentation formatée" },
  PDF:  { label: "PDF",        color: "bg-red-50 text-red-700 dark:bg-red-900/30 dark:text-red-400 ring-1 ring-red-200 dark:ring-red-800",                       icon: FileType, description: "Document portable" },
  DOCX: { label: "Word",       color: "bg-indigo-50 text-indigo-700 dark:bg-indigo-900/30 dark:text-indigo-400 ring-1 ring-indigo-200 dark:ring-indigo-800",     icon: FileText, description: "Document Word" },
  DOC:  { label: "Word (ancien)", color: "bg-indigo-50 text-indigo-700 dark:bg-indigo-900/30 dark:text-indigo-400 ring-1 ring-indigo-200 dark:ring-indigo-800", icon: FileText, description: "Document Word ancien" },
}

function formatSize(bytes: number) {
  if (bytes < 1024) return `${bytes} o`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} Ko`
  return `${(bytes / 1024 / 1024).toFixed(1)} Mo`
}

function formatDate(d: string) {
  return new Date(d).toLocaleString("fr-FR", { day: "2-digit", month: "long", year: "numeric", hour: "2-digit", minute: "2-digit" })
}

export default function DetailDocument({ id }: { id: string }) {
  const { apiClient, user } = useAuth()
  const router = useRouter()
  const canDelete = user?.type_user === "ADMIN" || user?.type_user === "SUPERVISEUR_CAMPAGNE"
  const [doc, setDoc] = useState<Document | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [isDeleteOpen, setIsDeleteOpen] = useState(false)
  const [fullscreen, setFullscreen] = useState(false)

  const fetchDoc = useCallback(async () => {
    setLoading(true); setError(null)
    try {
      const res = await apiClient(`/api/documentation/${id}`)
      if (!res.ok) throw new Error(`Erreur ${res.status}`)
      setDoc(await res.json())
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Erreur de chargement"
      setError(msg); toast.error(msg)
    } finally { setLoading(false) }
  }, [apiClient, id])

  useEffect(() => { fetchDoc() }, [fetchDoc])

  if (loading) return (
    <div className="flex flex-col items-center justify-center py-24 gap-3">
      <div className="w-10 h-10 border-4 border-[#d61353]/20 border-t-[#d61353] rounded-full animate-spin" />
      <p className="text-sm text-gray-400">Chargement...</p>
    </div>
  )

  if (error || !doc) return (
    <div className="flex flex-col items-center justify-center py-24 gap-3">
      <p className="text-sm text-red-500">{error || "Document introuvable"}</p>
      <Link href="/documentation" className="text-sm text-[#d61353] hover:underline flex items-center gap-1">
        <ArrowLeft className="w-4 h-4" /> Retour
      </Link>
    </div>
  )

  const cfg = TYPE_CONFIG[doc.type_fichier] || TYPE_CONFIG.TXT
  const Icon = cfg.icon

  return (
    <div className="min-h-screen bg-gray-50 dark:bg-gray-900 p-4 sm:p-6 space-y-5">

      {/* Header */}
      <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-100 dark:border-gray-700 shadow-sm p-4">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <Link href="/documentation" className="flex items-center justify-center w-9 h-9 rounded-lg bg-gray-100 dark:bg-gray-700 text-gray-500 hover:bg-gray-200 dark:hover:bg-gray-600 transition shrink-0">
              <ArrowLeft className="w-4 h-4" />
            </Link>
            <div className="w-9 h-9 rounded-xl bg-[#d61353]/10 flex items-center justify-center shrink-0">
              <Icon className="w-4 h-4 text-[#d61353]" />
            </div>
            <div className="min-w-0">
              <h1 className="text-sm font-bold text-gray-900 dark:text-white truncate">{doc.titre}</h1>
              {doc.description && <p className="text-xs text-gray-400 mt-0.5 truncate">{doc.description}</p>}
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <a href={doc.url_fichier} download={doc.nom_fichier} target="_blank" rel="noopener noreferrer">
              <button className="flex items-center gap-1.5 px-3 h-8 rounded-lg bg-blue-50 dark:bg-blue-900/20 text-blue-600 dark:text-blue-400 hover:bg-blue-100 dark:hover:bg-blue-900/40 text-xs font-medium transition">
                <Download className="w-3.5 h-3.5" /> Télécharger
              </button>
            </a>
            {canDelete && (
              <button onClick={() => setIsDeleteOpen(true)} className="flex items-center gap-1.5 px-3 h-8 rounded-lg bg-red-50 dark:bg-red-900/20 text-red-500 dark:text-red-400 hover:bg-red-100 dark:hover:bg-red-900/40 text-xs font-medium transition">
                <Trash2 className="w-3.5 h-3.5" /> Supprimer
              </button>
            )}
          </div>
        </div>

        {/* Badges */}
        <div className="flex flex-wrap gap-2 mt-3 ml-[calc(2.25rem+0.75rem+2.25rem+0.75rem)]">
          <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold ${cfg.color}`}>{cfg.label}</span>
          {doc.service && (
            <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold bg-violet-50 text-violet-700 ring-1 ring-violet-200 dark:bg-violet-900/30 dark:text-violet-400 dark:ring-violet-800">
              {doc.service.nom}
            </span>
          )}
          <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-gray-100 text-gray-600 dark:bg-gray-700 dark:text-gray-400">
            {formatSize(doc.taille_octets)}
          </span>
        </div>
      </div>

      {/* Main layout */}
      <div className={`flex gap-5 ${fullscreen ? "flex-col" : "flex-col lg:flex-row"} items-start`}>

        {/* Viewer */}
        <div className={`${fullscreen ? "w-full" : "lg:flex-1"} min-w-0`}>
          <div className="flex items-center justify-between mb-2">
            <div className="flex items-center gap-2">
              <BookOpen className="w-4 h-4 text-gray-400" />
              <span className="text-sm font-semibold text-gray-700 dark:text-gray-300">Contenu du document</span>
            </div>
            <button onClick={() => setFullscreen(!fullscreen)} className="p-1.5 rounded-lg text-gray-400 hover:text-gray-700 dark:hover:text-gray-200 hover:bg-gray-100 dark:hover:bg-gray-700 transition" title={fullscreen ? "Réduire" : "Plein écran"}>
              {fullscreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
            </button>
          </div>
          <DocumentViewer documentId={doc.id_document} typeFichier={doc.type_fichier} />
        </div>

        {/* Sidebar infos */}
        {!fullscreen && (
          <div className="lg:w-64 space-y-4 shrink-0 w-full">

            {/* Infos fichier */}
            <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-100 dark:border-gray-700 shadow-sm p-4">
              <div className="flex items-center gap-2 mb-3">
                <FileText className="w-3.5 h-3.5 text-gray-400" />
                <h3 className="text-xs font-bold text-gray-700 dark:text-gray-300 uppercase tracking-wider">Fichier</h3>
              </div>
              <div className="space-y-2.5 text-sm">
                <div>
                  <p className="text-[11px] text-gray-400 font-medium uppercase tracking-wider">Nom</p>
                  <p className="text-gray-800 dark:text-gray-200 break-all text-xs mt-0.5">{doc.nom_fichier}</p>
                </div>
                <div>
                  <p className="text-[11px] text-gray-400 font-medium uppercase tracking-wider">Type</p>
                  <span className={`inline-flex items-center mt-1 px-2 py-0.5 rounded-full text-xs font-semibold ${cfg.color}`}>{cfg.label} — {cfg.description}</span>
                </div>
                <div>
                  <p className="text-[11px] text-gray-400 font-medium uppercase tracking-wider">Taille</p>
                  <p className="text-gray-800 dark:text-gray-200 mt-0.5 text-xs">{formatSize(doc.taille_octets)}</p>
                </div>
              </div>
            </div>

            {/* Service */}
            {doc.service && (
              <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-100 dark:border-gray-700 shadow-sm p-4">
                <div className="flex items-center gap-2 mb-3">
                  <Briefcase className="w-3.5 h-3.5 text-gray-400" />
                  <h3 className="text-xs font-bold text-gray-700 dark:text-gray-300 uppercase tracking-wider">Service</h3>
                </div>
                <p className="text-sm font-semibold text-gray-800 dark:text-gray-200">{doc.service.nom}</p>
                {doc.service.description && <p className="text-xs text-gray-400 mt-1">{doc.service.description}</p>}
              </div>
            )}

            {/* Historique */}
            <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-100 dark:border-gray-700 shadow-sm p-4">
              <div className="flex items-center gap-2 mb-3">
                <Calendar className="w-3.5 h-3.5 text-gray-400" />
                <h3 className="text-xs font-bold text-gray-700 dark:text-gray-300 uppercase tracking-wider">Historique</h3>
              </div>
              <div className="space-y-2">
                <div>
                  <p className="text-[11px] text-gray-400 font-medium uppercase tracking-wider">Ajouté le</p>
                  <p className="text-xs text-gray-600 dark:text-gray-400 mt-0.5">{formatDate(doc.created_at)}</p>
                </div>
                {doc.createur && (
                  <div className="flex items-center gap-2 pt-1">
                    <div className="w-7 h-7 rounded-full bg-[#d61353]/10 flex items-center justify-center shrink-0">
                      <User className="w-3.5 h-3.5 text-[#d61353]" />
                    </div>
                    <div>
                      <p className="text-[11px] text-gray-400">Ajouté par</p>
                      <p className="text-xs font-semibold text-gray-800 dark:text-gray-200">{doc.createur.prenom} {doc.createur.nom}</p>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
        )}
      </div>

      <DeleteDocumentModal isOpen={isDeleteOpen} document={doc} onClose={() => setIsDeleteOpen(false)} onSuccess={() => { setIsDeleteOpen(false); router.push("/documentation") }} />
    </div>
  )
}
