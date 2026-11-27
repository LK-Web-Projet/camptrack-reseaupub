"use client"

import { useState, useEffect, useCallback } from "react"
import Link from "next/link"
import { Copy, Phone, Eye, RefreshCw, EyeOff, GitMerge, User, Trash2 } from "lucide-react"
import { toast } from "react-toastify"
import { useAuth } from "@/app/context/AuthContext"
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import PrestatairesBreadcrumb from "@/components/prestataires/PrestatairesBreadcrumb"

interface Fiche {
  id_prestataire: string
  nom: string
  prenom: string
  contact: string
  id_verification: string | null
  disponible: boolean
  created_at: string
  service: { id_service: string; code: string; nom: string; famille: string }
  services_secondaires: { service: { id_service: string; code: string; nom: string } }[]
  _count: { affectations: number; appels: number; incidents: number; dommages: number }
}
interface Groupe { cle: string; critere: "telephone" | "nom"; valeur: string; telephone: string; famille: string; fiches: Fiche[] }
interface Plan {
  garde: { id: string; nom: string; service: string; id_verification: string | null }
  supprime: { id: string; nom: string; service: string; id_verification: string | null; contact: string }
  services_ajoutes: string[]
  champs_completes: string[]
  donnees_ajoutees: string[]
  disponible_apres: boolean
  deplacements: Record<string, number>
}

const LIBELLES_DEPLACEMENTS: Record<string, string> = {
  affectations: "affectation(s) aux campagnes (avec leurs paiements et équipements)",
  appels: "appel(s)",
  incidents: "incident(s)",
  dommages: "dommage(s) matériel",
  photos: "photo(s)",
  fichiers: "fichier(s)",
}

