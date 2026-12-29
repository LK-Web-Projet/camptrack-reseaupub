"use client"

import { useState, useEffect } from "react"
import { useFormik } from "formik"
import * as Yup from "yup"
import { X, Pencil } from "lucide-react"
import { useAuth } from "@/app/context/AuthContext"
import { toast } from "react-toastify"
import ToutRegrouperModal from "@/components/paiements/ToutRegrouperModal"
import PrestataireLieField, { type PrestataireLie } from "@/components/user/PrestataireLieField"

interface User {
  id_user: string
  nom: string
  prenom: string
  type_user: string
  role_id?: string
  email: string
  contact: string
  created_at: string
  est_agent_ia?: boolean
  tarif_journalier?: number | null
  fiche_prestataire?: PrestataireLie | null
}

interface EditUserModalProps {
  isOpen: boolean
  onClose: () => void
  onUpdateUser: (user: any) => void
  user: User | null
}

const inputCls = "w-full px-3 h-9 text-sm border border-gray-200 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-700 text-gray-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#d61353]/30 focus:border-[#d61353] transition"
const labelCls = "block text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wider mb-1"

const DEFAULT_ROLE_OPTIONS = [
  { code: "ADMIN", nom: "Administrateur" },
  { code: "SUPERVISEUR_CAMPAGNE", nom: "Superviseur campagne" },
  { code: "CONTROLEUR", nom: "Contrôleur" },
  { code: "OPERATIONNEL", nom: "Opérationnel" },
  { code: "EQUIPE", nom: "Équipe" },
  { code: "COMPTABLE", nom: "Comptable" },
];

/** Rôle de superviseur : rôle système, ou rôle personnalisé de profil superviseur. */
const estRoleSuperviseur = (role?: { code: string; profil?: string }) =>
  !!role && (role.profil === "SUPERVISEUR_CAMPAGNE" || role.code === "SUPERVISEUR_CAMPAGNE")

/**
 * "" (vide) → null = tarif du service ; sinon le nombre saisi. Formik renvoie un nombre pour un champ
 * type="number" (et "" s'il est vide) : on accepte les deux.
 */
const tarifSaisi = (v: string | number | null | undefined) => {
  const texte = String(v ?? "").trim()
  return texte === "" ? null : Number(texte)
}

