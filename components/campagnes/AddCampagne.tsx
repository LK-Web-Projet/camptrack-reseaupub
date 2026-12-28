"use client"

import { chargerToutesLesPages } from "@/lib/utils/toutesLesPages"
import { useCallback, useEffect, useRef, useState } from "react"
import { useFormik } from "formik"
import * as Yup from "yup"
import JoursSuperviseur from "./JoursSuperviseur"
import { depuisSaisieBenin, versSaisieBenin } from "@/lib/utils/dateHeureBenin"
import { finSelonDuree, libelleDuree, UNITES_DUREE, type UniteDuree } from "@/lib/business/campagnesProformaRegles"
import { statutSelonDates, LIBELLE_STATUT_CAMPAGNE } from "@/lib/business/statutCampagne"
import type { PropositionProforma } from "@/lib/business/propositionsProforma"
import { PlusCircle, X, Megaphone, UserCheck, Loader2 } from "lucide-react"
import { useAuth } from "@/app/context/AuthContext"
import { toast } from "react-toastify"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import AddClientModal, { Client } from "../clients/AddClient"

interface Lieu { id_lieu: string; nom: string; ville?: string }
interface Service { id_service: string; nom: string; description?: string }
interface User { id_user: string; nom: string; prenom: string }
// nomCampagne / campagne : nom de campagne donné sur Proforma à la validation (campagne = « Nom (Services) »).
// servicesCampagne : services choisis sur Proforma (id = id_service de CampTrack, Proforma reprend notre liste).
interface ClientDeProforma { id?: string; nom?: string; email?: string | null; telephone?: string | null; adresse?: string | null }
interface Proforma { id: string; numero?: string; totalTTC?: number; devise?: string; client?: ClientDeProforma; nomCampagne?: string | null; campagne?: string | null; servicesCampagne?: { id: string; nom: string }[]; campagnesProposees?: PropositionProforma[] }
// Fiche CampTrack renvoyée par /api/clients/depuis-proforma.
interface FicheClient { id_client: string; nom: string | null; prenom: string | null; entreprise: string; mail: string | null; contact: string | null; type_client: string; id_client_proforma: string | null }
// Client repris de la proforma choisie : recherche, confirmation d'une fiche qui ressemble, ou fiche reliée / créée.
type RepriseClient =
  | { etat: "RECHERCHE"; nomProforma: string }
  | { etat: "CONFIRMER"; nomProforma: string; client: Required<Pick<ClientDeProforma, "id" | "nom">> & ClientDeProforma; candidats: (FicheClient & { raison: "EMAIL" | "NOM" })[]; envoi?: boolean }
  | { etat: "FAIT"; nomProforma: string; message: string }
  | { etat: "ERREUR"; nomProforma: string; message: string }

const libelleClient = (c: { nom?: string | null; prenom?: string | null; entreprise?: string | null }) => {
  const personne = [c.nom, c.prenom].filter(Boolean).join(" ")
  return personne ? `${personne}${c.entreprise ? ` (${c.entreprise})` : ""}` : c.entreprise || "—"
}

const VALEURS_INITIALES = {
  nom_campagne: "", type_campagne: "", description: "", objectif: "",
  date_debut: "", date_fin: "", id_client: "", id_lieu: "", id_service: "", id_superviseur: "",
  id_proforma: "", quantite_service: "", nbr_prestataire: "", duree_prevue: "", unite_duree: "",
}
type Champ = keyof typeof VALEURS_INITIALES

// « Tricycle — 1 mois · 10 unités · 10 prestataires · Masse »
const resumeProposition = (c: PropositionProforma) => [
  c.service.nom + (c.duree ? ` — ${libelleDuree(c.duree.valeur, c.duree.unite)}` : ""),
  c.quantite ? `${c.quantite} unité${c.quantite > 1 ? "s" : ""}` : null,
  c.nbPrestataires ? `${c.nbPrestataires} prestataire${c.nbPrestataires > 1 ? "s" : ""}` : null,
  c.typeCampagne === "MASSE" ? "Masse" : c.typeCampagne === "PROXIMITE" ? "Proximité" : null,
].filter(Boolean).join(" · ")

interface AddCampagneModalProps {
  isOpen: boolean; onClose: () => void; onAddCampagne: () => void
}

const inputCls = "w-full px-3 h-9 text-sm border border-gray-200 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-700 text-gray-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#d61353]/30 focus:border-[#d61353] transition"
const labelCls = "block text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wider mb-1"
const errCls = "text-red-500 text-xs mt-1"

