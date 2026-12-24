"use client"

import { useEffect, useState } from "react"
import { Link2, Link2Off, Search, X } from "lucide-react"
import { toast } from "react-toastify"
import { useAuth } from "@/app/context/AuthContext"

interface ClientProforma {
  id: string
  nom: string
  email: string | null
  telephone: string | null
  ville: string | null
  relie_a: { id_client: string; entreprise: string } | null
}

export interface ClientARelier {
  id_client: string
  entreprise?: string | null
  nom?: string | null
  id_client_proforma?: string | null
}

const inputCls = "w-full pl-9 pr-3 h-9 text-sm border border-gray-200 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-700 text-gray-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#d61353]/30 focus:border-[#d61353] transition"

/**
 * Relier une fiche client CampTrack à sa fiche Proforma (Proforma est la source des clients) : recherche
 * dans les clients de Proforma, puis « Relier ». Le nom de Proforma est repris comme nom d'entreprise.
 * Une fiche déjà reliée peut aussi être déliée.
 */
export default function RelierClientProformaModal({
  client,
  onClose,
  onRelie,
}: {
  client: ClientARelier | null
  onClose: () => void
  onRelie: (maj: { id_client: string; entreprise: string; id_client_proforma: string | null }) => void
}) {
  const { apiClient } = useAuth()
  const [recherche, setRecherche] = useState("")
  const [resultats, setResultats] = useState<ClientProforma[] | null>(null)
  const [chargement, setChargement] = useState(false)
  const [envoi, setEnvoi] = useState<string | null>(null)

  useEffect(() => {
    if (!client) return
    setRecherche(client.entreprise || client.nom || "")
    setResultats(null)
  }, [client])

  // Recherche dans Proforma, 400 ms après la dernière frappe.
  useEffect(() => {
    if (!client) return
    const q = recherche.trim()
    if (q.length < 2) { setResultats(null); return }
    const minuterie = setTimeout(async () => {
      setChargement(true)
      try {
        const res = await apiClient(`/api/proformas/clients?search=${encodeURIComponent(q)}`)
        const data = await res.json().catch(() => ({}))
        if (!res.ok) throw new Error(data.error || "Recherche impossible dans Proforma.")
        setResultats(data.clients || [])
      } catch (err) {
        toast.error(err instanceof Error ? err.message : "Recherche impossible dans Proforma.")
        setResultats([])
      } finally {
        setChargement(false)
      }
    }, 400)
    return () => clearTimeout(minuterie)
  }, [recherche, client, apiClient])

  if (!client) return null

  const enregistrer = async (idProforma: string | null, nom?: string) => {
    setEnvoi(idProforma ?? "delier")
    try {
      const res = await apiClient(`/api/clients/${client.id_client}/proforma`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id_client_proforma: idProforma, nom }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(data.error || "Le lien n'a pas pu être enregistré.")
      toast.success(data.message || "Enregistré.")
      onRelie(data.client)
      onClose()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Le lien n'a pas pu être enregistré.")
    } finally {
      setEnvoi(null)
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 max-sm:items-end max-sm:p-0">
      <div className="fixed inset-0 bg-black/50 backdrop-blur-sm" onClick={() => !envoi && onClose()} />
      <div className="relative z-10 w-full max-w-lg bg-white dark:bg-gray-800 rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[85vh] max-sm:rounded-b-none">
        <div className="flex items-center justify-between px-5 py-4 border-b border-gray-100 dark:border-gray-700 shrink-0">
          <div className="min-w-0">
            <h2 className="text-base font-bold text-gray-900 dark:text-white">Relier à Proforma</h2>
            <p className="text-xs text-gray-500 dark:text-gray-400 truncate">{client.entreprise || client.nom}</p>
          </div>
          <button onClick={onClose} className="w-8 h-8 flex items-center justify-center rounded-lg text-gray-400 hover:text-gray-600 hover:bg-gray-100 dark:hover:bg-gray-700 transition max-sm:min-w-11 max-sm:min-h-11">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="px-5 pt-4 space-y-3 shrink-0">
          <p className="text-xs text-gray-500 dark:text-gray-400">
            Les clients viennent de Proforma. Reliez cette fiche à la sienne : les campagnes envoyées par Proforma la retrouveront.
          </p>
          {client.id_client_proforma && (
            <div className="flex items-center justify-between gap-2 rounded-lg bg-emerald-50 dark:bg-emerald-900/20 px-3 py-2">
              <span className="text-xs text-emerald-700 dark:text-emerald-400">Cette fiche est déjà reliée à Proforma.</span>
              <button
                onClick={() => enregistrer(null)}
                disabled={!!envoi}
                className="inline-flex items-center gap-1 text-xs font-medium text-red-600 hover:underline disabled:opacity-50"
              >
                <Link2Off className="w-3.5 h-3.5" /> Délier
              </button>
            </div>
          )}
          <div className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
            <input value={recherche} onChange={(e) => setRecherche(e.target.value)} placeholder="Nom ou e-mail du client dans Proforma" className={inputCls} autoFocus />
          </div>
        </div>

        <div className="flex-1 overflow-y-auto px-5 py-3">
          {chargement && <p className="text-xs text-gray-400 py-2">Recherche dans Proforma…</p>}
          {!chargement && resultats?.length === 0 && <p className="text-xs text-gray-400 py-2">Aucun client trouvé dans Proforma.</p>}
          <ul className="divide-y divide-gray-100 dark:divide-gray-700">
            {resultats?.map((r) => {
              const actuel = r.id === client.id_client_proforma
              const ailleurs = r.relie_a && r.relie_a.id_client !== client.id_client
              return (
                <li key={r.id} className="flex items-center gap-3 py-2.5">
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-medium text-gray-900 dark:text-white truncate">{r.nom}</p>
                    <p className="text-xs text-gray-400 truncate">{[r.email, r.telephone, r.ville].filter(Boolean).join(" · ") || "—"}</p>
                    {ailleurs && <p className="text-[11px] text-amber-700 dark:text-amber-400">Déjà relié à « {r.relie_a!.entreprise} »</p>}
                  </div>
                  {actuel ? (
                    <span className="text-xs font-medium text-emerald-600">Relié</span>
                  ) : (
                    <button
                      onClick={() => enregistrer(r.id, r.nom)}
                      disabled={!!envoi || !!ailleurs}
                      className="inline-flex items-center gap-1 px-3 h-8 rounded-lg bg-[#d61353] hover:bg-[#b01044] text-white text-xs font-semibold disabled:opacity-40 transition"
                    >
                      <Link2 className="w-3.5 h-3.5" /> Relier
                    </button>
                  )}
                </li>
              )
            })}
          </ul>
        </div>
      </div>
    </div>
  )
}
