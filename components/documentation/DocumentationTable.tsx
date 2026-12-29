"use client"

import { chargerToutesLesPages } from "@/lib/utils/toutesLesPages"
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
  const { apiClient, hasPermission } = useAuth()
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
    if (searchInput === searchFromUrl) return
    const timer = setTimeout(() => {
      const params = new URLSearchParams(searchParams?.toString())
      if (searchInput) { params.set("search", searchInput) } else { params.delete("search") }
      params.set("page", "1")
      router.push(`${pathname}?${params.toString()}`)
    }, 400)
    return () => clearTimeout(timer)
  }, [searchInput, searchFromUrl, searchParams, pathname, router])

  useEffect(() => {
    chargerToutesLesPages<any>(apiClient, "/api/services", "services")
      .then(tous => { if (tous) setServices(tous) })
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

  const canUpload = hasPermission("documentation.ecriture")

  return (
    <div className="min-h-screen bg-gray-50 dark:bg-gray-900 p-4 sm:p-6">

      {/* En-tête */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 mb-6">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-[#d61353]/10 flex items-center justify-center shrink-0">
            <BookOpen className="w-5 h-5 text-[#d61353]" />
          </div>
          <div>
            <h1 className="text-lg font-bold text-gray-900 dark:text-white">Documentation</h1>
            <p className="text-xs text-gray-400 dark:text-gray-500">{documents.length} document{documents.length > 1 ? "s" : ""}</p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative flex-1 sm:w-56">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
            <Input placeholder="Rechercher..." value={searchInput} onChange={(e) => setSearchInput(e.target.value)} className="pl-9 h-9 bg-white dark:bg-gray-800 border-gray-200 dark:border-gray-700 text-sm" />
          </div>
          <button onClick={() => setShowFilters(!showFilters)} className={`flex items-center gap-1.5 px-3 h-9 rounded-lg text-sm font-medium transition border ${showFilters ? "bg-[#d61353]/10 text-[#d61353] border-[#d61353]/30" : "bg-white dark:bg-gray-800 text-gray-600 dark:text-gray-300 border-gray-200 dark:border-gray-700 hover:bg-gray-50 dark:hover:bg-gray-700"}`}>
            <Filter className="w-4 h-4" /> Filtres
          </button>
          {canUpload && (
            <button onClick={() => setIsUploadOpen(true)} className="flex items-center gap-2 bg-[#d61353] hover:bg-[#b01044] text-white px-4 h-9 rounded-lg transition text-sm font-medium shadow-sm whitespace-nowrap">
              <Plus className="w-4 h-4" />
              <span className="hidden sm:inline">Ajouter un document</span>
              <span className="sm:hidden">Ajouter</span>
            </button>
          )}
        </div>
      </div>

      {/* Filtres */}
      {showFilters && (
        <div className="mb-5 p-4 bg-white dark:bg-gray-800 rounded-xl border border-gray-100 dark:border-gray-700 shadow-sm">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-gray-500 dark:text-gray-400 uppercase tracking-wide mb-1.5">Service</label>
              <select value={filterService} onChange={(e) => setFilterService(e.target.value)} className="w-full px-3 py-2 border border-gray-200 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-700 text-sm text-gray-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#d61353]/30">
                <option value="">Tous les services</option>
                {services.map(s => <option key={s.id_service} value={s.id_service}>{s.nom}</option>)}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-gray-500 dark:text-gray-400 uppercase tracking-wide mb-1.5">Type de fichier</label>
              <select value={filterType} onChange={(e) => setFilterType(e.target.value)} className="w-full px-3 py-2 border border-gray-200 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-700 text-sm text-gray-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#d61353]/30">
                <option value="">Tous les types</option>
                <option value="TXT">Texte (.txt)</option>
                <option value="MD">Markdown (.md)</option>
                <option value="PDF">PDF (.pdf)</option>
                <option value="DOCX">Word (.docx)</option>
                <option value="DOC">Word ancien (.doc)</option>
              </select>
            </div>
          </div>
          <div className="flex justify-end mt-3">
            <button onClick={() => { setSearchInput(""); setFilterService(""); setFilterType(""); router.push(pathname) }} className="text-xs text-gray-500 dark:text-gray-400 hover:text-[#d61353] transition px-3 py-1.5 rounded-lg hover:bg-gray-50 dark:hover:bg-gray-700">
              Réinitialiser les filtres
            </button>
          </div>
        </div>
      )}

      {/* Contenu */}
      {loading ? (
        <div className="flex flex-col items-center justify-center py-20 gap-3">
          <div className="w-8 h-8 border-4 border-[#d61353]/20 border-t-[#d61353] rounded-full animate-spin" />
          <p className="text-sm text-gray-400">Chargement des documents...</p>
        </div>
      ) : error ? (
        <div className="text-center py-12 text-red-500 text-sm">{error}</div>
      ) : documents.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-20 gap-4">
          <div className="w-16 h-16 rounded-2xl bg-gray-100 dark:bg-gray-800 flex items-center justify-center">
            <BookOpen className="w-8 h-8 text-gray-300 dark:text-gray-600" />
          </div>
          <div className="text-center">
            <p className="text-base font-semibold text-gray-600 dark:text-gray-300">Aucun document trouvé</p>
            <p className="text-sm text-gray-400 mt-1">Commencez par ajouter un document de service</p>
          </div>
        </div>
      ) : (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
            {documents.map((doc) => {
              const cfg = TYPE_CONFIG[doc.type_fichier] || TYPE_CONFIG.TXT
              const Icon = cfg.icon
              return (
                <div key={doc.id_document} className="bg-white dark:bg-gray-800 rounded-xl border border-gray-100 dark:border-gray-700 shadow-sm hover:shadow-md transition-all duration-200 flex flex-col group">
                  <div className="p-4 flex-1">
                    <div className="flex items-start justify-between gap-2 mb-3">
                      <div className="w-10 h-10 rounded-xl bg-[#d61353]/10 flex items-center justify-center shrink-0">
                        <Icon className="w-5 h-5 text-[#d61353]" />
                      </div>
                      <span className={`px-2 py-0.5 rounded-full text-xs font-bold ring-1 ${cfg.color}`}>{cfg.label}</span>
                    </div>
                    <h3 className="font-semibold text-gray-900 dark:text-white text-sm leading-snug mb-1 line-clamp-2 group-hover:text-[#d61353] transition-colors">{doc.titre}</h3>
                    {doc.description && <p className="text-xs text-gray-400 line-clamp-2 mt-1">{doc.description}</p>}
                    <div className="mt-3 space-y-1.5">
                      {doc.service && (
                        <div className="flex items-center gap-1.5">
                          <span className="w-1.5 h-1.5 rounded-full bg-[#d61353]/60 shrink-0" />
                          <span className="text-xs text-gray-500 dark:text-gray-400">{doc.service.nom}</span>
                        </div>
                      )}
                      <div className="flex items-center justify-between text-xs text-gray-400">
                        <span>{formatSize(doc.taille_octets)}</span>
                        <span>{new Date(doc.created_at).toLocaleDateString("fr-FR")}</span>
                      </div>
                      {doc.createur && (
                        <p className="text-xs text-gray-400">{doc.createur.prenom} {doc.createur.nom}</p>
                      )}
                    </div>
                  </div>
                  <div className="px-4 pb-4 pt-2 border-t border-gray-50 dark:border-gray-700/50 flex items-center gap-2">
                    <Link href={`/documentation/${doc.id_document}`} className="flex-1">
                      <button className="w-full flex items-center justify-center gap-1.5 px-3 py-2 bg-[#d61353] text-white rounded-lg text-xs font-medium hover:bg-[#b01044] transition shadow-sm shadow-[#d61353]/20">
                        <Eye className="w-3.5 h-3.5" /> Lire
                      </button>
                    </Link>
                    <a href={doc.url_fichier} target="_blank" rel="noopener noreferrer">
                      <button title="Télécharger" aria-label="Télécharger" className="p-2 rounded-lg bg-blue-50 dark:bg-blue-900/20 text-blue-600 dark:text-blue-400 hover:bg-blue-100 dark:hover:bg-blue-900/40 transition">
                        <Download className="w-4 h-4" />
                      </button>
                    </a>
                    {canUpload && (
                      <button title="Supprimer" aria-label="Supprimer" onClick={() => { setSelected(doc); setIsDeleteOpen(true) }} className="p-2 rounded-lg bg-red-50 dark:bg-red-900/20 text-red-500 dark:text-red-400 hover:bg-red-100 dark:hover:bg-red-900/40 transition">
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                </div>
              )
            })}
          </div>
          {totalPages > 1 && <div className="mt-6"><Paginate pages={totalPages} currentPage={page} /></div>}
        </>
      )}

      <UploadDocumentModal isOpen={isUploadOpen} services={services} onClose={() => setIsUploadOpen(false)} onSuccess={() => { setIsUploadOpen(false); fetchDocuments() }} />
      {selected && <DeleteDocumentModal isOpen={isDeleteOpen} document={selected} onClose={() => { setIsDeleteOpen(false); setSelected(null) }} onSuccess={() => { setIsDeleteOpen(false); setSelected(null); fetchDocuments() }} />}
    </div>
  )
}
