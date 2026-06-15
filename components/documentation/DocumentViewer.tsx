"use client"

import { useState, useEffect } from "react"
import ReactMarkdown from "react-markdown"
import remarkGfm from "remark-gfm"
import { useAuth } from "@/app/context/AuthContext"
import { AlertCircle, Loader2 } from "lucide-react"

interface Props {
  documentId: string
  typeFichier: "TXT" | "MD" | "PDF" | "DOCX" | "DOC"
}

interface ContentResponse {
  type: string
  content?: string
  url?: string
}

export default function DocumentViewer({ documentId, typeFichier }: Props) {
  const { apiClient } = useAuth()
  const [data, setData] = useState<ContentResponse | null>(null)
  const [loadedId, setLoadedId] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  // loading est vrai tant que le document en cours n'a pas encore été chargé
  const loading = loadedId !== documentId

  useEffect(() => {
    let cancelled = false

    apiClient(`/api/documentation/${documentId}/contenu`)
      .then(async (res) => {
        if (!res.ok) {
          const body = await res.json().catch(() => ({})) as Record<string, unknown>
          throw new Error(typeof body.error === "string" ? body.error : `Erreur ${res.status}`)
        }
        return res.json() as Promise<ContentResponse>
      })
      .then((json) => { if (!cancelled) { setData(json); setError(null); setLoadedId(documentId) } })
      .catch((err: unknown) => { if (!cancelled) { setError(err instanceof Error ? err.message : "Erreur de chargement"); setData(null); setLoadedId(documentId) } })

    return () => { cancelled = true }
  }, [documentId, apiClient])

  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center py-20 text-gray-400">
        <Loader2 className="w-8 h-8 animate-spin mb-3 text-[#d61353]" />
        <p className="text-sm">Chargement du document...</p>
      </div>
    )
  }

  if (error || !data) {
    return (
      <div className="flex flex-col items-center justify-center py-16 text-red-500 gap-2">
        <AlertCircle className="w-8 h-8" />
        <p className="text-sm">{error || "Impossible de charger le contenu"}</p>
      </div>
    )
  }

  // ─── PDF — viewer intégré ────────────────────────────────────────────────
  if (data.type === "PDF" && data.url) {
    return (
      <div className="w-full h-full min-h-[75vh] rounded-xl overflow-hidden border border-gray-200 dark:border-gray-700">
        <iframe
          src={`${data.url}#toolbar=1&navpanes=1&scrollbar=1`}
          className="w-full h-full min-h-[75vh]"
          title="Visionneur PDF"
        />
      </div>
    )
  }

  // ─── DOCX/DOC — HTML converti par mammoth ───────────────────────────────
  if (data.type === "HTML" && data.content) {
    return (
      <div className="bg-white dark:bg-gray-900 rounded-xl border border-gray-200 dark:border-gray-700 p-6 overflow-auto">
        <div
          className="
            prose prose-sm sm:prose max-w-none dark:prose-invert
            prose-headings:text-gray-800 dark:prose-headings:text-gray-200
            prose-p:text-gray-700 dark:prose-p:text-gray-300
            prose-table:border prose-td:border prose-th:border
            prose-td:px-3 prose-td:py-2 prose-th:px-3 prose-th:py-2 prose-th:bg-gray-100 dark:prose-th:bg-gray-800
          "
          dangerouslySetInnerHTML={{ __html: data.content }}
        />
      </div>
    )
  }

  // ─── MD — renderer Markdown avec GFM ────────────────────────────────────
  if (data.type === "MD" && data.content) {
    return (
      <div className="bg-white dark:bg-gray-900 rounded-xl border border-gray-200 dark:border-gray-700 p-6 overflow-auto">
        <div className="
            prose prose-sm sm:prose max-w-none dark:prose-invert
            prose-headings:text-gray-800 dark:prose-headings:text-gray-200
            prose-p:text-gray-700 dark:prose-p:text-gray-300
            prose-a:text-[#d61353] hover:prose-a:underline
            prose-code:bg-gray-100 dark:prose-code:bg-gray-800 prose-code:px-1 prose-code:rounded
            prose-pre:bg-gray-900 prose-pre:text-gray-100
            prose-blockquote:border-l-[#d61353] prose-blockquote:text-gray-500
            prose-table:w-full prose-td:border prose-th:border
            prose-td:px-3 prose-td:py-2 prose-th:px-3 prose-th:py-2 prose-th:bg-gray-100 dark:prose-th:bg-gray-800
          ">
          <ReactMarkdown
            remarkPlugins={[remarkGfm]}
            components={{
              h1: ({ children }) => <h1 className="text-2xl font-bold border-b pb-2 mb-4">{children}</h1>,
              h2: ({ children }) => <h2 className="text-xl font-semibold mt-6 mb-3">{children}</h2>,
              h3: ({ children }) => <h3 className="text-lg font-medium mt-4 mb-2">{children}</h3>,
              code: ({ className, children, ...props }) => {
                const isBlock = className?.includes("language-")
                return isBlock ? (
                  <code className="block bg-gray-900 text-green-400 rounded-lg p-4 text-sm font-mono overflow-x-auto whitespace-pre" {...props}>
                    {children}
                  </code>
                ) : (
                  <code className="bg-gray-100 dark:bg-gray-800 text-[#d61353] px-1.5 py-0.5 rounded text-sm font-mono" {...props}>
                    {children}
                  </code>
                )
              },
            }}
          >
            {data.content}
          </ReactMarkdown>
        </div>
      </div>
    )
  }

  // ─── TXT — texte brut avec numéros de ligne ──────────────────────────────
  if (data.content) {
    const lines = data.content.split("\n")
    return (
      <div className="bg-gray-950 rounded-xl border border-gray-700 overflow-auto">
        <div className="flex items-center justify-between px-4 py-2 bg-gray-900 border-b border-gray-700">
          <span className="text-xs text-gray-400 font-mono">{lines.length} lignes</span>
          <span className="text-xs text-gray-500 font-mono">TEXTE BRUT</span>
        </div>
        <div className="overflow-auto max-h-[70vh]">
          <table className="w-full text-sm font-mono">
            <tbody>
              {lines.map((line, i) => (
                <tr key={i} className="hover:bg-gray-900/60 group">
                  <td className="select-none text-right pr-4 pl-3 py-0.5 text-gray-600 text-xs w-12 border-r border-gray-800 group-hover:text-gray-500">
                    {i + 1}
                  </td>
                  <td className="pl-4 pr-3 py-0.5 text-gray-200 whitespace-pre">
                    {line || " "}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    )
  }

  return <div className="text-center py-10 text-gray-400 text-sm">Contenu vide</div>
}
