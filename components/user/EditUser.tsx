"use client"

import { useFormik } from "formik"
import * as Yup from "yup"
import { X, Pencil } from "lucide-react"
import { useAuth } from "@/app/context/AuthContext"
import { toast } from "react-toastify"

interface User {
  id_user: string; nom: string; prenom: string; type_user: string; email: string; contact: string; created_at: string
}
interface EditUserModalProps {
  isOpen: boolean; onClose: () => void; onEditUser: (user: User) => void; user: User | null
}

const inputCls = "w-full px-3 h-9 text-sm border border-gray-200 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-700 text-gray-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#d61353]/30 focus:border-[#d61353] transition"
const labelCls = "block text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wider mb-1"

export default function EditUserModal({ isOpen, onClose, user, onEditUser }: EditUserModalProps) {
  const { apiClient } = useAuth()
  const formik = useFormik({
    enableReinitialize: true,
    initialValues: {
      nom: user?.nom || "", prenom: user?.prenom || "", type_user: user?.type_user || "",
      email: user?.email || "", contact: user?.contact || "",
    },
    validationSchema: Yup.object({
      nom: Yup.string().required("Champ obligatoire"),
      prenom: Yup.string().required("Champ obligatoire"),
      type_user: Yup.string().required("Rôle obligatoire"),
      email: Yup.string().email("Email invalide").required("Champ obligatoire"),
      contact: Yup.string().required("Champ obligatoire"),
    }),
    onSubmit: async (values, { resetForm, setSubmitting }) => {
      if (!user) return
      try {
        const res = await apiClient(`/api/users/${user.id_user}`, {
          method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify(values),
        })
        if (!res.ok) throw new Error("Erreur lors de la modification")
        const data = await res.json()
        onEditUser(data.user)
        toast.success("Utilisateur modifié avec succès")
        resetForm(); onClose()
      } catch {
        toast.error("Erreur lors de la modification")
      } finally { setSubmitting(false) }
    },
  })

  if (!isOpen || !user) return null

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="fixed inset-0 bg-black/50 backdrop-blur-sm" onClick={onClose} />
      <div className="relative z-10 w-full max-w-md bg-white dark:bg-gray-800 rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[90vh]">

        <div className="flex items-center justify-between px-5 py-4 border-b border-gray-100 dark:border-gray-700 shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 rounded-xl bg-blue-50 dark:bg-blue-900/20 flex items-center justify-center">
              <Pencil className="w-4 h-4 text-blue-600 dark:text-blue-400" />
            </div>
            <h2 className="text-base font-bold text-gray-900 dark:text-white">Modifier l&apos;utilisateur</h2>
          </div>
          <button onClick={onClose} className="w-8 h-8 flex items-center justify-center rounded-lg text-gray-400 hover:text-gray-600 hover:bg-gray-100 dark:hover:bg-gray-700 transition">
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
              <input type="text" name="contact" value={formik.values.contact} onChange={formik.handleChange} onBlur={formik.handleBlur} className={inputCls} />
              {formik.touched.contact && formik.errors.contact && <p className="text-red-500 text-xs mt-1">{formik.errors.contact}</p>}
            </div>

            <div>
              <label className={labelCls}>Rôle</label>
              <select name="type_user" value={formik.values.type_user} onChange={formik.handleChange} onBlur={formik.handleBlur} className={inputCls}>
                <option value="">Sélectionner un rôle</option>
                <option value="ADMIN">Administrateur</option>
                <option value="SUPERVISEUR_CAMPAGNE">Superviseur campagne</option>
                <option value="CONTROLEUR">Contrôleur</option>
                <option value="OPERATIONNEL">Opérationnel</option>
                <option value="EQUIPE">Équipe</option>
                <option value="COMPTABLE">Comptable</option>
              </select>
              {formik.touched.type_user && formik.errors.type_user && <p className="text-red-500 text-xs mt-1">{formik.errors.type_user}</p>}
            </div>
          </div>

          <div className="flex items-center justify-end gap-3 px-5 py-4 border-t border-gray-100 dark:border-gray-700 bg-gray-50/50 dark:bg-gray-800/50 shrink-0">
            <button type="button" onClick={onClose} className="px-4 h-9 rounded-lg text-sm font-medium text-gray-600 dark:text-gray-300 bg-white dark:bg-gray-700 border border-gray-200 dark:border-gray-600 hover:bg-gray-50 dark:hover:bg-gray-600 transition">
              Annuler
            </button>
            <button type="submit" disabled={formik.isSubmitting} className="px-5 h-9 bg-[#d61353] hover:bg-[#b01044] disabled:opacity-50 text-white text-sm font-semibold rounded-lg shadow-sm transition flex items-center gap-2">
              {formik.isSubmitting && <span className="w-4 h-4 border-2 border-white/40 border-t-white rounded-full animate-spin" />}
              {formik.isSubmitting ? "Modification..." : "Enregistrer"}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}
