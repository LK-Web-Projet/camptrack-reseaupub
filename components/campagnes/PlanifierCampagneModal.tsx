"use client"

import { chargerToutesLesPages } from "@/lib/utils/toutesLesPages"
import { useEffect, useMemo, useState } from "react"
import { CalendarPlus, X } from "lucide-react"
import { toast } from "react-toastify"
import { useAuth } from "@/app/context/AuthContext"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { depuisSaisieBenin, versSaisieBenin } from "@/lib/utils/dateHeureBenin"
import { statutSelonDates, LIBELLE_STATUT_CAMPAGNE } from "@/lib/business/statutCampagne"
import { finSelonDuree, libelleDuree, LIEU_A_DEFINIR_ID, type UniteDuree } from "@/lib/business/campagnesProformaRegles"
import JoursSuperviseur from "./JoursSuperviseur"

/** Campagne venue de Proforma, en attente de planification (GET /api/campagnes/a-planifier). */
export interface CampagneAPlanifier {
  id_a_planifier: string
  id_proforma: string
  numero_proforma: string | null
  nom_campagne: string
  quantite_service: number | null
  nbr_prestataire: number | null
  type_campagne: "MASSE" | "PROXIMITE" | null
  duree_prevue: number | null
  unite_duree: UniteDuree | null
  date_creation: string
  client: { id_client: string; entreprise: string; nom: string | null; prenom: string | null }
  service: { id_service: string; nom: string }
}

interface Lieu { id_lieu: string; nom: string; ville?: string }
interface Gestionnaire { id_user: string; nom: string; prenom: string }

const inputCls = "w-full px-3 h-9 text-sm border border-gray-200 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-700 text-gray-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#d61353]/30 focus:border-[#d61353] transition"
const labelCls = "block text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wider mb-1"
const AUCUN = "__aucun__"

/**
 * « Planifier » une campagne venue de Proforma : date de début (la fin se déduit d'une durée en
 * semaines ou en mois, elle se saisit pour une durée en jours), lieu et gestionnaire. Crée la vraie
 * campagne (POST /api/campagnes/a-planifier/[id]/planifier).
 */
