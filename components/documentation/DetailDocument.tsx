"use client"

import { useState, useEffect, useCallback } from "react"
import { useRouter } from "next/navigation"
import Link from "next/link"
import {
  ArrowLeft, BookOpen, Briefcase, Calendar, User, Download,
  Trash2, FileText, FileType, RefreshCw, Maximize2, Minimize2
} from "lucide-react"
import { useAuth } from "@/app/context/AuthContext"
import { toast } from "react-toastify"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import DocumentViewer from "./DocumentViewer"
import DeleteDocumentModal from "./DeleteDocumentModal"

interface Document {
  id_document: string
  titre: string
  description?: string | null
  type_fichier: "TXT" | "MD" | "PDF" | "DOCX" | "DOC"
  nom_fichier: string
  url_fichier: string
  taille_octets: number
  created_at: string
  updated_at: string
  service?: { id_service: string; nom: string; description?: string } | null
  createur?: { id_user: string; nom: string; prenom: string } | null
}

const TYPE_CONFIG: Record<string, { label: string; color: string; icon: React.ElementType; description: string }> = {
  TXT: { label: "Texte brut", color: "bg-gray-100 text-gray-700 dark:bg-gray-700 dark:text-gray-300", icon: FileText, description: "Fichier texte simple" },
  MD:  { label: "Markdown",   color: "bg-blue-100 text-blue-700 dark:bg-blue-900/30 dark:text-blue-400", icon: FileText, description: "Documentation formatée" },
  PDF: { label: "PDF",        color: "bg-red-100 text-red-700 dark:bg-red-900/30 dark:text-red-400", icon: FileType, description: "Document portable" },
  DOCX:{ label: "Word",       color: "bg-indigo-100 text-indigo-700 dark:bg-indigo-900/30 dark:text-indigo-400", icon: FileText, description: "Document Word" },
  DOC: { label: "Word (ancien)",color: "bg-indigo-100 text-indigo-700 dark:bg-indigo-900/30 dark:text-indigo-400", icon: FileText, description: "Document Word ancien" },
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
  const { apiClient } = useAuth()
  const router = useRouter()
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

  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center h-64">
        <div className="w-10 h-10 border-4 border-[#d61353]/30 border-t-[#d61353] rounded-full animate-spin" />
        <p className="mt-3 text-gray-500">Chargement...</p>
      </div>
    )
  }

  if (error || !doc) {
    return (
      <div className="p-6 text-center">
        <p className="text-red-500 mb-4">{error || "Document introuvable"}</p>
        <Link href="/documentation">
          <button className="flex items-center gap-2 mx-auto text-[#d61353] hover:underline text-sm">
            <ArrowLeft className="w-4 h-4" /> Retour à la liste
          </button>
        </Link>
      </div>
    )
  }

  const cfg = TYPE_CONFIG[doc.type_fichier] || TYPE_CONFIG.TXT
  const Icon = cfg.icon

  return (
    <div className="p-4 md:p-6 space-y-4">
      {/* HEADER */}
      <div className="flex items-center justify-between flex-wrap gap-3">
        <Link href="/documentation">
          <button className="flex items-center gap-2 text-gray-500 hover:text-[#d61353] transition text-sm">
            <ArrowLeft className="w-4 h-4" /> Retour à la liste
          </button>
        </Link>
        <div className="flex items-center gap-2">
          <button onClick={fetchDoc} className="p-2 rounded-lg bg-gray-100 dark:bg-gray-800 hover:bg-gray-200 transition" title="Rafraîchir">
            <RefreshCw className="w-4 h-4 text-gray-500" />
          </button>
          <a href={doc.url_fichier} download={doc.nom_fichier} target="_blank" rel="noopener noreferrer">
            <button className="flex items-center gap-2 px-3 py-2 rounded-lg bg-blue-50 dark:bg-blue-900/30 text-blue-600 dark:text-blue-400 hover:bg-blue-100 transition text-sm">
              <Download className="w-4 h-4" /> Télécharger
            </button>
          </a>
          <button
            onClick={() => setIsDeleteOpen(true)}
            className="flex items-center gap-2 px-3 py-2 rounded-lg bg-red-50 dark:bg-red-900/30 text-red-600 dark:text-red-400 hover:bg-red-100 transition text-sm"
          >
            <Trash2 className="w-4 h-4" /> Supprimer
          </button>
        </div>
      </div>

      {/* TITRE + BADGES */}
      <div className="bg-white dark:bg-gray-900 rounded-2xl shadow-md border border-gray-100 dark:border-gray-800 p-5">
        <div className="flex items-start gap-4">
          <div className="p-3 bg-[#d61353]/10 rounded-xl shrink-0">
            <Icon className="w-6 h-6 text-[#d61353]" />
          </div>
          <div className="flex-1 min-w-0">
            <h1 className="text-xl font-bold text-gray-900 dark:text-white mb-2">{doc.titre}</h1>
            {doc.description && <p className="text-sm text-gray-500 mb-3">{doc.description}</p>}
            <div className="flex flex-wrap gap-2">
              <span className={`px-3 py-1 rounded-full text-xs font-semibold ${cfg.color}`}>{cfg.label}</span>
              {doc.service && (
                <span className="px-3 py-1 rounded-full text-xs font-semibold bg-purple-100 text-purple-700 dark:bg-purple-900/30 dark:text-purple-400">
                  {doc.service.nom}
                </span>
              )}
              <span className="px-3 py-1 rounded-full text-xs font-semibold bg-gray-100 text-gray-600 dark:bg-gray-700 dark:text-gray-300">
                {formatSize(doc.taille_octets)}
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* LAYOUT : viewer (gauche) + infos (droite) */}
      <div className={`flex gap-4 ${fullscreen ? "flex-col" : "flex-col lg:flex-row"}`}>

        {/* VIEWER */}
        <div className={`${fullscreen ? "w-full" : "lg:flex-1"} space-y-2`}>
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-gray-700 dark:text-gray-300 flex items-center gap-2">
              <BookOpen className="w-4 h-4" /> Contenu du document
            </h2>
            <button
              onClick={() => setFullscreen(!fullscreen)}
              className="p-1.5 rounded-lg text-gray-400 hover:text-gray-700 dark:hover:text-gray-200 hover:bg-gray-100 dark:hover:bg-gray-800 transition"
              title={fullscreen ? "Quitter le mode plein écran" : "Plein écran"}
            >
              {fullscreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
            </button>
          </div>
          <DocumentViewer documentId={doc.id_document} typeFichier={doc.type_fichier} />
        </div>

        {/* INFOS LATÉRALES */}
        {!fullscreen && (
          <div className="lg:w-72 space-y-4 shrink-0">

            {/* Informations fichier */}
            <Card className="dark:bg-gray-900 dark:border-gray-800">
              <CardHeader className="pb-2">
                <CardTitle className="text-sm flex items-center gap-2 text-gray-700 dark:text-gray-300">
                  <FileText className="w-4 h-4" /> Informations fichier
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-3 text-sm">
                <div>
                  <p className="text-xs text-gray-400 font-medium">Nom du fichier</p>
                  <p className="text-gray-800 dark:text-gray-200 break-all">{doc.nom_fichier}</p>
                </div>
                <div>
                  <p className="text-xs text-gray-400 font-medium">Type</p>
                  <span className={`inline-block px-2 py-0.5 rounded-full text-xs font-semibold mt-1 ${cfg.color}`}>
                    {cfg.label} — {cfg.description}
                  </span>
                </div>
                <div>
                  <p className="text-xs text-gray-400 font-medium">Taille</p>
                  <p className="text-gray-800 dark:text-gray-200">{formatSize(doc.taille_octets)}</p>
                </div>
              </CardContent>
            </Card>

            {/* Service */}
            {doc.service && (
              <Card className="dark:bg-gray-900 dark:border-gray-800">
                <CardHeader className="pb-2">
                  <CardTitle className="text-sm flex items-center gap-2 text-gray-700 dark:text-gray-300">
                    <Briefcase className="w-4 h-4" /> Service associé
                  </CardTitle>
                </CardHeader>
                <CardContent className="text-sm">
                  <p className="font-semibold text-gray-800 dark:text-gray-200">{doc.service.nom}</p>
                  {doc.service.description && (
                    <p className="text-xs text-gray-400 mt-1">{doc.service.description}</p>
                  )}
                </CardContent>
              </Card>
            )}

            {/* Dates */}
            <Card className="dark:bg-gray-900 dark:border-gray-800">
              <CardHeader className="pb-2">
                <CardTitle className="text-sm flex items-center gap-2 text-gray-700 dark:text-gray-300">
                  <Calendar className="w-4 h-4" /> Historique
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-3 text-sm">
                <div>
                  <p className="text-xs text-gray-400 font-medium">Ajouté le</p>
                  <p className="text-gray-600 dark:text-gray-400 text-xs">{formatDate(doc.created_at)}</p>
                </div>
                {doc.createur && (
                  <div className="flex items-center gap-2 pt-1">
                    <div className="w-7 h-7 rounded-full bg-[#d61353]/10 flex items-center justify-center shrink-0">
                      <User className="w-3.5 h-3.5 text-[#d61353]" />
                    </div>
                    <div>
                      <p className="text-xs text-gray-400">Ajouté par</p>
                      <p className="text-xs font-semibold text-gray-800 dark:text-gray-200">
                        {doc.createur.prenom} {doc.createur.nom}
                      </p>
                    </div>
                  </div>
                )}
              </CardContent>
            </Card>

          </div>
        )}
      </div>

      {/* DELETE MODAL */}
      <DeleteDocumentModal
        isOpen={isDeleteOpen}
        document={doc}
        onClose={() => setIsDeleteOpen(false)}
        onSuccess={() => { setIsDeleteOpen(false); router.push("/documentation") }}
      />
    </div>
  )
}
