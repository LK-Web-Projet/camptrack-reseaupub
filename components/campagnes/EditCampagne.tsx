"use client"

import { chargerToutesLesPages } from "@/lib/utils/toutesLesPages"
import { useCallback, useEffect, useState } from "react"
import { useFormik } from "formik"
import * as Yup from "yup"
import JoursSuperviseur from "./JoursSuperviseur"
import { depuisSaisieBenin, versSaisieBenin } from "@/lib/utils/dateHeureBenin"
import { X, Pencil } from "lucide-react"
import { useAuth } from "@/app/context/AuthContext"
import { toast } from "react-toastify"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import ConfirmerAnnulationCampagne from "./ConfirmerAnnulationCampagne"

interface Client { id_client: string; nom?: string; prenom?: string; entreprise?: string }
interface Lieu { id_lieu: string; nom: string; ville?: string }
interface Service { id_service: string; nom: string; description?: string }
interface Proforma { id: string; numero?: string; totalTTC?: number; devise?: string; client?: { nom?: string } }

interface Campagne {
  id_campagne: string; nom_campagne: string; type_campagne?: string; status?: string;
  date_debut?: string; date_fin?: string; description?: string; objectif?: string;
  quantite_service?: number; nbr_prestataire?: number; id_proforma?: string | null;
  client: { id_client: string; nom?: string; prenom?: string; entreprise?: string; contact?: string; mail?: string }
  lieu: { id_lieu: string; nom: string; ville?: string }
  service: { id_service: string; nom: string; description?: string }
  gestionnaire?: { id_user: string; nom: string; prenom: string; email?: string; type_user?: string } | null
  id_superviseur?: string | null
  /** undefined : non chargé ; null : à définir (campagne venue de Proforma). */
  id_gestionnaire?: string | null
  duree_prevue?: number | null
  unite_duree?: "JOUR" | "SEMAINE" | "MOIS" | null
}

interface Superviseur { id_user: string; nom: string; prenom: string }
const AUCUN = "__aucun__"
/** Champs « informations de base » : permission campagnes.modification_infos (contrôlée aussi côté API). */
const CHAMPS_INFOS = ["nom_campagne", "type_campagne", "id_client", "id_lieu", "id_service", "id_proforma", "date_debut", "date_fin", "quantite_service", "nbr_prestataire", "id_gestionnaire", "duree_prevue", "unite_duree"] as const
const UNITES_DUREE = [{ v: "JOUR", l: "jour(s) de déploiement" }, { v: "SEMAINE", l: "semaine(s)" }, { v: "MOIS", l: "mois" }] as const

interface EditCampagneModalProps {
  isOpen: boolean; campagne: Campagne; onClose: () => void; onEditCampagne: () => void
}

const inputCls = "disabled:opacity-60 disabled:cursor-not-allowed w-full px-3 h-9 text-sm border border-gray-200 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-700 text-gray-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#d61353]/30 focus:border-[#d61353] transition"
const labelCls = "block text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wider mb-1"
const errCls = "text-red-500 text-xs mt-1"

