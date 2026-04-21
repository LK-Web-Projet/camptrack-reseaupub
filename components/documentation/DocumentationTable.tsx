"use client"

import { useState, useEffect, useCallback } from "react"
import { Plus, Trash2, Search, Filter, BookOpen, Eye, FileText, FileType, Download } from "lucide-react"
import { useAuth } from "@/app/context/AuthContext"
import { toast } from "react-toastify"
import { Input } from "@/components/ui/input"
import { useSearchParams, useRouter, usePathname } from "next/navigation"
import { Paginate } from "@/components/Paginate"
import Link from "next/link"
import UploadDocumentModal from "./UploadDocumentModal"
import DeleteDocumentModal from "./DeleteDocumentModal"

interface Service {
  id_service: string
  nom: string
}

interface Document {
  id_document: string
  titre: string
  description?: string | null
  type_fichier: "TXT" | "MD" | "PDF" | "DOCX" | "DOC"
  nom_fichier: string
  url_fichier: string
  taille_octets: number
  created_at: string
  service?: Service | null
  createur?: { nom: string; prenom: string } | null
}

const TYPE_CONFIG: Record<string, { label: string; color: string; icon: React.ElementType }> = {
  TXT: { label: "TXT", color: "bg-gray-100 text-gray-700 dark:bg-gray-700 dark:text-gray-300", icon: FileText },
  MD: { label: "MD", color: "bg-blue-100 text-blue-700 dark:bg-blue-900/30 dark:text-blue-400", icon: FileText },
  PDF: { label: "PDF", color: "bg-red-100 text-red-700 dark:bg-red-900/30 dark:text-red-400", icon: FileType },
  DOCX: { label: "DOCX", color: "bg-indigo-100 text-indigo-700 dark:bg-indigo-900/30 dark:text-indigo-400", icon: FileText },
  DOC: { label: "DOC", color: "bg-indigo-100 text-indigo-700 dark:bg-indigo-900/30 dark:text-indigo-400", icon: FileText },
}

function formatSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} o`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} Ko`
  return `${(bytes / 1024 / 1024).toFixed(1)} Mo`
}

