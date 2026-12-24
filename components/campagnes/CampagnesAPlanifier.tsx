"use client"

import { useCallback, useEffect, useState } from "react"
import { CalendarClock, CalendarPlus, Trash2 } from "lucide-react"
import { toast } from "react-toastify"
import { useSearchParams } from "next/navigation"
import { useAuth } from "@/app/context/AuthContext"
import { libelleDuree } from "@/lib/business/campagnesProformaRegles"
import { formaterDateHeureBenin } from "@/lib/utils/dateHeureBenin"
import PlanifierCampagneModal, { type CampagneAPlanifier } from "./PlanifierCampagneModal"

/**
 * En haut de la page Campagnes : campagnes venues de Proforma (proforma validée) sans date, à planifier.
 * Visible seulement pour ceux qui créent les campagnes, et seulement s'il y en a.
 */
export default function CampagnesAPlanifier({ onPlanifiee }: { onPlanifiee: () => void }) {
  const { apiClient, hasPermission } = useAuth()
  const peutPlanifier = hasPermission("campagnes.ecriture")
  const peutRetirer = hasPermission("campagnes.suppression")
  const [lignes, setLignes] = useState<CampagneAPlanifier[]>([])
  const [choisie, setChoisie] = useState<CampagneAPlanifier | null>(null)
  const [retrait, setRetrait] = useState<string | null>(null)
  const searchParams = useSearchParams()
  const aOuvrir = searchParams?.get("a_planifier")

  const charger = useCallback(async () => {
    if (!peutPlanifier) return
    try {
      const res = await apiClient("/api/campagnes/a-planifier")
      if (!res.ok) return
      const data = await res.json()
      setLignes(data.a_planifier || [])
    } catch (e) {
      console.error("Campagnes à planifier :", e)
    }
  }, [apiClient, peutPlanifier])

  useEffect(() => { charger() }, [charger])

  // Lien d'une notification (?a_planifier=…) : ouvre directement la fenêtre « Planifier ».
  useEffect(() => {
    if (!aOuvrir) return
    const ligne = lignes.find((l) => l.id_a_planifier === aOuvrir)
    if (ligne) setChoisie(ligne)
  }, [aOuvrir, lignes])

  const retirer = async (ligne: CampagneAPlanifier) => {
    if (!window.confirm(`Retirer « ${ligne.nom_campagne} » des campagnes à planifier ? Elle ne sera pas créée.`)) return
    setRetrait(ligne.id_a_planifier)
    try {
      const res = await apiClient(`/api/campagnes/a-planifier/${ligne.id_a_planifier}`, { method: "DELETE" })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(data.error || "Retrait impossible.")
      toast.success("Campagne retirée.")
      charger()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Retrait impossible.")
    } finally {
      setRetrait(null)
    }
  }

  if (!peutPlanifier || lignes.length === 0) return null

  return (
    <>
      <div className="mb-6 rounded-xl border border-amber-200 dark:border-amber-800 bg-amber-50/60 dark:bg-amber-900/10">
        <div className="flex items-center gap-2 px-4 py-3 border-b border-amber-200/70 dark:border-amber-800/60">
          <CalendarClock className="w-4 h-4 text-amber-700 dark:text-amber-400" />
          <h2 className="text-sm font-semibold text-amber-900 dark:text-amber-300">
            À planifier ({lignes.length})
          </h2>
          <span className="text-xs text-amber-800/70 dark:text-amber-400/70 hidden sm:inline">
            Campagnes venues de Proforma, sans date : donnez leur date de début, leur lieu et leur gestionnaire.
          </span>
        </div>
        <ul className="divide-y divide-amber-200/60 dark:divide-amber-800/50">
          {lignes.map((l) => {
            const duree = libelleDuree(l.duree_prevue, l.unite_duree)
            return (
              <li key={l.id_a_planifier} className="flex flex-col sm:flex-row sm:items-center gap-2 px-4 py-3">
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium text-gray-900 dark:text-white truncate" title={l.nom_campagne}>{l.nom_campagne}</p>
                  <p className="text-xs text-gray-500 dark:text-gray-400">
                    {l.client.entreprise} · {l.service.nom}
                    {l.quantite_service != null && ` · ${l.quantite_service} unité${l.quantite_service > 1 ? "s" : ""}`}
                    {` · ${l.nbr_prestataire != null ? `${l.nbr_prestataire} prestataire${l.nbr_prestataire > 1 ? "s" : ""}` : "prestataires à définir"}`}
                    {duree && ` · ${duree}`}
                    {l.numero_proforma && ` · proforma ${l.numero_proforma}`}
                    {` · reçue le ${formaterDateHeureBenin(l.date_creation, false)}`}
                  </p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    onClick={() => setChoisie(l)}
                    className="flex items-center gap-1.5 bg-[#d61353] hover:bg-[#b01044] text-white px-3 h-8 rounded-lg text-xs font-semibold shadow-sm transition max-sm:h-10 max-sm:flex-1"
                  >
                    <CalendarPlus className="w-3.5 h-3.5" />
                    Planifier
                  </button>
                  {peutRetirer && (
                    <button
                      onClick={() => retirer(l)}
                      disabled={retrait === l.id_a_planifier}
                      title="Retirer : la campagne ne sera pas créée"
                      className="flex items-center justify-center w-8 h-8 rounded-lg text-gray-400 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-900/20 transition disabled:opacity-50 max-sm:w-10 max-sm:h-10"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              </li>
            )
          })}
        </ul>
      </div>

      <PlanifierCampagneModal
        campagne={choisie}
        onClose={() => setChoisie(null)}
        onPlanifiee={() => { setChoisie(null); charger(); onPlanifiee() }}
      />
    </>
  )
}
