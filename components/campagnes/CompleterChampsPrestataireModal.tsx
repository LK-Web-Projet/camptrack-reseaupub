"use client"

// Saisie, depuis l'affectation à une campagne, des champs obligatoires qui manquent à un prestataire pour
// recevoir le service de la campagne (réponse 400, details.code = "CHAMPS_A_COMPLETER", voir
// POST /api/prestataires/[id]/services-secondaires). Ces champs n'apparaissent pas dans la fiche tant que
// le prestataire n'a pas ce service : c'est donc ici qu'ils se remplissent.

import { useState } from "react"
import { ClipboardList, X } from "lucide-react"
import { toast } from "react-toastify"
import { useAuth } from "@/app/context/AuthContext"
import { buildDonneesPayload } from "@/lib/prestataires/donneesPayload"
import type { ServiceChampPrestataire } from "@/components/services/ServiceChampPrestataireFormModal"

export type ChampACompleter = ServiceChampPrestataire & { valeur_proposee: unknown }

/** Lit la réponse d'erreur de l'API : renvoie les champs à saisir, ou null si l'erreur est autre. */
export function lireChampsACompleter(status: number, corps: unknown): ChampACompleter[] | null {
  if (status !== 400 || !corps || typeof corps !== "object") return null
  const { details } = corps as { details?: { code?: unknown; champs?: unknown } }
  if (details?.code !== "CHAMPS_A_COMPLETER" || !Array.isArray(details.champs) || details.champs.length === 0) return null
  return details.champs as ChampACompleter[]
}

interface Props {
  prestataire: { id_prestataire: string; nom?: string; prenom?: string }
  idService: string
  nomService: string
  champs: ChampACompleter[]
  onClose: () => void
  /** Champs enregistrés et service ajouté : l'affectation peut reprendre. */
  onComplete: () => void
}

const inputCls = "w-full px-3 h-9 text-sm border border-gray-200 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-700 text-gray-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#d61353]/30 focus:border-[#d61353] transition"
const TYPES_INPUT = { NOMBRE: "number", TEXTE: "text", HEURE: "time" } as const

function valeurInitiale(champ: ChampACompleter): string | boolean {
  if (champ.type_champ === "BOOLEEN") return champ.valeur_proposee === true
  return champ.valeur_proposee == null ? "" : String(champ.valeur_proposee)
}