export default function DoublonsPrestataires() {
  const { apiClient, hasPermission } = useAuth()
  const peutFusionner = hasPermission("prestataires.fusion")
  const peutSupprimer = hasPermission("prestataires.suppression")
  // Fiche sans historique à supprimer directement (rien à reprendre, pas besoin de fusion).
  const [aSupprimer, setASupprimer] = useState<Fiche | null>(null)
  const [groupes, setGroupes] = useState<Groupe[]>([])
  const [loading, setLoading] = useState(true)
  // Fiche gardée choisie par groupe (par défaut : la plus ancienne, qui porte l'historique le plus long).
  const [gardes, setGardes] = useState<Record<string, string>>({})
  // Groupes écartés à la main (« pas la même personne ») — pour cette session seulement.
  const [ecartes, setEcartes] = useState<Set<string>>(new Set())
  const [simulation, setSimulation] = useState<{ plan: Plan; idGarde: string; idDoublon: string } | null>(null)
  const [enCours, setEnCours] = useState(false)

  const lireDoublons = useCallback(async (): Promise<Groupe[]> => {
    const res = await apiClient("/api/prestataires/doublons")
    const data = await res.json().catch(() => ({}))
    if (!res.ok) throw new Error(data.error || "Impossible de charger les doublons")
    return data.groupes ?? []
  }, [apiClient])

  // Rechargement (bouton « Actualiser », après une fusion).
  const charger = useCallback(async () => {
    setLoading(true)
    try {
      setGroupes(await lireDoublons())
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Erreur de chargement")
    } finally {
      setLoading(false)
    }
  }, [lireDoublons])

  // Premier chargement (`loading` vaut déjà true). Sans la permission, l'écran affiche un message
  // avant même de regarder `loading`.
  useEffect(() => {
    if (!peutFusionner) return
    let annule = false
    lireDoublons()
      .then((g) => { if (!annule) setGroupes(g) })
      .catch((err) => { if (!annule) toast.error(err instanceof Error ? err.message : "Erreur de chargement") })
      .finally(() => { if (!annule) setLoading(false) })
    return () => { annule = true }
  }, [lireDoublons, peutFusionner])

  const idGardeDe = (g: Groupe) => gardes[g.cle] ?? g.fiches[0]?.id_prestataire

  async function appelerFusion(idGarde: string, idDoublon: string, simulationSeule: boolean) {
    const res = await apiClient("/api/prestataires/doublons/fusion", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id_garde: idGarde, id_doublon: idDoublon, simulation: simulationSeule }),
    })
    const data = await res.json().catch(() => ({}))
    if (!res.ok) throw new Error(data.error || "Erreur lors de la fusion")
    return data
  }

  async function simuler(idGarde: string, idDoublon: string) {
    setEnCours(true)
    try {
      const data = await appelerFusion(idGarde, idDoublon, true)
      setSimulation({ plan: data.plan, idGarde, idDoublon })
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Simulation impossible")
    } finally {
      setEnCours(false)
    }
  }

  async function confirmer() {
    if (!simulation) return
    setEnCours(true)
    try {
      const data = await appelerFusion(simulation.idGarde, simulation.idDoublon, false)
      toast.success(data.message || "Fiches fusionnées")
      setSimulation(null)
      await charger()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Fusion impossible")
    } finally {
      setEnCours(false)
    }
  }

  async function supprimer() {
    if (!aSupprimer) return
    setEnCours(true)
    try {
      const res = await apiClient(`/api/prestataires/${aSupprimer.id_prestataire}`, { method: "DELETE" })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(data.error || "Suppression impossible")
      toast.success(`Fiche ${aSupprimer.nom} ${aSupprimer.prenom} supprimée`)
      setASupprimer(null)
      await charger()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Suppression impossible")
    } finally {
      setEnCours(false)
    }
  }

  const sansHistorique = (f: Fiche) =>
    f._count.affectations + f._count.appels + f._count.incidents + f._count.dommages === 0

  const visibles = groupes.filter((g) => !ecartes.has(g.cle))

  return (
    <div className="min-h-screen bg-gray-50 dark:bg-gray-900 p-4 sm:p-6">
      <PrestatairesBreadcrumb items={[{ label: "Prestataires", href: "/prestataires" }, { label: "Doublons" }]} />

      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 mb-6">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-[#d61353]/10 flex items-center justify-center shrink-0">
            <Copy className="w-5 h-5 text-[#d61353]" />
          </div>
          <div>
            <h1 className="text-lg font-bold text-gray-900 dark:text-white">Doublons de prestataires</h1>
            <p className="text-xs text-gray-400 dark:text-gray-500">
              Fiches avec le même téléphone ou le même nom dans la même famille de services. Vérifiez qu&apos;il s&apos;agit bien de la même personne, puis fusionnez (les informations des deux fiches sont réunies) ou supprimez la fiche en trop.
            </p>
          </div>
        </div>
        {peutFusionner && (
          <button onClick={charger} disabled={loading} className="flex items-center gap-1.5 px-3 h-9 rounded-lg text-sm font-medium border bg-white dark:bg-gray-800 text-gray-600 dark:text-gray-300 border-gray-200 dark:border-gray-700 hover:bg-gray-50 dark:hover:bg-gray-700 disabled:opacity-50">
            <RefreshCw className={`w-4 h-4 ${loading ? "animate-spin" : ""}`} /> Actualiser
          </button>
        )}
      </div>

      {!peutFusionner ? (
        <p className="text-sm text-gray-500">Vous n&apos;avez pas la permission de fusionner des fiches prestataires.</p>
      ) : loading ? (
        <div className="flex justify-center py-16">
          <div className="w-8 h-8 border-4 border-[#d61353]/20 border-t-[#d61353] rounded-full animate-spin" />
        </div>
      ) : visibles.length === 0 ? (
        <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-100 dark:border-gray-700 p-10 text-center text-sm text-gray-500">
          Aucun doublon détecté.
        </div>
      ) : (
        <div className="space-y-4">
          <p className="text-xs text-gray-500">{visibles.length} groupe(s) à examiner</p>
          {visibles.map((g) => {
            const idGarde = idGardeDe(g)
            return (
              <div key={g.cle} className="bg-white dark:bg-gray-800 rounded-xl border border-gray-100 dark:border-gray-700 shadow-sm p-4">
                <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                  <div className="flex items-center gap-2 text-sm font-semibold text-gray-800 dark:text-white">
                    {g.critere === "nom" ? (
                      <><User className="w-4 h-4 text-gray-400" /> <span className="capitalize">{g.valeur}</span>
                        <span className="text-xs font-normal text-gray-400">(même nom)</span></>
                    ) : (
                      <><Phone className="w-4 h-4 text-gray-400" /> {g.valeur ?? g.telephone}
                        <span className="text-xs font-normal text-gray-400">(même téléphone)</span></>
                    )}
                    <span className="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium bg-violet-50 text-violet-700 dark:bg-violet-900/20 dark:text-violet-400">
                      {g.famille}
                    </span>
                  </div>
                  <button
                    onClick={() => setEcartes((prev) => new Set(prev).add(g.cle))}
                    className="flex items-center gap-1 text-xs text-gray-400 hover:text-gray-600"
                    title="Masquer ce groupe pour cette session"
                  >
                    <EyeOff className="w-3.5 h-3.5" /> Pas la même personne
                  </button>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {g.fiches.map((f) => {
                    const estGardee = f.id_prestataire === idGarde
                    return (
                      <div key={f.id_prestataire} className={`rounded-lg border p-3 ${estGardee ? "border-emerald-300 bg-emerald-50/50 dark:bg-emerald-900/10 dark:border-emerald-800" : "border-gray-100 dark:border-gray-700"}`}>
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <p className="text-sm font-semibold text-gray-900 dark:text-white truncate">{f.nom} {f.prenom}</p>
                            <p className="text-xs text-gray-500">
                              {f.service.nom} <span className="font-mono text-gray-400">{f.service.code}</span>
                              {f.id_verification && <> · #{f.id_verification}</>}
                            </p>
                            {f.services_secondaires.length > 0 && (
                              <p className="text-xs text-gray-400">+ {f.services_secondaires.map((s) => s.service.nom).join(", ")}</p>
                            )}
                            <p className="text-xs text-gray-400 mt-1">
                              {f.contact} · créé le {new Date(f.created_at).toLocaleDateString("fr-FR")}
                            </p>
                            <p className="text-xs text-gray-500 mt-1">
                              {f._count.affectations} campagne(s) · {f._count.appels} appel(s) · {f._count.incidents} incident(s)
                            </p>
                          </div>
                          <Link href={`/prestataires/${f.id_prestataire}`} target="_blank" className="p-1.5 rounded-lg text-gray-400 hover:bg-gray-100 dark:hover:bg-gray-700" title="Voir la fiche">
                            <Eye className="w-4 h-4" />
                          </Link>
                        </div>
                        <div className="flex items-center justify-between gap-2 mt-3">
                          <label className="flex items-center gap-2 text-xs cursor-pointer">
                            <input
                              type="radio"
                              name={`garde-${g.cle}`}
                              className="accent-emerald-600"
                              checked={estGardee}
                              onChange={() => setGardes((prev) => ({ ...prev, [g.cle]: f.id_prestataire }))}
                            />
                            Fiche à garder
                          </label>
                          {!estGardee && (
                            <div className="flex items-center gap-1.5">
                              {peutSupprimer && sansHistorique(f) && (
                                <button
                                  onClick={() => setASupprimer(f)}
                                  disabled={enCours}
                                  title="Fiche sans campagne, appel, incident ni dommage : elle peut être supprimée sans fusion"
                                  className="flex items-center gap-1.5 px-3 h-8 rounded-lg text-xs font-semibold border border-red-200 text-red-600 hover:bg-red-50 dark:border-red-900/50 dark:hover:bg-red-900/20 disabled:opacity-50"
                                >
                                  <Trash2 className="w-3.5 h-3.5" /> Supprimer
                                </button>
                              )}
                              <button
                                onClick={() => simuler(idGarde, f.id_prestataire)}
                                disabled={enCours}
                                className="flex items-center gap-1.5 px-3 h-8 rounded-lg text-xs font-semibold bg-[#d61353] hover:bg-[#b01044] text-white disabled:opacity-50"
                              >
                                <GitMerge className="w-3.5 h-3.5" /> Fusionner dans la fiche gardée…
                              </button>
                            </div>
                          )}
                        </div>
                      </div>
                    )
                  })}
                </div>
              </div>
            )
          })}
        </div>
      )}

      <Dialog open={!!aSupprimer} onOpenChange={(o) => { if (!o && !enCours) setASupprimer(null) }}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Supprimer la fiche en double</DialogTitle>
          </DialogHeader>
          {aSupprimer && (
            <div className="space-y-3 text-sm">
              <p>
                La fiche <strong>{aSupprimer.nom} {aSupprimer.prenom}</strong> ({aSupprimer.service.nom}
                {aSupprimer.id_verification && <> · #{aSupprimer.id_verification}</>}) sera
                <strong className="text-red-600"> définitivement supprimée</strong>, avec ses photos et documents.
              </p>
              <p className="text-xs text-gray-500">
                Elle n&apos;a aucune campagne, appel, incident ni dommage. Si elle contient des informations absentes de
                l&apos;autre fiche (MoMo, véhicule, documents…), préférez « Fusionner » : rien ne sera perdu.
              </p>
              <div className="flex justify-end gap-2 pt-2">
                <button onClick={() => setASupprimer(null)} disabled={enCours} className="px-4 h-9 rounded-lg text-sm font-medium border border-gray-200 dark:border-gray-600 hover:bg-gray-50 dark:hover:bg-gray-700">
                  Annuler
                </button>
                <button onClick={supprimer} disabled={enCours} className="px-4 h-9 rounded-lg text-sm font-semibold text-white bg-red-600 hover:bg-red-700 disabled:opacity-50 flex items-center gap-2">
                  {enCours && <span className="w-4 h-4 border-2 border-white/40 border-t-white rounded-full animate-spin" />}
                  Supprimer
                </button>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>

      <Dialog open={!!simulation} onOpenChange={(o) => { if (!o && !enCours) setSimulation(null) }}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>Confirmer la fusion</DialogTitle>
          </DialogHeader>
          {simulation && (
            <div className="space-y-3 text-sm">
              <p>
                La fiche <strong>{simulation.plan.supprime.nom}</strong> ({simulation.plan.supprime.service}
                {simulation.plan.supprime.id_verification && <> · #{simulation.plan.supprime.id_verification}</>}) sera
                <strong className="text-red-600"> supprimée</strong>. Tout son historique passe sur
                <strong> {simulation.plan.garde.nom}</strong> ({simulation.plan.garde.service}).
              </p>
              <ul className="list-disc pl-5 space-y-1 text-gray-600 dark:text-gray-300">
                {Object.entries(simulation.plan.deplacements).filter(([, n]) => n > 0).map(([k, n]) => (
                  <li key={k}>{n} {LIBELLES_DEPLACEMENTS[k] ?? k} déplacé(s)</li>
                ))}
                {Object.values(simulation.plan.deplacements).every((n) => n === 0) && <li>Aucun historique à déplacer</li>}
                {simulation.plan.services_ajoutes.length > 0 && (
                  <li>Service(s) secondaire(s) ajouté(s) : {simulation.plan.services_ajoutes.join(", ")}</li>
                )}
                {simulation.plan.champs_completes.length > 0 && (
                  <li>Champs vides complétés depuis la fiche supprimée : {simulation.plan.champs_completes.join(", ")}</li>
                )}
                {simulation.plan.donnees_ajoutees.length > 0 && (
                  <li>Champs personnalisés repris : {simulation.plan.donnees_ajoutees.join(", ")}</li>
                )}
                {!simulation.plan.disponible_apres && <li>La fiche gardée sera marquée indisponible (l&apos;une des deux l&apos;était)</li>}
              </ul>
              <p className="text-xs text-gray-400">
                Les valeurs déjà remplies sur la fiche gardée ne sont jamais écrasées. Une copie complète de la fiche
                supprimée est conservée dans le journal d&apos;audit.
              </p>
              <div className="flex justify-end gap-2 pt-2">
                <button onClick={() => setSimulation(null)} disabled={enCours} className="px-4 h-9 rounded-lg text-sm font-medium border border-gray-200 dark:border-gray-600 hover:bg-gray-50 dark:hover:bg-gray-700">
                  Annuler
                </button>
                <button onClick={confirmer} disabled={enCours} className="px-4 h-9 rounded-lg text-sm font-semibold text-white bg-red-600 hover:bg-red-700 disabled:opacity-50 flex items-center gap-2">
                  {enCours && <span className="w-4 h-4 border-2 border-white/40 border-t-white rounded-full animate-spin" />}
                  Fusionner définitivement
                </button>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  )
}