export default function AddCampagneModal({ isOpen, onClose, onAddCampagne }: AddCampagneModalProps) {
  const { apiClient } = useAuth()
  const [clients, setClients] = useState<Client[]>([])
  const [lieux, setLieux] = useState<Lieu[]>([])
  const [services, setServices] = useState<Service[]>([])
  const [superviseurs, setSuperviseurs] = useState<User[]>([])
  const [proformas, setProformas] = useState<Proforma[]>([])
  const [proformasError, setProformasError] = useState(false)
  const [proformaSearch, setProformaSearch] = useState("")
  const [loading, setLoading] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [isAddClientOpen, setIsAddClientOpen] = useState(false)
  const [repriseClient, setRepriseClient] = useState<RepriseClient | null>(null)
  // Proforma pour laquelle la reprise du client est en cours (une réponse arrivée trop tard est ignorée).
  const repriseCourante = useRef("")
  // Campagne proposée par la proforma choisie (sa clé évite que Proforma la recrée ensuite).
  const [propositionChoisie, setPropositionChoisie] = useState<PropositionProforma | null>(null)
  // Valeurs reprises de la proforma, par champ (voir reprendre).
  const [repris, setRepris] = useState<Partial<Record<Champ, string>>>({})

  const fetchOptions = useCallback(async () => {
    setLoading(true)
    try {
      const [cR, lR, sR, suR, pR] = await Promise.all([
        chargerToutesLesPages<any>(apiClient, "/api/clients", "clients"),
        chargerToutesLesPages<any>(apiClient, "/api/lieux", "lieux"),
        chargerToutesLesPages<any>(apiClient, "/api/services", "services"),
        apiClient("/api/campagnes/superviseurs"),
        apiClient("/api/proformas"),
      ])
      if (cR) setClients(cR)
      if (lR) setLieux(lR)
      if (sR) setServices(sR)
      if (suR.ok) setSuperviseurs((await suR.json()).superviseurs || [])
      if (pR.ok) {
        const pData = await pR.json()
        const list = Array.isArray(pData) ? pData : (pData.proformas || pData.data || [])
        setProformas(list)
        setProformasError(false)
      } else setProformasError(true)
    } catch { toast.error("Erreur lors du chargement des options.") }
    finally { setLoading(false) }
  }, [apiClient])

  useEffect(() => { if (isOpen) { fetchOptions(); setProformaSearch(""); setRepriseClient(null); repriseCourante.current = ""; setPropositionChoisie(null); setRepris({}) } }, [isOpen, fetchOptions])

  const filteredProformas = proformas.filter(p => {
    const q = proformaSearch.trim().toLowerCase()
    if (!q) return true
    return (p.numero ?? "").toLowerCase().includes(q) || (p.client?.nom ?? "").toLowerCase().includes(q) || (p.campagne ?? "").toLowerCase().includes(q)
  })

  // Valeurs reprises de la proforma, par champ : un champ vide ou encore à la valeur reprise est rempli ;
  // un champ changé à la main est gardé.
  const reprendre = (champ: Champ, valeur: string | number | null | undefined) => {
    if (valeur === null || valeur === undefined || valeur === "") return
    const v = String(valeur)
    const actuel = String(formik.values[champ] ?? "").trim()
    if (actuel && actuel !== repris[champ]) return
    formik.setFieldValue(champ, v)
    setRepris(r => ({ ...r, [champ]: v }))
  }
  const servicesDeLaProforma = (idProforma: string) => proformas.find(p => p.id === idProforma)?.servicesCampagne ?? []
  const propositionsDe = (idProforma: string) => proformas.find(p => p.id === idProforma)?.campagnesProposees ?? []

  // Campagne proposée choisie : service, nom, type, quantité, prestataires, durée et dates repris.
  const appliquerProposition = (c: PropositionProforma) => {
    setPropositionChoisie(c)
    if (services.some(s => s.id_service === c.service.id)) reprendre("id_service", c.service.id)
    reprendre("nom_campagne", c.nomCampagne)
    reprendre("type_campagne", c.typeCampagne)
    reprendre("quantite_service", c.quantite)
    reprendre("nbr_prestataire", c.nbPrestataires)
    reprendre("duree_prevue", c.duree?.valeur)
    reprendre("unite_duree", c.duree?.unite)
    const debut = c.dateDebut ? `${c.dateDebut}T08:00` : null
    reprendre("date_debut", debut)
    if (c.dateFin) reprendre("date_fin", `${c.dateFin}T18:00`)
    else if (c.duree) majFinAuto(debut ?? formik.values.date_debut, String(c.duree.valeur), c.duree.unite)
  }

  // Proforma choisie : client, puis campagne proposée (une seule : reprise ; plusieurs : on choisit).
  const choisirProforma = (v: string) => {
    formik.setFieldValue("id_proforma", v)
    setPropositionChoisie(null)
    const p = proformas.find(x => x.id === v)
    const libres = (p?.campagnesProposees ?? []).filter(c => !c.existante)
    if (libres.length === 1) appliquerProposition(libres[0])
    else if (!p?.campagnesProposees?.length) {
      // Proforma sans campagnes proposées (ancienne version de Proforma) : nom et service seul repris.
      reprendre("nom_campagne", p?.nomCampagne?.trim())
      const duProforma = servicesDeLaProforma(v)
      if (duProforma.length === 1 && services.some(s => s.id_service === duProforma[0].id)) reprendre("id_service", duProforma[0].id)
    }
    // Client repris de la proforma (cherché, confirmé ou créé, puis associé).
    void reprendreClient(p)
  }

  // Fiche choisie ou créée : ajoutée à la liste si elle n'y est pas, puis sélectionnée.
  const choisirFiche = (fiche: FicheClient) => {
    setClients(prev => prev.some(c => c.id_client === fiche.id_client)
      ? prev
      : [...prev, { ...fiche, nom: fiche.nom ?? "", prenom: fiche.prenom ?? "", created_at: "" }])
    formik.setFieldValue("id_client", fiche.id_client)
  }

  const appelReprise = async (corps: Record<string, unknown>) => {
    const res = await apiClient("/api/clients/depuis-proforma", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(corps) })
    const data = await res.json().catch(() => ({}))
    if (!res.ok) throw new Error(typeof data.error === "string" ? data.error : "Client de la proforma : opération impossible.")
    return data
  }

  // Client de la proforma choisie : fiche déjà reliée → prise ; fiches qui lui ressemblent → on demande ;
  // aucune → fiche créée depuis Proforma et reliée.
  const reprendreClient = async (p: Proforma | undefined) => {
    const c = p?.client
    if (!p || !c?.id || !c.nom) { setRepriseClient(null); repriseCourante.current = ""; return }
    const client = { id: c.id, nom: c.nom, email: c.email ?? null, telephone: c.telephone ?? null, adresse: c.adresse ?? null }
    repriseCourante.current = p.id
    setRepriseClient({ etat: "RECHERCHE", nomProforma: c.nom })
    try {
      const r = await appelReprise({ action: "CHERCHER", client })
      if (repriseCourante.current !== p.id) return
      if (r.relie) {
        choisirFiche(r.relie)
        setRepriseClient({ etat: "FAIT", nomProforma: c.nom, message: `Client repris de la proforma : « ${libelleClient(r.relie)} ».` })
      } else if (Array.isArray(r.candidats) && r.candidats.length > 0) {
        setRepriseClient({ etat: "CONFIRMER", nomProforma: c.nom, client, candidats: r.candidats })
      } else {
        await creerDepuisProforma(p.id, client)
      }
    } catch (e) {
      if (repriseCourante.current === p.id) setRepriseClient({ etat: "ERREUR", nomProforma: c.nom, message: e instanceof Error ? e.message : "Recherche du client impossible." })
    }
  }

  const creerDepuisProforma = async (idProforma: string, client: ClientDeProforma & { id: string; nom: string }) => {
    const r = await appelReprise({ action: "CREER", client })
    if (repriseCourante.current !== idProforma) return
    choisirFiche(r.client)
    setRepriseClient({ etat: "FAIT", nomProforma: client.nom, message: `Client « ${client.nom} » créé depuis la proforma et associé.` })
    toast.success(`Client « ${client.nom} » créé depuis Proforma.`)
  }

  // Réponse à « Est-ce bien ce client ? » : une fiche (reliée) ou aucune (fiche créée).
  const confirmerClient = async (idClient: string | null) => {
    if (repriseClient?.etat !== "CONFIRMER") return
    const { client, nomProforma } = repriseClient
    const idProforma = repriseCourante.current
    setRepriseClient({ ...repriseClient, envoi: true })
    try {
      if (idClient) {
        const r = await appelReprise({ action: "RELIER", client, id_client: idClient })
        if (repriseCourante.current !== idProforma) return
        choisirFiche(r.client)
        setRepriseClient({ etat: "FAIT", nomProforma, message: `Fiche « ${libelleClient(r.client)} » associée au client de la proforma.` })
      } else {
        await creerDepuisProforma(idProforma, client)
      }
    } catch (e) {
      setRepriseClient({ etat: "ERREUR", nomProforma, message: e instanceof Error ? e.message : "Opération impossible." })
    }
  }

  // Fin calculée depuis le début et la durée (semaines, mois), tant qu'on ne l'a pas changée à la main.
  const finAuto = useRef("")
  const majFinAuto = (debut: string, duree: string, unite: string) => {
    const iso = depuisSaisieBenin(debut)
    const fin = iso && duree ? finSelonDuree(new Date(iso), parseInt(duree), (unite || null) as UniteDuree | null) : null
    const actuelle = formik.values.date_fin
    if (fin && (!actuelle || actuelle === finAuto.current || actuelle === repris.date_fin)) {
      const saisie = versSaisieBenin(fin)
      formik.setFieldValue("date_fin", saisie)
      finAuto.current = saisie
    }
  }

  const handleClientAdded = (newClient: Client) => {
    fetchOptions()
    formik.setFieldValue("id_client", newClient.id_client)
    setIsAddClientOpen(false)
  }

  const formik = useFormik({
    initialValues: VALEURS_INITIALES,
    validationSchema: Yup.object({
      nom_campagne: Yup.string().required("Champ obligatoire"),
      type_campagne: Yup.string().required("Champ obligatoire"),
      date_debut: Yup.string().required("Champ obligatoire"),
      date_fin: Yup.string().required("Champ obligatoire")
        .test("apres-debut", "La fin doit être après le début (date et heure)", function (v) {
          const debut = this.parent.date_debut as string | undefined
          return !v || !debut || v > debut
        }),
      id_client: Yup.string().required("Client obligatoire"),
      id_lieu: Yup.string().required("Lieu obligatoire"),
      id_service: Yup.string().required("Service obligatoire"),
      id_proforma: Yup.string().required("Proforma obligatoire : impossible de créer une campagne sans proforma liée"),
      quantite_service: Yup.number().typeError("Nombre requis").positive("Doit être positif").nullable(),
      nbr_prestataire: Yup.number().typeError("Nombre requis").nullable(),
    }),
    onSubmit: async (values) => {
      setSubmitting(true)
      try {
        const res = await apiClient("/api/campagnes", {
          method: "POST", headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            ...values,
            // Saisie en heure du Bénin → instant exact
            date_debut: depuisSaisieBenin(values.date_debut),
            date_fin: depuisSaisieBenin(values.date_fin),
            quantite_service: values.quantite_service ? parseInt(values.quantite_service) : null,
            nbr_prestataire: values.nbr_prestataire ? parseInt(values.nbr_prestataire) : null,
            duree_prevue: values.duree_prevue && values.unite_duree ? parseInt(values.duree_prevue) : null,
            unite_duree: values.duree_prevue && values.unite_duree ? values.unite_duree : null,
            // Campagne proposée par la proforma, toujours pour le même service : clé gardée.
            cle_integration: propositionChoisie && propositionChoisie.service.id === values.id_service ? propositionChoisie.cle : null,
          }),
        })
        if (!res.ok) { const b = await res.json().catch(() => ({})); throw new Error(b?.error || `Erreur ${res.status}`) }
        toast.success("Campagne créée avec succès")
        formik.resetForm(); onAddCampagne(); onClose()
      } catch (err: unknown) {
        toast.error(err instanceof Error ? err.message : "Erreur lors de la création")
      } finally { setSubmitting(false) }
    },
  })

  // Aperçu du statut que le serveur appliquera (même règle, lib/business/statutCampagne.ts)
  const debutIso = depuisSaisieBenin(formik.values.date_debut)
  const finIso = depuisSaisieBenin(formik.values.date_fin)
  const apercuStatut = debutIso && finIso ? statutSelonDates(debutIso, finIso, { creation: true }) : null

  if (!isOpen) return null

  return (
    <>
      <div className="fixed inset-0 z-50 flex items-center justify-center p-4 max-sm:items-end max-sm:p-0">
        <div className="fixed inset-0 bg-black/50 backdrop-blur-sm" onClick={onClose} />
        <div className="relative z-10 w-full max-w-2xl bg-white dark:bg-gray-800 rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[90vh] max-sm:w-full max-sm:rounded-b-none max-sm:max-h-[92dvh] max-sm:border-b-[length:env(safe-area-inset-bottom)] max-sm:border-b-transparent max-sm:animate-in max-sm:slide-in-from-bottom max-sm:duration-200">

          <div className="flex items-center justify-between px-5 py-4 border-b border-gray-100 dark:border-gray-700 shrink-0">
            <div className="flex items-center gap-3">
              <div className="w-8 h-8 rounded-xl bg-[#d61353]/10 flex items-center justify-center">
                <Megaphone className="w-4 h-4 text-[#d61353]" />
              </div>
              <h2 className="text-base font-bold text-gray-900 dark:text-white">Nouvelle campagne</h2>
            </div>
            <button onClick={onClose} className="w-8 h-8 flex items-center justify-center rounded-lg text-gray-400 hover:text-gray-600 hover:bg-gray-100 dark:hover:bg-gray-700 transition max-sm:min-w-11 max-sm:min-h-11 max-sm:inline-flex max-sm:items-center max-sm:justify-center">
              <X className="w-4 h-4" />
            </button>
          </div>

          {loading ? (
            <div className="flex items-center justify-center py-12 gap-3">
              <div className="w-6 h-6 border-4 border-[#d61353]/20 border-t-[#d61353] rounded-full animate-spin" />
              <span className="text-sm text-gray-400">Chargement...</span>
            </div>
          ) : (
            <form onSubmit={formik.handleSubmit} className="flex flex-col flex-1 overflow-hidden">
              <div className="flex-1 overflow-y-auto px-5 py-5 space-y-4">

                <div>
                  <label className={labelCls}>Proforma liée *</label>
                  <p className="mb-1 text-[11px] text-gray-400">À choisir en premier : client, service, durée, quantité et prestataires sont repris de la proforma.</p>
                  <Select value={formik.values.id_proforma} onValueChange={choisirProforma}>
                    <SelectTrigger className="h-9 text-sm border-gray-200 dark:border-gray-600 dark:bg-gray-700"><SelectValue placeholder={proformasError ? "Indisponible" : "Sélectionner"} /></SelectTrigger>
                    <SelectContent>
                      <div className="sticky top-0 z-10 bg-white dark:bg-gray-800 p-1.5" onKeyDown={e => e.stopPropagation()}>
                        <input
                          type="text"
                          placeholder="Rechercher (numéro, client, campagne)..."
                          value={proformaSearch}
                          onChange={e => setProformaSearch(e.target.value)}
                          onClick={e => e.stopPropagation()}
                          className="w-full px-2 h-8 text-sm border border-gray-200 dark:border-gray-600 rounded-md bg-white dark:bg-gray-700 text-gray-900 dark:text-white focus:outline-none focus:ring-1 focus:ring-[#d61353]"
                        />
                      </div>
                      {filteredProformas.length === 0 && (
                        <div className="px-2 py-2 text-xs text-gray-400">Aucun résultat</div>
                      )}
                      {filteredProformas.map(p => (
                        <SelectItem key={p.id} value={p.id}>
                          {p.numero || p.id}{p.client?.nom ? ` — ${p.client.nom}` : ""}
                          {p.campagne ? <span className="text-fuchsia-700 dark:text-fuchsia-300"> · {p.campagne}</span> : null}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  {repriseClient?.etat === "CONFIRMER" && (
                    <div className="mt-2 rounded-lg border border-amber-200 bg-amber-50 dark:border-amber-800 dark:bg-amber-900/20 p-3 text-xs">
                      <p className="font-medium text-amber-900 dark:text-amber-200">
                        Le client de la proforma est « {repriseClient.nomProforma} ». Est-ce l&apos;une de ces fiches CampTrack ?
                      </p>
                      <div className="mt-2 flex flex-col gap-1.5">
                        {repriseClient.candidats.map(c => (
                          <button
                            key={c.id_client}
                            type="button"
                            disabled={repriseClient.envoi}
                            onClick={() => confirmerClient(c.id_client)}
                            className="text-left rounded-md border border-amber-300 bg-white dark:bg-gray-800 px-2 py-1.5 hover:bg-amber-100 dark:hover:bg-gray-700 disabled:opacity-50"
                          >
                            Oui, c&apos;est « {libelleClient(c)} »
                            <span className="text-gray-500"> · {c.raison === "EMAIL" ? `même e-mail (${c.mail})` : "nom proche"}{c.contact ? ` · ${c.contact}` : ""}</span>
                          </button>
                        ))}
                        <button
                          type="button"
                          disabled={repriseClient.envoi}
                          onClick={() => confirmerClient(null)}
                          className="text-left rounded-md border border-gray-300 bg-white dark:bg-gray-800 px-2 py-1.5 hover:bg-gray-100 dark:hover:bg-gray-700 disabled:opacity-50"
                        >
                          Non, aucune : créer « {repriseClient.nomProforma} » depuis Proforma et l&apos;associer
                        </button>
                      </div>
                    </div>
                  )}
                  {(() => {
                    const proposees = propositionsDe(formik.values.id_proforma)
                    if (proposees.length === 0) return null
                    const libres = proposees.filter(c => !c.existante)
                    if (libres.length === 0) {
                      return <p className="mt-1 text-xs text-amber-700 dark:text-amber-400">Toutes les campagnes de cette proforma existent déjà dans CampTrack.</p>
                    }
                    if (proposees.length === 1) {
                      return propositionChoisie ? <p className="mt-1 text-xs text-emerald-700 dark:text-emerald-400">Repris de la proforma : {resumeProposition(propositionChoisie)}.</p> : null
                    }
                    return (
                      <div className="mt-2 rounded-lg border border-gray-200 dark:border-gray-600 p-3 text-xs">
                        <p className="font-medium text-gray-800 dark:text-gray-200">Cette proforma prévoit {proposees.length} campagnes : laquelle créer ?</p>
                        <div className="mt-2 flex flex-col gap-1.5">
                          {proposees.map(c => {
                            const choisie = propositionChoisie?.cle === c.cle
                            return (
                              <button
                                key={c.cle}
                                type="button"
                                disabled={!!c.existante}
                                onClick={() => appliquerProposition(c)}
                                className={`text-left rounded-md border px-2 py-1.5 disabled:opacity-50 disabled:cursor-not-allowed ${choisie ? "border-[#d61353] bg-[#d61353]/5" : "border-gray-300 dark:border-gray-600 hover:bg-gray-50 dark:hover:bg-gray-700"}`}
                              >
                                <span className="font-medium text-gray-900 dark:text-white">{resumeProposition(c)}</span>
                                {c.existante?.type === "CAMPAGNE" && <span className="text-gray-500"> · déjà créée ({c.existante.numero})</span>}
                                {c.existante?.type === "A_PLANIFIER" && <span className="text-gray-500"> · déjà dans « À planifier »</span>}
                              </button>
                            )
                          })}
                        </div>
                      </div>
                    )
                  })()}
                  {proformasError && <p className={errCls}>Impossible de charger les proformas (app proforma indisponible).</p>}
                  {formik.touched.id_proforma && formik.errors.id_proforma && <p className={errCls}>{formik.errors.id_proforma}</p>}
                </div>


                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className={labelCls}>Nom *</label>
                    <input type="text" name="nom_campagne" value={formik.values.nom_campagne} onChange={formik.handleChange} onBlur={formik.handleBlur} className={inputCls} />
                    {formik.touched.nom_campagne && formik.errors.nom_campagne && <p className={errCls}>{formik.errors.nom_campagne}</p>}
                  </div>
                  <div>
                    <label className={labelCls}>Type *</label>
                    <Select value={formik.values.type_campagne} onValueChange={v => formik.setFieldValue("type_campagne", v)}>
                      <SelectTrigger className="h-9 text-sm border-gray-200 dark:border-gray-600 dark:bg-gray-700"><SelectValue placeholder="Sélectionner" /></SelectTrigger>
                      <SelectContent><SelectItem value="MASSE">Masse</SelectItem><SelectItem value="PROXIMITE">Proximité</SelectItem></SelectContent>
                    </Select>
                    {formik.touched.type_campagne && formik.errors.type_campagne && <p className={errCls}>{formik.errors.type_campagne}</p>}
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className={labelCls}>Client *</label>
                    <div className="flex gap-2">
                      <Select value={formik.values.id_client} onValueChange={v => formik.setFieldValue("id_client", v)}>
                        <SelectTrigger className="flex-1 h-9 text-sm border-gray-200 dark:border-gray-600 dark:bg-gray-700"><SelectValue placeholder="Sélectionner" /></SelectTrigger>
                        <SelectContent>{clients.map(c => <SelectItem key={c.id_client} value={c.id_client}>{libelleClient(c)}</SelectItem>)}</SelectContent>
                      </Select>
                      <button type="button" onClick={() => setIsAddClientOpen(true)} className="w-9 h-9 flex items-center justify-center rounded-lg bg-gray-100 dark:bg-gray-700 text-gray-500 hover:bg-gray-200 dark:hover:bg-gray-600 transition shrink-0" title="Nouveau client">
                        <PlusCircle className="w-4 h-4" />
                      </button>
                    </div>
                    {formik.touched.id_client && formik.errors.id_client && <p className={errCls}>{formik.errors.id_client}</p>}
                    {repriseClient?.etat === "RECHERCHE" && (
                      <p className="mt-1 flex items-center gap-1 text-xs text-gray-500"><Loader2 className="w-3 h-3 animate-spin" /> Recherche du client « {repriseClient.nomProforma} »…</p>
                    )}
                    {repriseClient?.etat === "FAIT" && (
                      <p className="mt-1 flex items-center gap-1 text-xs text-emerald-700 dark:text-emerald-400"><UserCheck className="w-3 h-3" /> {repriseClient.message}</p>
                    )}
                    {repriseClient?.etat === "ERREUR" && <p className={errCls}>{repriseClient.message} Choisissez le client à la main.</p>}
                  </div>
                  <div>
                    <label className={labelCls}>Statut</label>
                    {/* Calculé par le serveur à partir des dates (lib/business/statutCampagne.ts) : simple aperçu ici. */}
                    <div className="h-9 flex items-center px-3 text-sm rounded-lg border border-dashed border-gray-200 dark:border-gray-600 text-gray-600 dark:text-gray-300">
                      {apercuStatut ? LIBELLE_STATUT_CAMPAGNE[apercuStatut] : "Selon les dates"}
                    </div>
                    <p className="mt-1 text-[11px] text-gray-400">Mis à jour automatiquement selon les dates de début et de fin.</p>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className={labelCls}>Lieu *</label>
                    <Select value={formik.values.id_lieu} onValueChange={v => formik.setFieldValue("id_lieu", v)}>
                      <SelectTrigger className="h-9 text-sm border-gray-200 dark:border-gray-600 dark:bg-gray-700"><SelectValue placeholder="Sélectionner" /></SelectTrigger>
                      <SelectContent>{lieux.map(l => <SelectItem key={l.id_lieu} value={l.id_lieu}>{l.nom}{l.ville ? ` (${l.ville})` : ""}</SelectItem>)}</SelectContent>
                    </Select>
                    {formik.touched.id_lieu && formik.errors.id_lieu && <p className={errCls}>{formik.errors.id_lieu}</p>}
                  </div>
                  <div>
                    <label className={labelCls}>Service *</label>
                    <Select value={formik.values.id_service} onValueChange={v => formik.setFieldValue("id_service", v)}>
                      <SelectTrigger className="h-9 text-sm border-gray-200 dark:border-gray-600 dark:bg-gray-700"><SelectValue placeholder="Sélectionner" /></SelectTrigger>
                      <SelectContent>
                        {(() => {
                          // Services de la proforma choisie en tête de liste.
                          const ids = servicesDeLaProforma(formik.values.id_proforma).map(s => s.id)
                          return [...services.filter(s => ids.includes(s.id_service)), ...services.filter(s => !ids.includes(s.id_service))].map(s => (
                            <SelectItem key={s.id_service} value={s.id_service}>{s.nom}{ids.includes(s.id_service) ? " (proforma)" : ""}</SelectItem>
                          ))
                        })()}
                      </SelectContent>
                    </Select>
                    {formik.touched.id_service && formik.errors.id_service && <p className={errCls}>{formik.errors.id_service}</p>}
                    {(() => {
                      const duProforma = servicesDeLaProforma(formik.values.id_proforma)
                      if (duProforma.length === 0) return null
                      const noms = duProforma.map(s => s.nom).join(", ")
                      if (formik.values.id_service && !duProforma.some(s => s.id === formik.values.id_service)) {
                        return <p className="mt-1 text-xs text-amber-700 dark:text-amber-400">Ce service n&apos;est pas celui prévu sur la proforma ({noms}).</p>
                      }
                      if (duProforma.length > 1) {
                        return <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">La proforma combine plusieurs services ({noms}) : créez une campagne par service.</p>
                      }
                      return null
                    })()}
                  </div>
                </div>

                <div>
                  <label className={labelCls}>Superviseur (optionnel)</label>
                  <Select value={formik.values.id_superviseur} onValueChange={v => formik.setFieldValue("id_superviseur", v)}>
                    <SelectTrigger className="h-9 text-sm border-gray-200 dark:border-gray-600 dark:bg-gray-700"><SelectValue placeholder="Sélectionner" /></SelectTrigger>
                    <SelectContent>{superviseurs.map(u => <SelectItem key={u.id_user} value={u.id_user}>{u.nom} {u.prenom}</SelectItem>)}</SelectContent>
                  </Select>
                </div>

                <div>
                  <label className={labelCls}>Description</label>
                  <textarea name="description" value={formik.values.description} onChange={formik.handleChange} rows={2} className={`${inputCls} h-auto py-2 resize-none`} />
                </div>

                <div>
                  <label className={labelCls}>Objectif</label>
                  <textarea name="objectif" value={formik.values.objectif} onChange={formik.handleChange} rows={2} className={`${inputCls} h-auto py-2 resize-none`} />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className={labelCls}>Début (date et heure) *</label>
                    <input type="datetime-local" name="date_debut" value={formik.values.date_debut} onChange={e => { formik.handleChange(e); majFinAuto(e.target.value, formik.values.duree_prevue, formik.values.unite_duree) }} onBlur={formik.handleBlur} className={inputCls} />
                    {formik.touched.date_debut && formik.errors.date_debut && <p className={errCls}>{formik.errors.date_debut}</p>}
                  </div>
                  <div>
                    <label className={labelCls}>Fin (date et heure) *</label>
                    <input type="datetime-local" name="date_fin" value={formik.values.date_fin} onChange={formik.handleChange} onBlur={formik.handleBlur} className={inputCls} />
                    {formik.touched.date_fin && formik.errors.date_fin && <p className={errCls}>{formik.errors.date_fin}</p>}
                  </div>
                  <div className="sm:col-span-2">
                    <label className={labelCls}>Durée prévue</label>
                    <div className="flex gap-2">
                      <input
                        type="number" min={1} max={1000} inputMode="numeric" name="duree_prevue" placeholder="—"
                        value={formik.values.duree_prevue}
                        onChange={e => {
                          formik.handleChange(e)
                          const unite = formik.values.unite_duree || (e.target.value ? "MOIS" : "")
                          if (unite !== formik.values.unite_duree) formik.setFieldValue("unite_duree", unite)
                          majFinAuto(formik.values.date_debut, e.target.value, unite)
                        }}
                        className={`${inputCls} w-24`}
                        aria-label="Durée prévue"
                      />
                      <Select
                        value={formik.values.unite_duree || "AUCUNE"}
                        onValueChange={v => {
                          const unite = v === "AUCUNE" ? "" : v
                          formik.setFieldValue("unite_duree", unite)
                          if (!unite) formik.setFieldValue("duree_prevue", "")
                          majFinAuto(formik.values.date_debut, unite ? formik.values.duree_prevue || "1" : "", unite)
                          if (unite && !formik.values.duree_prevue) formik.setFieldValue("duree_prevue", "1")
                        }}
                      >
                        <SelectTrigger className="flex-1 h-9 text-sm border-gray-200 dark:border-gray-600 dark:bg-gray-700" aria-label="Unité de durée"><SelectValue /></SelectTrigger>
                        <SelectContent>
                          <SelectItem value="AUCUNE">Sans durée</SelectItem>
                          {UNITES_DUREE.map(u => <SelectItem key={u} value={u}>{u === "JOUR" ? "jour(s)" : u === "SEMAINE" ? "semaine(s)" : "mois"}</SelectItem>)}
                        </SelectContent>
                      </Select>
                    </div>
                    {formik.values.unite_duree === "JOUR" && formik.values.duree_prevue && (
                      <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">
                        {libelleDuree(parseInt(formik.values.duree_prevue), "JOUR")} de déploiement, pas forcément à la suite : la fin se saisit à la main.
                      </p>
                    )}
                    {(formik.values.unite_duree === "SEMAINE" || formik.values.unite_duree === "MOIS") && formik.values.duree_prevue && (
                      <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">La fin se calcule avec la durée à partir du début ; elle reste modifiable.</p>
                    )}
                  </div>
                  <JoursSuperviseur debut={formik.values.date_debut} fin={formik.values.date_fin} />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className={labelCls}>Quantité de service</label>
                    <input type="number" inputMode="numeric" name="quantite_service" value={formik.values.quantite_service} onChange={formik.handleChange} onBlur={formik.handleBlur} className={inputCls} />
                    {formik.touched.quantite_service && formik.errors.quantite_service && <p className={errCls}>{formik.errors.quantite_service}</p>}
                  </div>
                  <div>
                    <label className={labelCls}>Nombre de prestataires</label>
                    <input type="number" inputMode="numeric" name="nbr_prestataire" value={formik.values.nbr_prestataire} onChange={formik.handleChange} onBlur={formik.handleBlur} className={inputCls} />
                    {formik.touched.nbr_prestataire && formik.errors.nbr_prestataire && <p className={errCls}>{formik.errors.nbr_prestataire}</p>}
                  </div>
                </div>
              </div>

              <div className="flex items-center justify-end gap-3 px-5 py-4 border-t border-gray-100 dark:border-gray-700 bg-gray-50/50 dark:bg-gray-800/50 shrink-0">
                <button type="button" onClick={onClose} className="px-4 h-9 rounded-lg text-sm font-medium text-gray-600 dark:text-gray-300 bg-white dark:bg-gray-700 border border-gray-200 dark:border-gray-600 hover:bg-gray-50 dark:hover:bg-gray-600 transition max-sm:h-11 max-sm:flex-1">
                  Annuler
                </button>
                <button type="submit" disabled={submitting} className="px-5 h-9 bg-[#d61353] hover:bg-[#b01044] disabled:opacity-50 text-white text-sm font-semibold rounded-lg shadow-sm transition flex items-center gap-2 max-sm:h-11 max-sm:flex-1">
                  {submitting && <span className="w-4 h-4 border-2 border-white/40 border-t-white rounded-full animate-spin" />}
                  {submitting ? "Création..." : "Créer la campagne"}
                </button>
              </div>
            </form>
          )}
        </div>
      </div>

      {isAddClientOpen && (
        <AddClientModal isOpen={isAddClientOpen} onClose={() => setIsAddClientOpen(false)} onAddClient={handleClientAdded} />
      )}
    </>
  )
}