export default function EditUserModal({ isOpen, onClose, onUpdateUser, user }: EditUserModalProps) {
  const { apiClient, hasPermission } = useAuth()
  const [availableRoles, setAvailableRoles] = useState<{ id_role?: string; code: string; nom: string; profil?: string }[]>(DEFAULT_ROLE_OPTIONS)

  const [prestataireLie, setPrestataireLie] = useState<PrestataireLie | null>(null)
  // Fiche qui vient d'être reliée : proposer de regrouper ses paiements déjà créés
  const [aRegrouper, setARegrouper] = useState<string | null>(null)
  useEffect(() => { setPrestataireLie(user?.fiche_prestataire ?? null) }, [user, isOpen])

  useEffect(() => {
    if (!isOpen) return;
    apiClient("/api/roles?simple=true")
      .then((res) => res.json())
      .then((data) => {
        if (data.roles && Array.isArray(data.roles)) {
          setAvailableRoles(data.roles);
        }
      })
      .catch(() => {});
  }, [isOpen, apiClient]);

  const formik = useFormik({
    enableReinitialize: true,
    initialValues: {
      nom: user?.nom || "",
      prenom: user?.prenom || "",
      type_user: user?.type_user || "",
      email: user?.email || "",
      contact: user?.contact || "",
      est_agent_ia: user?.est_agent_ia ?? false,
      tarif_journalier: user?.tarif_journalier === null || user?.tarif_journalier === undefined ? "" : String(user.tarif_journalier),
    },
    validationSchema: Yup.object({
      nom: Yup.string().required("Champ obligatoire"),
      prenom: Yup.string().required("Champ obligatoire"),
      type_user: Yup.string().required("Rôle obligatoire"),
      email: Yup.string().email("Email invalide").required("Champ obligatoire"),
      contact: Yup.string().required("Champ obligatoire"),
      tarif_journalier: Yup.string().test("tarif", "Montant invalide (nombre positif ou vide)", (v) => !v || (!Number.isNaN(Number(v)) && Number(v) >= 0)),
    }),
    onSubmit: async (values, { setSubmitting }) => {
      if (!user) return
      try {
        const selectedRole = availableRoles.find((r) => r.code === values.type_user);
        const payload = {
          ...values,
          role_id: selectedRole?.id_role,
          // Seulement pour un superviseur ; vide = tarif du service
          tarif_journalier: estRoleSuperviseur(selectedRole) ? tarifSaisi(values.tarif_journalier) : null,
          // Envoyé seulement s'il change
          ...((prestataireLie?.id_prestataire ?? null) !== (user.fiche_prestataire?.id_prestataire ?? null) && {
            id_prestataire: prestataireLie?.id_prestataire ?? null,
          }),
        };

        const res = await apiClient(`/api/users/${user.id_user}`, {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        })
        if (!res.ok) {
          const e = await res.json().catch(() => ({}))
          throw new Error(e.error || e.message || "Erreur lors de la modification")
        }
        const updated = await res.json()
        onUpdateUser(updated.user || updated)
        toast.success("Utilisateur modifié avec succès")
        for (const avertissement of (updated.avertissements ?? []) as string[]) toast.warning(avertissement, { autoClose: 10000 })
        // Tarif journalier changé : paiements en attente recalculés (les facturés sont laissés de côté)
        const ps = updated.paiementsSuperviseur
        if (ps && (ps.mis_a_jour > 0 || ps.factures_ignores > 0)) {
          toast.info(
            `${ps.mis_a_jour} paiement(s) en attente mis au nouveau tarif` +
              (ps.factures_ignores > 0 ? ` — ${ps.factures_ignores} rattaché(s) à une facture, à régulariser à la main` : "")
          )
        }
        const fiche = payload.id_prestataire
        if (fiche && estRoleSuperviseur(selectedRole) && hasPermission("paiements.ecriture")) setARegrouper(fiche)
        onClose()
      } catch (err) {
        toast.error(err instanceof Error ? err.message : "Erreur")
      } finally {
        setSubmitting(false)
      }
    },
  })

  if (aRegrouper) return <ToutRegrouperModal apresLien idPrestataire={aRegrouper} onClose={() => setARegrouper(null)} />
  if (!isOpen || !user) return null

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 max-sm:items-end max-sm:p-0">
      <div className="fixed inset-0 bg-black/50 backdrop-blur-sm" onClick={onClose} />
      <div className="relative z-10 w-full max-w-md bg-white dark:bg-gray-800 rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[90vh] max-sm:w-full max-sm:rounded-b-none max-sm:max-h-[92dvh] max-sm:border-b-[length:env(safe-area-inset-bottom)] max-sm:border-b-transparent max-sm:animate-in max-sm:slide-in-from-bottom max-sm:duration-200">

        <div className="flex items-center justify-between px-5 py-4 border-b border-gray-100 dark:border-gray-700 shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 rounded-xl bg-[#d61353]/10 flex items-center justify-center">
              <Pencil className="w-4 h-4 text-[#d61353]" />
            </div>
            <h2 className="text-base font-bold text-gray-900 dark:text-white">Modifier l&apos;utilisateur</h2>
          </div>
          <button onClick={onClose} className="w-8 h-8 flex items-center justify-center rounded-lg text-gray-400 hover:text-gray-600 hover:bg-gray-100 dark:hover:bg-gray-700 transition max-sm:min-w-11 max-sm:min-h-11 max-sm:inline-flex max-sm:items-center max-sm:justify-center">
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={formik.handleSubmit} className="flex flex-col flex-1 overflow-hidden">
          <div className="flex-1 overflow-y-auto px-5 py-5 space-y-4">
            <div className="grid grid-cols-2 gap-3">
              {(["nom", "prenom"] as const).map(f => (
                <div key={f}>
                  <label className={labelCls}>{f === "nom" ? "Nom" : "Prénom"}</label>
                  <input type="text" name={f} value={formik.values[f]} onChange={formik.handleChange} onBlur={formik.handleBlur} className={inputCls} />
                  {formik.touched[f] && formik.errors[f] && <p className="text-red-500 text-xs mt-1">{formik.errors[f]}</p>}
                </div>
              ))}
            </div>

            <div>
              <label className={labelCls}>Email</label>
              <input type="email" name="email" value={formik.values.email} onChange={formik.handleChange} onBlur={formik.handleBlur} className={inputCls} />
              {formik.touched.email && formik.errors.email && <p className="text-red-500 text-xs mt-1">{formik.errors.email}</p>}
            </div>

            <div>
              <label className={labelCls}>Téléphone</label>
              <input type="tel" inputMode="tel" name="contact" value={formik.values.contact} onChange={formik.handleChange} onBlur={formik.handleBlur} className={inputCls} />
              {formik.touched.contact && formik.errors.contact && <p className="text-red-500 text-xs mt-1">{formik.errors.contact}</p>}
            </div>

            <div>
              <label className={labelCls}>Rôle</label>
              <select name="type_user" value={formik.values.type_user} onChange={formik.handleChange} onBlur={formik.handleBlur} className={inputCls}>
                <option value="">Sélectionner un rôle</option>
                {availableRoles.map((r) => (
                  <option key={r.code} value={r.code}>
                    {r.nom}
                  </option>
                ))}
              </select>
              {formik.touched.type_user && formik.errors.type_user && <p className="text-red-500 text-xs mt-1">{formik.errors.type_user}</p>}
            </div>

            {estRoleSuperviseur(availableRoles.find((r) => r.code === formik.values.type_user)) && (
              <div>
                <label className={labelCls}>Tarif journalier (FCFA)</label>
                <input type="number" inputMode="numeric" min={0} step={1} name="tarif_journalier" placeholder="Tarif du service" value={formik.values.tarif_journalier} onChange={formik.handleChange} onBlur={formik.handleBlur} className={inputCls} />
                <p className="text-xs text-gray-400 mt-1">Laisser vide pour appliquer le tarif journalier superviseur du service de chaque campagne. Un changement s&apos;applique aussi à ses paiements en attente.</p>
                {formik.touched.tarif_journalier && formik.errors.tarif_journalier && <p className="text-red-500 text-xs mt-1">{formik.errors.tarif_journalier}</p>}
              </div>
            )}

            {estRoleSuperviseur(availableRoles.find((r) => r.code === formik.values.type_user)) && (
              <PrestataireLieField value={prestataireLie} onChange={setPrestataireLie} inputCls={inputCls} labelCls={labelCls} />
            )}

            <label className="flex items-start gap-3 p-3 rounded-lg border border-amber-200 dark:border-amber-800 bg-amber-50/60 dark:bg-amber-900/10 cursor-pointer">
              <input type="checkbox" name="est_agent_ia" checked={formik.values.est_agent_ia} onChange={formik.handleChange} className="mt-0.5 w-4 h-4 accent-[#d61353]" />
              <span>
                <span className="block text-sm font-medium text-gray-900 dark:text-white">🤖 Compte agent IA</span>
                <span className="block text-xs text-gray-500 dark:text-gray-400">Compte utilisé par une IA : le serveur limite ses actions en plus de son rôle. Ne peut pas être administrateur.</span>
              </span>
            </label>
          </div>

          <div className="flex items-center justify-end gap-3 px-5 py-4 border-t border-gray-100 dark:border-gray-700 bg-gray-50/50 dark:bg-gray-800/50 shrink-0">
            <button type="button" onClick={onClose} className="px-4 h-9 rounded-lg text-sm font-medium text-gray-600 dark:text-gray-300 bg-white dark:bg-gray-700 border border-gray-200 dark:border-gray-600 hover:bg-gray-50 dark:hover:bg-gray-600 transition max-sm:h-11 max-sm:flex-1">
              Annuler
            </button>
            <button type="submit" disabled={formik.isSubmitting} className="px-5 h-9 bg-[#d61353] hover:bg-[#b01044] disabled:opacity-50 text-white text-sm font-semibold rounded-lg shadow-sm transition flex items-center gap-2 max-sm:h-11 max-sm:flex-1">
              {formik.isSubmitting && <span className="w-4 h-4 border-2 border-white/40 border-t-white rounded-full animate-spin" />}
              {formik.isSubmitting ? "Enregistrement..." : "Enregistrer"}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}
