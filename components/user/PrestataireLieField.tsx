"use client"

import { useEffect, useState } from "react"
import { X } from "lucide-react"
import { useAuth } from "@/app/context/AuthContext"

export interface PrestataireLie {
  id_prestataire: string
  nom: string
  prenom: string
}

interface Resultat extends PrestataireLie {
  contact?: string | null
  service?: { nom?: string } | null
}

interface PrestataireLieFieldProps {
  value: PrestataireLie | null
  onChange: (prestataire: PrestataireLie | null) => void
  inputCls: string
  labelCls: string
}

// Relie un compte superviseur à la fiche prestataire de la même personne (recherche par nom ou téléphone).
// Une fiche déjà reliée à un autre superviseur est refusée par l'API, avec le nom de ce superviseur.
export default function PrestataireLieField({ value, onChange, inputCls, labelCls }: PrestataireLieFieldProps) {
  const { apiClient } = useAuth()
  const [recherche, setRecherche] = useState("")
  const [resultats, setResultats] = useState<Resultat[]>([])
  const [etat, setEtat] = useState<"repos" | "chargement" | "erreur" | "pret">("repos")

  useEffect(() => {
    const texte = recherche.trim()
    if (texte.length < 2) { setResultats([]); setEtat("repos"); return }
    let annule = false
    setEtat("chargement")
    const minuterie = setTimeout(async () => {
      try {
        const res = await apiClient(`/api/prestataires?page=1&limit=10&search=${encodeURIComponent(texte)}`)
        if (!res.ok) throw new Error()
        const data = await res.json()
        if (!annule) { setResultats(data.prestataires ?? []); setEtat("pret") }
      } catch {
        if (!annule) { setResultats([]); setEtat("erreur") }
      }
    }, 350)
    return () => { annule = true; clearTimeout(minuterie) }
  }, [recherche, apiClient])

  return (
    <div>
      <label htmlFor="prestataire_lie" className={labelCls}>Cette personne est aussi le prestataire</label>
      {value ? (
        <div className={`${inputCls} flex items-center justify-between gap-2`}>
          <span className="truncate">{value.nom} {value.prenom}</span>
          <button type="button" onClick={() => onChange(null)} aria-label="Retirer le lien avec ce prestataire" title="Retirer le lien" className="text-gray-400 hover:text-[#d61353] transition max-sm:min-w-11 max-sm:min-h-11 max-sm:inline-flex max-sm:items-center max-sm:justify-center">
            <X className="w-4 h-4" />
          </button>
        </div>
      ) : (
        <>
          <input id="prestataire_lie" type="text" autoComplete="off" placeholder="Non — ou rechercher par nom" value={recherche} onChange={(e) => setRecherche(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") e.preventDefault() }} className={inputCls} />
          {etat === "chargement" && <p className="text-xs text-gray-400 mt-1">Recherche…</p>}
          {etat === "erreur" && <p className="text-xs text-red-500 mt-1">Impossible de charger les prestataires.</p>}
          {etat === "pret" && resultats.length === 0 && <p className="text-xs text-gray-400 mt-1">Aucun prestataire trouvé.</p>}
          {resultats.length > 0 && (
            <ul className="mt-1 max-h-44 overflow-y-auto border border-gray-200 dark:border-gray-600 rounded-lg divide-y divide-gray-100 dark:divide-gray-700">
              {resultats.map((p) => (
                <li key={p.id_prestataire}>
                  <button type="button" onClick={() => { onChange({ id_prestataire: p.id_prestataire, nom: p.nom, prenom: p.prenom }); setRecherche("") }} className="w-full text-left px-3 py-2 text-sm text-gray-900 dark:text-white hover:bg-gray-50 dark:hover:bg-gray-700 transition">
                    {p.nom} {p.prenom}
                    <span className="block text-xs text-gray-400">{[p.service?.nom, p.contact].filter(Boolean).join(" · ")}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </>
      )}
      <p className="text-xs text-gray-400 mt-1">S&apos;il supervise et participe à la même campagne (sans véhicule), il a un seul paiement : supervision + prestation.</p>
    </div>
  )
}