export default function CompleterChampsPrestataireModal({ prestataire, idService, nomService, champs, onClose, onComplete }: Props) {
  const { apiClient } = useAuth()
  const [enregistrement, setEnregistrement] = useState(false)
  const [valeurs, setValeurs] = useState<Record<string, string | boolean>>(
    () => Object.fromEntries(champs.map((c) => [c.cle, valeurInitiale(c)]))
  )
  const changer = (cle: string, valeur: string | boolean) => setValeurs((prev) => ({ ...prev, [cle]: valeur }))

  const enregistrer = async (e: React.FormEvent) => {
    e.preventDefault()
    const vide = champs.find((c) => c.obligatoire && typeof valeurs[c.cle] === "string" && !(valeurs[c.cle] as string).trim())
    if (vide) { toast.error(`Le champ "${vide.label}" est requis`); return }

    setEnregistrement(true)
    try {
      const res = await apiClient(`/api/prestataires/${prestataire.id_prestataire}/services-secondaires`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id_service: idService,
          donnees: buildDonneesPayload(champs, valeurs, { effacerVides: true }),
        }),
      })
      const corps = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(corps?.error || "Erreur lors de l'enregistrement")
      onComplete()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Erreur lors de l'enregistrement")
    } finally {
      setEnregistrement(false)
    }
  }

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center p-4 max-sm:items-end max-sm:p-0">
      <div className="fixed inset-0 bg-black/50 backdrop-blur-sm" />
      <form onSubmit={enregistrer} className="relative z-10 w-full max-w-md max-h-[90vh] flex flex-col bg-white dark:bg-gray-800 rounded-2xl shadow-2xl overflow-hidden max-sm:w-full max-sm:rounded-b-none max-sm:max-h-[92dvh] max-sm:border-b-[length:env(safe-area-inset-bottom)] max-sm:border-b-transparent max-sm:animate-in max-sm:slide-in-from-bottom max-sm:duration-200">
        <div className="flex items-center justify-between px-5 py-4 border-b border-gray-100 dark:border-gray-700 shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 rounded-xl bg-[#d61353]/10 flex items-center justify-center shrink-0">
              <ClipboardList className="w-4 h-4 text-[#d61353]" />
            </div>
            <div>
              <h2 className="text-base font-bold text-gray-900 dark:text-white">Informations à compléter</h2>
              <p className="text-xs text-gray-400">{prestataire.nom} {prestataire.prenom}</p>
            </div>
          </div>
          <button type="button" onClick={onClose} disabled={enregistrement} aria-label="Fermer" className="w-8 h-8 flex items-center justify-center rounded-lg text-gray-400 hover:bg-gray-100 dark:hover:bg-gray-700 transition max-sm:min-w-11 max-sm:min-h-11 max-sm:inline-flex max-sm:items-center max-sm:justify-center">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-5 py-4 space-y-4">
          <p className="text-xs text-gray-500 dark:text-gray-400">
            Ces informations sont nécessaires pour ajouter le service « {nomService} » à ce prestataire. Elles
            seront enregistrées dans sa fiche, puis l&apos;affectation continuera.
          </p>
          {champs.map((champ) => {
            const id = `complement-${champ.cle}`
            const texte = String(valeurs[champ.cle] ?? "")
            return (
              <div key={champ.cle}>
                <label htmlFor={id} className="block text-sm font-medium mb-1 text-gray-700 dark:text-gray-300">
                  {champ.label} {champ.obligatoire && <span className="text-[#d61353]">*</span>}
                  {champ.unite && <span className="text-gray-400 font-normal"> ({champ.unite})</span>}
                </label>
                {champ.type_champ === "BOOLEEN" ? (
                  <label className="flex items-center gap-2 h-9 text-sm text-gray-700 dark:text-gray-300">
                    <input id={id} type="checkbox" checked={valeurs[champ.cle] === true} onChange={(e) => changer(champ.cle, e.target.checked)} className="w-4 h-4 rounded accent-[#d61353]" />
                    Oui
                  </label>
                ) : champ.type_champ === "LISTE_CHOIX" ? (
                  <select id={id} value={texte} onChange={(e) => changer(champ.cle, e.target.value)} className={inputCls}>
                    <option value="">Sélectionner…</option>
                    {(champ.options ?? []).map((o) => <option key={o} value={o}>{o}</option>)}
                  </select>
                ) : (
                  <input
                    id={id}
                    type={TYPES_INPUT[champ.type_champ]}
                    step={champ.type_champ === "NOMBRE" ? "any" : undefined}
                    value={texte}
                    onChange={(e) => changer(champ.cle, e.target.value)}
                    className={inputCls}
                  />
                )}
              </div>
            )
          })}
        </div>

        <div className="flex items-center justify-end gap-3 px-5 py-4 border-t border-gray-100 dark:border-gray-700 bg-gray-50/50 dark:bg-gray-800/50 shrink-0">
          <button type="button" onClick={onClose} disabled={enregistrement} className="px-4 h-9 rounded-lg text-sm font-medium text-gray-600 dark:text-gray-300 bg-white dark:bg-gray-700 border border-gray-200 dark:border-gray-600 hover:bg-gray-50 transition max-sm:h-11 max-sm:flex-1">
            Annuler
          </button>
          <button type="submit" disabled={enregistrement} className="px-5 h-9 bg-[#d61353] hover:bg-[#b01044] disabled:opacity-50 text-white text-sm font-semibold rounded-lg shadow-sm transition max-sm:h-11 max-sm:flex-1">
            {enregistrement ? "Enregistrement..." : "Enregistrer et assigner"}
          </button>
        </div>
      </form>
    </div>
  )
}