export default function EditCampagneModal({ isOpen, campagne, onClose, onEditCampagne }: EditCampagneModalProps) {
  const { apiClient, hasPermission } = useAuth()
  const peutInfos = hasPermission("campagnes.modification_infos")
  const peutSuperviseur = hasPermission("campagnes.superviseur")
  const [superviseurs, setSuperviseurs] = useState<Superviseur[]>([])
  const [gestionnaires, setGestionnaires] = useState<Superviseur[]>([])
  const [clients, setClients] = useState<Client[]>([])
  const [lieux, setLieux] = useState<Lieu[]>([])
  const [services, setServices] = useState<Service[]>([])
  const [proformas, setProformas] = useState<Proforma[]>([])
  const [proformasError, setProformasError] = useState(false)
  const [proformaSearch, setProformaSearch] = useState("")
  const [linkedProforma, setLinkedProforma] = useState<Proforma | null>(null)
  const [linkedProformaIntrouvable, setLinkedProformaIntrouvable] = useState(false)
  const [loading, setLoading] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  // Passage en « Annulée » : le formulaire est d'abord retenu, puis envoyé seulement après la
  // fenêtre de confirmation (nom de la campagne retapé).
  const [annulationAConfirmer, setAnnulationAConfirmer] = useState(false)
  const dejaAnnulee = campagne.status === "ANNULEE"

  const fetchOptions = useCallback(async () => {
    setLoading(true)
    try {
      const [cR, lR, sR, pR, suR, gR] = await Promise.all([
        chargerToutesLesPages<any>(apiClient, "/api/clients", "clients"),
        chargerToutesLesPages<any>(apiClient, "/api/lieux", "lieux"),
        chargerToutesLesPages<any>(apiClient, "/api/services", "services"),
        apiClient("/api/proformas"),
        peutSuperviseur ? apiClient("/api/campagnes/superviseurs") : Promise.resolve(null),
        peutInfos ? apiClient("/api/campagnes/gestionnaires") : Promise.resolve(null),
      ])
      if (suR?.ok) setSuperviseurs((await suR.json()).superviseurs || [])
      if (gR?.ok) setGestionnaires((await gR.json()).gestionnaires || [])
      if (cR) setClients(cR)
      if (lR) setLieux(lR)
      if (sR) setServices(sR)
      if (pR.ok) {
        const pData = await pR.json()
        const list = Array.isArray(pData) ? pData : (pData.proformas || pData.data || [])
        setProformas(list)
        setProformasError(false)
      } else setProformasError(true)

      // La liste ci-dessus ne contient que les proformas "disponibles" (Valider/Payer/Solde côté app
      // Finance) — pas forcément la proforma déjà liée à cette campagne, si son statut a changé depuis
      // (Archiver, Annuler...). On va donc la chercher explicitement par id, sans filtre de statut, pour
      // afficher la carte "proforma liée" — sans jamais afficher un select vide/trompeur.
      if (campagne.id_proforma) {
        try {
          const linkedRes = await apiClient(`/api/proformas/${campagne.id_proforma}`)
          if (linkedRes.ok) {
            setLinkedProforma(await linkedRes.json())
            setLinkedProformaIntrouvable(false)
          } else {
            setLinkedProforma(null)
            setLinkedProformaIntrouvable(true)
          }
        } catch {
          setLinkedProforma(null)
          setLinkedProformaIntrouvable(true)
        }
      } else {
        setLinkedProforma(null)
        setLinkedProformaIntrouvable(false)
      }
    } catch { /* ignore */ }
    finally { setLoading(false) }
  }, [apiClient, campagne.id_proforma, peutSuperviseur, peutInfos])

  useEffect(() => { if (isOpen) { fetchOptions(); setProformaSearch("") } }, [isOpen, fetchOptions])

  const filteredProformas = proformas.filter(p => {
    const q = proformaSearch.trim().toLowerCase()
    if (!q) return true
    return (p.numero ?? "").toLowerCase().includes(q) || (p.client?.nom ?? "").toLowerCase().includes(q)
  })

  // Début / fin à l'heure près, en heure du Bénin, pour les champs date + heure
  const datesInitiales = { date_debut: versSaisieBenin(campagne.date_debut), date_fin: versSaisieBenin(campagne.date_fin) }

  const formik = useFormik({
    enableReinitialize: true,
    initialValues: {
      nom_campagne: campagne.nom_campagne || "",
      type_campagne: campagne.type_campagne || "",
      status: campagne.status || "PLANIFIEE",
      description: campagne.description || "",
      objectif: campagne.objectif || "",
      date_debut: datesInitiales.date_debut,
      date_fin: datesInitiales.date_fin,
      id_client: campagne.client?.id_client || "",
      id_lieu: campagne.lieu?.id_lieu || "",
      id_service: campagne.service?.id_service || "",
      id_proforma: campagne.id_proforma || "",
      quantite_service: campagne.quantite_service?.toString() || "",
      nbr_prestataire: campagne.nbr_prestataire?.toString() || "",
      id_superviseur: campagne.id_superviseur || AUCUN,
      id_gestionnaire: (campagne.id_gestionnaire ?? campagne.gestionnaire?.id_user) || AUCUN,
      duree_prevue: campagne.duree_prevue?.toString() || "",
      unite_duree: campagne.unite_duree || AUCUN,
    },
    validationSchema: Yup.object({
      nom_campagne: Yup.string().required("Champ obligatoire"),
      type_campagne: Yup.string().required("Champ obligatoire"),
      status: Yup.string().required("Champ obligatoire"),
      date_debut: Yup.string().required("Champ obligatoire"),
      date_fin: Yup.string().required("Champ obligatoire")
        .test("apres-debut", "La fin doit être après le début (date et heure)", function (v) {
          const debut = this.parent.date_debut as string | undefined
          return !v || !debut || v > debut
        }),
      id_client: Yup.string().required("Client obligatoire"),
      id_lieu: Yup.string().required("Lieu obligatoire"),
      id_service: Yup.string().required("Service obligatoire"),
      quantite_service: Yup.number().typeError("Nombre requis").positive("Doit être positif").nullable(),
      nbr_prestataire: Yup.number().typeError("Nombre requis").nullable(),
      duree_prevue: Yup.number().typeError("Nombre requis").integer("Nombre entier").positive("Doit être positif").nullable(),
    }),
    onSubmit: async (values) => {
      if (values.status === "ANNULEE" && !dejaAnnulee) {
        setAnnulationAConfirmer(true)
        return
      }
      await envoyer(values)
    },
  })

  const envoyer = async (values: typeof formik.values, confirmationAnnulation?: string) => {
      // N'envoie que ce que l'utilisateur a le droit de modifier : les champs verrouillés ne partent
      // pas (sinon une date renvoyée au format jour pourrait être vue comme « modifiée » par l'API).
      const corpsRequete = (v: typeof values) => {
        const { id_superviseur, ...reste } = v
        const corps: Record<string, unknown> = {
          ...reste,
          quantite_service: v.quantite_service ? parseInt(v.quantite_service) : null,
          nbr_prestataire: v.nbr_prestataire ? parseInt(v.nbr_prestataire) : null,
          id_gestionnaire: v.id_gestionnaire === AUCUN ? null : v.id_gestionnaire,
          // Durée : le nombre et l'unité vont ensemble (l'un sans l'autre = pas de durée).
          duree_prevue: v.duree_prevue && v.unite_duree !== AUCUN ? parseInt(v.duree_prevue) : null,
          unite_duree: v.duree_prevue && v.unite_duree !== AUCUN ? v.unite_duree : null,
        }
        // Dates : envoyées seulement si elles ont changé (une ancienne date arrondie à la minute serait
        // sinon vue comme modifiée et relancerait le recalcul des paiements superviseur)
        for (const c of ["date_debut", "date_fin"] as const) {
          if (v[c] === datesInitiales[c]) delete corps[c]
          else corps[c] = depuisSaisieBenin(v[c])
        }
        // Gestionnaire et durée : envoyés seulement s'ils ont changé (un appelant qui n'aurait pas chargé
        // le gestionnaire ne doit pas l'effacer).
        if (v.id_gestionnaire === formik.initialValues.id_gestionnaire) delete corps.id_gestionnaire
        if (v.duree_prevue === formik.initialValues.duree_prevue && v.unite_duree === formik.initialValues.unite_duree) {
          delete corps.duree_prevue
          delete corps.unite_duree
        }
        if (!peutInfos) for (const c of CHAMPS_INFOS) delete corps[c]
        if (peutSuperviseur) corps.id_superviseur = id_superviseur === AUCUN ? null : id_superviseur
        if (confirmationAnnulation !== undefined) corps.confirmation_annulation = confirmationAnnulation
        return corps
      }
      setSubmitting(true)
      try {
        const res = await apiClient(`/api/campagnes/${campagne.id_campagne}`, {
          method: "PUT", headers: { "Content-Type": "application/json" },
          body: JSON.stringify(corpsRequete(values)),
        })
        if (!res.ok) { const b = await res.json().catch(() => ({})); throw new Error(b?.error || `Erreur ${res.status}`) }
        toast.success(confirmationAnnulation !== undefined ? "Campagne annulée" : "Campagne modifiée avec succès")
        setAnnulationAConfirmer(false)
        onEditCampagne(); onClose()
      } catch (err: unknown) {
        toast.error(err instanceof Error ? err.message : "Erreur lors de la modification")
      } finally { setSubmitting(false) }
  }

  // Carte "proforma liée" affichée uniquement si le champ pointe encore vers la proforma chargée à
  // l'ouverture (peu importe son statut actuel côté app Finance) — dès qu'on la détache (❌) ou qu'on
  // en choisit une autre dans le select, cette condition devient fausse et le select reprend la main.
  const afficherCarteProforma = !!formik.values.id_proforma && linkedProforma?.id === formik.values.id_proforma

  if (!isOpen) return null

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 max-sm:items-end max-sm:p-0">
      {annulationAConfirmer && (
        <ConfirmerAnnulationCampagne
          idCampagne={campagne.id_campagne}
          enCours={submitting}
          onFermer={() => setAnnulationAConfirmer(false)}
          onConfirmer={(nom) => envoyer(formik.values, nom)}
        />
      )}
      <div className="fixed inset-0 bg-black/50 backdrop-blur-sm" onClick={onClose} />
      <div className="relative z-10 w-full max-w-2xl bg-white dark:bg-gray-800 rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[90vh] max-sm:w-full max-sm:mx-0 max-sm:rounded-b-none max-sm:max-h-[92dvh] max-sm:border-b-[length:env(safe-area-inset-bottom)] max-sm:border-b-transparent max-sm:animate-in max-sm:slide-in-from-bottom max-sm:duration-200">

        <div className="flex items-center justify-between px-5 py-4 border-b border-gray-100 dark:border-gray-700 shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 rounded-xl bg-blue-50 dark:bg-blue-900/20 flex items-center justify-center">
              <Pencil className="w-4 h-4 text-blue-600 dark:text-blue-400" />
            </div>
            <h2 className="text-base font-bold text-gray-900 dark:text-white">Modifier la campagne</h2>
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
              {!peutInfos && (
                <p className="text-xs text-amber-700 dark:text-amber-400 bg-amber-50 dark:bg-amber-900/20 border border-amber-200 dark:border-amber-800 rounded-lg px-3 py-2">
                  Les champs grisés (nom, client, service, lieu, dates, quantités, proforma, gestionnaire, durée) demandent la permission
                  « Modifier les informations de base d&apos;une campagne ».
                </p>
              )}

              {peutSuperviseur && (
                <div>
                  <label className={labelCls}>Superviseur</label>
                  <Select value={formik.values.id_superviseur} onValueChange={v => formik.setFieldValue("id_superviseur", v)}>
                    <SelectTrigger className="h-9 text-sm border-gray-200 dark:border-gray-600 dark:bg-gray-700"><SelectValue placeholder="Sélectionner" /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value={AUCUN}>Aucun superviseur</SelectItem>
                      {superviseurs.map(u => <SelectItem key={u.id_user} value={u.id_user}>{u.prenom} {u.nom}</SelectItem>)}
                    </SelectContent>
                  </Select>
                  {formik.values.id_superviseur !== (campagne.id_superviseur || AUCUN) && (
                    <p className="text-xs text-gray-500 dark:text-gray-400 mt-1">
                      {campagne.id_superviseur
                        ? "Changement en cours de campagne : l'ancien superviseur est payé jusqu'à hier et garde la campagne en lecture seule ; le nouveau est payé à partir d'aujourd'hui."
                        : "Le paiement du superviseur sera créé pour toute la période de la campagne."}
                    </p>
                  )}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className={labelCls}>Nom *</label>
                  <input type="text" name="nom_campagne" disabled={!peutInfos} value={formik.values.nom_campagne} onChange={formik.handleChange} onBlur={formik.handleBlur} className={inputCls} />
                  {formik.touched.nom_campagne && formik.errors.nom_campagne && <p className={errCls}>{formik.errors.nom_campagne}</p>}
                </div>
                <div>
                  <label className={labelCls}>Type *</label>
                  <Select disabled={!peutInfos} value={formik.values.type_campagne} onValueChange={v => formik.setFieldValue("type_campagne", v)}>
                    <SelectTrigger className="h-9 text-sm border-gray-200 dark:border-gray-600 dark:bg-gray-700"><SelectValue placeholder="Sélectionner" /></SelectTrigger>
                    <SelectContent><SelectItem value="MASSE">Masse</SelectItem><SelectItem value="PROXIMITE">Proximité</SelectItem></SelectContent>
                  </Select>
                  {formik.touched.type_campagne && formik.errors.type_campagne && <p className={errCls}>{formik.errors.type_campagne}</p>}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className={labelCls}>Client *</label>
                  <Select disabled={!peutInfos} value={formik.values.id_client} onValueChange={v => formik.setFieldValue("id_client", v)}>
                    <SelectTrigger className="h-9 text-sm border-gray-200 dark:border-gray-600 dark:bg-gray-700"><SelectValue placeholder="Sélectionner" /></SelectTrigger>
                    <SelectContent>{clients.map(c => <SelectItem key={c.id_client} value={c.id_client}>{c.nom} {c.prenom}{c.entreprise ? ` (${c.entreprise})` : ""}</SelectItem>)}</SelectContent>
                  </Select>
                  {formik.touched.id_client && formik.errors.id_client && <p className={errCls}>{formik.errors.id_client}</p>}
                </div>
                <div>
                  <label className={labelCls}>Statut *</label>
                  <Select disabled={dejaAnnulee} value={formik.values.status} onValueChange={v => formik.setFieldValue("status", v)}>
                    <SelectTrigger className="h-9 text-sm border-gray-200 dark:border-gray-600 dark:bg-gray-700"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="PLANIFIEE">Planifiée</SelectItem>
                      <SelectItem value="EN_COURS">En cours</SelectItem>
                      <SelectItem value="TERMINEE">Terminée</SelectItem>
                      <SelectItem value="ANNULEE">Annulée</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className={labelCls}>Lieu *</label>
                  <Select disabled={!peutInfos} value={formik.values.id_lieu} onValueChange={v => formik.setFieldValue("id_lieu", v)}>
                    <SelectTrigger className="h-9 text-sm border-gray-200 dark:border-gray-600 dark:bg-gray-700"><SelectValue placeholder="Sélectionner" /></SelectTrigger>
                    <SelectContent>{lieux.map(l => <SelectItem key={l.id_lieu} value={l.id_lieu}>{l.nom}{l.ville ? ` (${l.ville})` : ""}</SelectItem>)}</SelectContent>
                  </Select>
                  {formik.touched.id_lieu && formik.errors.id_lieu && <p className={errCls}>{formik.errors.id_lieu}</p>}
                </div>
                <div>
                  <label className={labelCls}>Service *</label>
                  <Select disabled={!peutInfos} value={formik.values.id_service} onValueChange={v => formik.setFieldValue("id_service", v)}>
                    <SelectTrigger className="h-9 text-sm border-gray-200 dark:border-gray-600 dark:bg-gray-700"><SelectValue placeholder="Sélectionner" /></SelectTrigger>
                    <SelectContent>{services.map(s => <SelectItem key={s.id_service} value={s.id_service}>{s.nom}</SelectItem>)}</SelectContent>
                  </Select>
                  {formik.touched.id_service && formik.errors.id_service && <p className={errCls}>{formik.errors.id_service}</p>}
                </div>
              </div>

              <div>
                <label className={labelCls}>Proforma liée (optionnel)</label>
                {afficherCarteProforma ? (
                  <div className="flex items-center justify-between gap-3 px-3 h-auto py-2.5 border border-gray-200 dark:border-gray-600 rounded-lg bg-gray-50 dark:bg-gray-700/50">
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-gray-900 dark:text-white truncate">
                        {linkedProforma!.numero || linkedProforma!.id}
                      </p>
                      <p className="text-xs text-gray-500 dark:text-gray-400 truncate">
                        {linkedProforma!.client?.nom ? `${linkedProforma!.client.nom} — ` : ""}
                        {typeof linkedProforma!.totalTTC === "number"
                          ? new Intl.NumberFormat("fr-FR", { style: "currency", currency: linkedProforma!.devise || "XOF", minimumFractionDigits: 0 }).format(linkedProforma!.totalTTC)
                          : null}
                      </p>
                    </div>
                    <button
                      type="button"
                      title="Détacher cette proforma"
                      disabled={!peutInfos}
                      onClick={() => formik.setFieldValue("id_proforma", "")}
                      className="shrink-0 w-7 h-7 flex items-center justify-center rounded-lg text-gray-400 hover:text-red-500 hover:bg-red-50 dark:hover:bg-red-900/20 transition"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                ) : (
                  <>
                    <Select disabled={!peutInfos} value={formik.values.id_proforma} onValueChange={v => formik.setFieldValue("id_proforma", v)}>
                      <SelectTrigger className="h-9 text-sm border-gray-200 dark:border-gray-600 dark:bg-gray-700"><SelectValue placeholder={proformasError ? "Indisponible" : "Sélectionner"} /></SelectTrigger>
                      <SelectContent>
                        <div className="sticky top-0 z-10 bg-white dark:bg-gray-800 p-1.5" onKeyDown={e => e.stopPropagation()}>
                          <input
                            type="text"
                            placeholder="Rechercher (numéro, client)..."
                            value={proformaSearch}
                            onChange={e => setProformaSearch(e.target.value)}
                            onClick={e => e.stopPropagation()}
                            className="w-full px-2 h-8 text-sm border border-gray-200 dark:border-gray-600 rounded-md bg-white dark:bg-gray-700 text-gray-900 dark:text-white focus:outline-none focus:ring-1 focus:ring-[#d61353]"
                          />
                        </div>
                        {filteredProformas.length === 0 && (
                          <div className="px-2 py-2 text-xs text-gray-400">Aucun résultat</div>
                        )}
                        {filteredProformas.map(p => <SelectItem key={p.id} value={p.id}>{p.numero || p.id}{p.client?.nom ? ` — ${p.client.nom}` : ""}</SelectItem>)}
                      </SelectContent>
                    </Select>
                    {proformasError && <p className={errCls}>Impossible de charger les proformas (app proforma indisponible).</p>}
                    {linkedProformaIntrouvable && (
                      <p className={errCls}>La proforma précédemment liée est introuvable (peut-être supprimée côté app Finance) — sélectionnez-en une nouvelle si besoin.</p>
                    )}
                  </>
                )}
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
                  <input type="datetime-local" name="date_debut" disabled={!peutInfos} value={formik.values.date_debut} onChange={formik.handleChange} onBlur={formik.handleBlur} className={inputCls} />
                  {formik.touched.date_debut && formik.errors.date_debut && <p className={errCls}>{formik.errors.date_debut}</p>}
                </div>
                <div>
                  <label className={labelCls}>Fin (date et heure) *</label>
                  <input type="datetime-local" name="date_fin" disabled={!peutInfos} value={formik.values.date_fin} onChange={formik.handleChange} onBlur={formik.handleBlur} className={inputCls} />
                  {formik.touched.date_fin && formik.errors.date_fin && <p className={errCls}>{formik.errors.date_fin}</p>}
                </div>
                <JoursSuperviseur debut={formik.values.date_debut} fin={formik.values.date_fin} />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className={labelCls}>Gestionnaire</label>
                  <Select disabled={!peutInfos} value={formik.values.id_gestionnaire} onValueChange={v => formik.setFieldValue("id_gestionnaire", v)}>
                    <SelectTrigger className="h-9 text-sm border-gray-200 dark:border-gray-600 dark:bg-gray-700"><SelectValue placeholder="Sélectionner" /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value={AUCUN}>À définir</SelectItem>
                      {/* Gestionnaire actuel absent de la liste (n'a plus le droit de créer des campagnes) : gardé tel quel. */}
                      {formik.values.id_gestionnaire !== AUCUN && !gestionnaires.some(g => g.id_user === formik.values.id_gestionnaire) && (
                        <SelectItem value={formik.values.id_gestionnaire}>
                          {campagne.gestionnaire && campagne.gestionnaire.id_user === formik.values.id_gestionnaire ? `${campagne.gestionnaire.prenom} ${campagne.gestionnaire.nom}` : "Gestionnaire actuel"}
                        </SelectItem>
                      )}
                      {gestionnaires.map(u => <SelectItem key={u.id_user} value={u.id_user}>{u.prenom} {u.nom}</SelectItem>)}
                    </SelectContent>
                  </Select>
                </div>
                <div>
                  <label className={labelCls}>Durée prévue</label>
                  <div className="flex gap-2">
                    <input type="number" inputMode="numeric" min={1} name="duree_prevue" disabled={!peutInfos} value={formik.values.duree_prevue} onChange={formik.handleChange} onBlur={formik.handleBlur} className={`${inputCls} w-20`} aria-label="Durée prévue" />
                    <Select disabled={!peutInfos} value={formik.values.unite_duree} onValueChange={v => formik.setFieldValue("unite_duree", v)}>
                      <SelectTrigger className="h-9 text-sm border-gray-200 dark:border-gray-600 dark:bg-gray-700" aria-label="Unité de durée"><SelectValue placeholder="Unité" /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value={AUCUN}>Aucune</SelectItem>
                        {UNITES_DUREE.map(u => <SelectItem key={u.v} value={u.v}>{u.l}</SelectItem>)}
                      </SelectContent>
                    </Select>
                  </div>
                  {formik.touched.duree_prevue && formik.errors.duree_prevue && <p className={errCls}>{formik.errors.duree_prevue}</p>}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className={labelCls}>Quantité de service</label>
                  <input type="number" inputMode="numeric" name="quantite_service" disabled={!peutInfos} value={formik.values.quantite_service} onChange={formik.handleChange} onBlur={formik.handleBlur} className={inputCls} />
                  {formik.touched.quantite_service && formik.errors.quantite_service && <p className={errCls}>{formik.errors.quantite_service}</p>}
                </div>
                <div>
                  <label className={labelCls}>Nombre de prestataires</label>
                  <input type="number" inputMode="numeric" name="nbr_prestataire" disabled={!peutInfos} value={formik.values.nbr_prestataire} onChange={formik.handleChange} onBlur={formik.handleBlur} className={inputCls} />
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
                {submitting ? "Modification..." : "Enregistrer"}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  )
}