export default function DocumentationTable() {
  const { apiClient } = useAuth()
  const [documents, setDocuments] = useState<Document[]>([])
  const [services, setServices] = useState<Service[]>([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [totalPages, setTotalPages] = useState(1)
  const [showFilters, setShowFilters] = useState(false)
  const [isUploadOpen, setIsUploadOpen] = useState(false)
  const [isDeleteOpen, setIsDeleteOpen] = useState(false)
  const [selected, setSelected] = useState<Document | null>(null)

  const [filterService, setFilterService] = useState("")
  const [filterType, setFilterType] = useState("")

  const router = useRouter()
  const pathname = usePathname()
  const searchParams = useSearchParams()
  const page = parseInt(searchParams?.get("page") || "1")
  const searchFromUrl = searchParams?.get("search") || ""
  const [searchInput, setSearchInput] = useState(searchFromUrl)

  useEffect(() => {
    const timer = setTimeout(() => {
      const params = new URLSearchParams(searchParams?.toString())
      if (searchInput) { params.set("search", searchInput) } else { params.delete("search") }
      params.set("page", "1")
      router.push(`${pathname}?${params.toString()}`)
    }, 400)
    return () => clearTimeout(timer)
  }, [searchInput])

  useEffect(() => {
    apiClient("/api/services?page=1&limit=100").then(r => r.ok ? r.json() : null)
      .then(d => { if (d) setServices(d.services || []) })
      .catch(() => {})
  }, [apiClient])

  const fetchDocuments = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const params = new URLSearchParams({
        page: String(page), limit: "12",
        ...(searchFromUrl && { search: searchFromUrl }),
        ...(filterService && { id_service: filterService }),
        ...(filterType && { type_fichier: filterType }),
      })
      const res = await apiClient(`/api/documentation?${params}`)
      if (!res.ok) throw new Error(`Erreur ${res.status}`)
      const data = await res.json()
      setDocuments(data.documents || [])
      setTotalPages(data?.pagination?.totalPages || 1)
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Erreur de chargement"
      setError(msg); toast.error(msg)
    } finally { setLoading(false) }
  }, [apiClient, page, searchFromUrl, filterService, filterType])

  useEffect(() => { fetchDocuments() }, [fetchDocuments])

  return (
    <div className="p-6 text-gray-900 dark:text-white">
      {/* HEADER */}
      <div className="flex flex-col sm:flex-row items-center justify-between mb-6 bg-white dark:bg-gray-900 p-4 rounded-2xl shadow-md border border-gray-100 dark:border-gray-800">
        <div className="flex items-center gap-2 text-[#d61353]">
          <BookOpen className="w-6 h-6" />
          <h1 className="text-xl sm:text-2xl font-bold">Documentation des services</h1>
        </div>
        <button
          onClick={() => setIsUploadOpen(true)}
          className="flex items-center gap-2 bg-[#d61353] text-white px-3 py-2 md:px-4 md:py-2 rounded-lg hover:bg-[#b01044] transition text-sm md:text-base mt-3 sm:mt-0"
        >
          <Plus className="w-4 h-4" />
          Ajouter un document
        </button>
      </div>

      {/* RECHERCHE + FILTRES */}
      <div className="flex flex-wrap items-center justify-between gap-4 mb-4">
        <div className="relative">
          <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-gray-500" />
          <Input
            placeholder="Rechercher un document..."
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
            className="pl-9 w-[240px] bg-white dark:bg-gray-800"
          />
        </div>
        <button
          onClick={() => setShowFilters(!showFilters)}
          className="flex items-center gap-2 bg-gray-100 dark:bg-gray-800 hover:bg-gray-200 dark:hover:bg-gray-700 text-gray-700 dark:text-gray-300 px-4 py-2 rounded-lg transition"
        >
          <Filter className="w-4 h-4" />
          {showFilters ? "Masquer les filtres" : "Filtres"}
        </button>
      </div>

      {showFilters && (
        <div className="mb-4 p-4 bg-gray-50 dark:bg-gray-800 rounded-2xl border border-gray-200 dark:border-gray-700">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-3">
            <div>
              <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">Service</label>
              <select
                value={filterService}
                onChange={(e) => setFilterService(e.target.value)}
                className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-700 text-gray-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#d61353]"
              >
                <option value="">-- Tous les services --</option>
                {services.map(s => <option key={s.id_service} value={s.id_service}>{s.nom}</option>)}
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">Type de fichier</label>
              <select
                value={filterType}
                onChange={(e) => setFilterType(e.target.value)}
                className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-700 text-gray-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#d61353]"
              >
                <option value="">-- Tous les types --</option>
                <option value="TXT">Texte (.txt)</option>
                <option value="MD">Markdown (.md)</option>
                <option value="PDF">PDF (.pdf)</option>
                <option value="DOCX">Word (.docx)</option>
                <option value="DOC">Word ancien (.doc)</option>
              </select>
            </div>
          </div>
          <div className="flex justify-end">
            <button
              onClick={() => { setSearchInput(""); setFilterService(""); setFilterType(""); router.push(pathname) }}
              className="bg-gray-300 dark:bg-gray-600 hover:bg-gray-400 text-gray-800 dark:text-white px-4 py-2 rounded-lg transition text-sm"
            >
              Réinitialiser
            </button>
          </div>
        </div>
      )}

      {/* GRILLE DE CARTES */}
      {loading ? (
        <div className="flex flex-col items-center justify-center py-16">
          <div className="w-10 h-10 border-4 border-[#d61353]/30 border-t-[#d61353] rounded-full animate-spin" />
          <p className="mt-3 text-gray-500">Chargement des documents...</p>
        </div>
      ) : error ? (
        <div className="text-center text-red-500 py-10">{error}</div>
      ) : documents.length === 0 ? (
        <div className="text-center py-16 text-gray-400">
          <BookOpen className="w-14 h-14 mx-auto mb-3 opacity-30" />
          <p className="text-lg font-medium">Aucun document trouvé</p>
          <p className="text-sm mt-1">Commencez par ajouter un document de service</p>
        </div>
      ) : (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
            {documents.map((doc) => {
              const cfg = TYPE_CONFIG[doc.type_fichier] || TYPE_CONFIG.TXT
              const Icon = cfg.icon
              return (
                <div
                  key={doc.id_document}
                  className="bg-white dark:bg-gray-900 rounded-2xl border border-gray-100 dark:border-gray-800 shadow-sm hover:shadow-md transition-shadow flex flex-col"
                >
                  {/* Card header */}
                  <div className="p-4 flex-1">
                    <div className="flex items-start justify-between gap-2 mb-3">
                      <div className="p-2 bg-gray-50 dark:bg-gray-800 rounded-lg">
                        <Icon className="w-6 h-6 text-[#d61353]" />
                      </div>
                      <span className={`px-2 py-0.5 rounded-full text-xs font-bold ${cfg.color}`}>
                        {cfg.label}
                      </span>
                    </div>
                    <h3 className="font-semibold text-gray-900 dark:text-white text-sm leading-snug mb-1 line-clamp-2">
                      {doc.titre}
                    </h3>
                    {doc.description && (
                      <p className="text-xs text-gray-400 line-clamp-2 mb-2">{doc.description}</p>
                    )}
                    <div className="space-y-1 mt-3">
                      {doc.service && (
                        <p className="text-xs text-gray-500 dark:text-gray-400">
                          <span className="font-medium">Service :</span> {doc.service.nom}
                        </p>
                      )}
                      <p className="text-xs text-gray-400">{formatSize(doc.taille_octets)}</p>
                      <p className="text-xs text-gray-400">
                        {new Date(doc.created_at).toLocaleDateString("fr-FR")}
                        {doc.createur && ` — ${doc.createur.prenom} ${doc.createur.nom}`}
                      </p>
                    </div>
                  </div>

                  {/* Card actions */}
                  <div className="px-4 pb-4 flex items-center gap-2">
                    <Link href={`/documentation/${doc.id_document}`} className="flex-1">
                      <button className="w-full flex items-center justify-center gap-1.5 px-3 py-2 bg-[#d61353] text-white rounded-lg text-xs font-medium hover:bg-[#b01044] transition">
                        <Eye className="w-3.5 h-3.5" />
                        Lire
                      </button>
                    </Link>
                    <a href={doc.url_fichier} target="_blank" rel="noopener noreferrer">
                      <button className="p-2 rounded-lg bg-blue-50 dark:bg-blue-900/30 text-blue-600 dark:text-blue-400 hover:bg-blue-100 transition" title="Télécharger">
                        <Download className="w-4 h-4" />
                      </button>
                    </a>
                    <button
                      onClick={() => { setSelected(doc); setIsDeleteOpen(true) }}
                      className="p-2 rounded-lg bg-red-50 dark:bg-red-900/30 text-red-600 dark:text-red-400 hover:bg-red-100 transition"
                      title="Supprimer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              )
            })}
          </div>
          {totalPages > 1 && <div className="mt-6"><Paginate pages={totalPages} currentPage={page} /></div>}
        </>
      )}

      <UploadDocumentModal
        isOpen={isUploadOpen}
        services={services}
        onClose={() => setIsUploadOpen(false)}
        onSuccess={() => { setIsUploadOpen(false); fetchDocuments() }}
      />

      {selected && (
        <DeleteDocumentModal
          isOpen={isDeleteOpen}
          document={selected}
          onClose={() => { setIsDeleteOpen(false); setSelected(null) }}
          onSuccess={() => { setIsDeleteOpen(false); setSelected(null); fetchDocuments() }}
        />
      )}
    </div>
  )
}