export default function PlanifierCampagneModal({
  campagne,
  onClose,
  onPlanifiee,
}: {
  campagne: CampagneAPlanifier | null
  onClose: () => void
  onPlanifiee: () => void
}) {
  const { apiClient } = useAuth()
  const [lieux, setLieux] = useState<Lieu[]>([])
  const [gestionnaires, setGestionnaires] = useState<Gestionnaire[]>([])
  const [debut, setDebut] = useState("")
  const [fin, setFin] = useState("")
  const [finModifiee, setFinModifiee] = useState(false)
  const [idLieu, setIdLieu] = useState(LIEU_A_DEFINIR_ID)
  const [idGestionnaire, setIdGestionnaire] = useState<string>(AUCUN)
  const [envoi, setEnvoi] = useState(false)

  useEffect(() => {
    if (!campagne) return
    setDebut("")
    setFin("")
    setFinModifiee(false)
    setIdLieu(LIEU_A_DEFINIR_ID)
    setIdGestionnaire(AUCUN)
    ;(async () => {
      try {
        const [lR, gR] = await Promise.all([chargerToutesLesPages<any>(apiClient, "/api/lieux", "lieux"), apiClient("/api/campagnes/gestionnaires")])
        if (lR) setLieux(lR)
        if (gR.ok) setGestionnaires((await gR.json()).gestionnaires || [])
      } catch {
        toast.error("Erreur lors du chargement des lieux et gestionnaires.")
      }
    })()
  }, [campagne, apiClient])

  // Fin déduite de la durée (semaines, mois) tant que l'utilisateur ne l'a pas changée lui-même.
  const finCalculee = useMemo(() => {
    const d = depuisSaisieBenin(debut)
    if (!d || !campagne) return null
    const f = finSelonDuree(new Date(d), campagne.duree_prevue, campagne.unite_duree)
    return f ? versSaisieBenin(f) : null
  }, [debut, campagne])
  useEffect(() => {
    if (!finModifiee && finCalculee) setFin(finCalculee)
  }, [finCalculee, finModifiee])

  if (!campagne) return null

  const enJours = !campagne.unite_duree || campagne.unite_duree === "JOUR"
  const debutIso = depuisSaisieBenin(debut)
  const finIso = depuisSaisieBenin(fin)
  const apercu = debutIso && finIso && new Date(finIso) > new Date(debutIso) ? statutSelonDates(debutIso, finIso, { creation: true }) : null
  const lieuxProposes = lieux.some((l) => l.id_lieu === LIEU_A_DEFINIR_ID) ? lieux : [{ id_lieu: LIEU_A_DEFINIR_ID, nom: "À définir" }, ...lieux]

  const planifier = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!debutIso) return toast.error("Indiquez la date et l'heure de début.")
    if (!finIso) return toast.error(enJours ? "Indiquez la date de fin : la durée est un nombre de jours de déploiement." : "Indiquez la date de fin.")
    if (new Date(finIso) <= new Date(debutIso)) return toast.error("La fin doit être après le début.")
    setEnvoi(true)
    try {
      const res = await apiClient(`/api/campagnes/a-planifier/${campagne.id_a_planifier}/planifier`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          date_debut: debutIso,
          date_fin: finIso,
          id_lieu: idLieu,
          id_gestionnaire: idGestionnaire === AUCUN ? null : idGestionnaire,
        }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(data.error || "La campagne n'a pas pu être planifiée.")
      toast.success(`Campagne ${data.campagne?.numero ?? ""} planifiée.`)
      onPlanifiee()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "La campagne n'a pas pu être planifiée.")
    } finally {
      setEnvoi(false)
    }
  }

  const duree = libelleDuree(campagne.duree_prevue, campagne.unite_duree)

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 max-sm:items-end max-sm:p-0">
      <div className="fixed inset-0 bg-black/50 backdrop-blur-sm" onClick={() => !envoi && onClose()} />
      <div className="relative z-10 w-full max-w-lg bg-white dark:bg-gray-800 rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[90vh] max-sm:rounded-b-none max-sm:max-h-[92dvh]">
        <div className="flex items-center justify-between px-5 py-4 border-b border-gray-100 dark:border-gray-700 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-8 h-8 rounded-xl bg-[#d61353]/10 flex items-center justify-center shrink-0">
              <CalendarPlus className="w-4 h-4 text-[#d61353]" />
            </div>
            <div className="min-w-0">
              <h2 className="text-base font-bold text-gray-900 dark:text-white">Planifier la campagne</h2>
              <p className="text-xs text-gray-500 dark:text-gray-400 truncate" title={campagne.nom_campagne}>{campagne.nom_campagne}</p>
            </div>
          </div>
          <button onClick={onClose} disabled={envoi} className="w-8 h-8 flex items-center justify-center rounded-lg text-gray-400 hover:text-gray-600 hover:bg-gray-100 dark:hover:bg-gray-700 transition max-sm:min-w-11 max-sm:min-h-11">
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={planifier} className="flex flex-col flex-1 overflow-hidden">
          <div className="flex-1 overflow-y-auto px-5 py-5 space-y-4">
            <div className="rounded-lg bg-gray-50 dark:bg-gray-700/40 px-3 py-2 text-xs text-gray-600 dark:text-gray-300 space-y-0.5">
              <p><span className="text-gray-400">Client :</span> {campagne.client.entreprise}</p>
              <p><span className="text-gray-400">Service :</span> {campagne.service.nom}{campagne.type_campagne ? ` · ${campagne.type_campagne === "MASSE" ? "Masse" : "Proximité"}` : ""}</p>
              <p>
                <span className="text-gray-400">Quantité :</span> {campagne.quantite_service ?? "—"} ·{" "}
                <span className="text-gray-400">Prestataires :</span> {campagne.nbr_prestataire ?? "à définir"}
                {duree && <> · <span className="text-gray-400">Durée :</span> {duree}</>}
              </p>
              {campagne.numero_proforma && <p><span className="text-gray-400">Proforma :</span> {campagne.numero_proforma}</p>}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className={labelCls}>Début (date et heure) *</label>
                <input type="datetime-local" value={debut} onChange={(e) => setDebut(e.target.value)} className={inputCls} required />
              </div>
              <div>
                <label className={labelCls}>Fin (date et heure) *</label>
                <input
                  type="datetime-local"
                  value={fin}
                  onChange={(e) => { setFin(e.target.value); setFinModifiee(true) }}
                  className={inputCls}
                  required
                />
              </div>
              <p className="sm:col-span-2 text-xs text-gray-500 dark:text-gray-400 -mt-1">
                {enJours
                  ? `${duree ? `${duree} de déploiement, pas forcément à la suite : ` : ""}indiquez la période (début et fin).`
                  : `Fin calculée avec la durée (${duree}), modifiable.`}
              </p>
              <JoursSuperviseur debut={debut} fin={fin} />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className={labelCls}>Lieu</label>
                <Select value={idLieu} onValueChange={setIdLieu}>
                  <SelectTrigger className="h-9 text-sm"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {lieuxProposes.map((l) => (
                      <SelectItem key={l.id_lieu} value={l.id_lieu}>{l.nom}{l.ville && l.id_lieu !== LIEU_A_DEFINIR_ID ? ` (${l.ville})` : ""}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div>
                <label className={labelCls}>Gestionnaire</label>
                <Select value={idGestionnaire} onValueChange={setIdGestionnaire}>
                  <SelectTrigger className="h-9 text-sm"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value={AUCUN}>À définir</SelectItem>
                    {gestionnaires.map((g) => (
                      <SelectItem key={g.id_user} value={g.id_user}>{g.prenom} {g.nom}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            {apercu && (
              <p className="text-xs text-gray-500 dark:text-gray-400">
                Statut à la création : <span className="font-semibold text-gray-700 dark:text-gray-200">{LIBELLE_STATUT_CAMPAGNE[apercu]}</span>
              </p>
            )}
          </div>

          <div className="flex items-center justify-end gap-3 px-5 py-4 border-t border-gray-100 dark:border-gray-700 bg-gray-50/50 dark:bg-gray-800/50 shrink-0">
            <button type="button" onClick={onClose} disabled={envoi} className="px-4 h-9 rounded-lg text-sm font-medium text-gray-600 dark:text-gray-300 bg-white dark:bg-gray-700 border border-gray-200 dark:border-gray-600 hover:bg-gray-50 dark:hover:bg-gray-600 transition max-sm:h-11 max-sm:flex-1">
              Annuler
            </button>
            <button type="submit" disabled={envoi} className="px-5 h-9 bg-[#d61353] hover:bg-[#b01044] disabled:opacity-50 text-white text-sm font-semibold rounded-lg shadow-sm transition flex items-center gap-2 max-sm:h-11 max-sm:flex-1">
              {envoi && <span className="w-4 h-4 border-2 border-white/40 border-t-white rounded-full animate-spin" />}
              {envoi ? "Planification..." : "Créer la campagne"}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}
