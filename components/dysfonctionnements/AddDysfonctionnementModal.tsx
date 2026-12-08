"use client"

import { useState } from "react"
import { useFormik } from "formik"
import * as Yup from "yup"
import { X } from "lucide-react"
import { useAuth } from "@/app/context/AuthContext"
import { jourBenin } from "@/lib/utils/dateHeureBenin"
import { toast } from "react-toastify"
import { Button } from "@/components/ui/button"

interface Service {
  id_service: string
  nom: string
}

interface Props {
  isOpen: boolean
  services: Service[]
  onClose: () => void
  onSuccess: () => void
}

const validationSchema = Yup.object({
  titre: Yup.string().min(3, "Minimum 3 caractères").required("Le titre est requis"),
  description: Yup.string().min(10, "Minimum 10 caractères").required("La description est requise"),
  id_service: Yup.string().nullable(),
  statut: Yup.string().oneOf(["OUVERT", "EN_COURS", "RESOLU"]).required(),
  priorite: Yup.string().oneOf(["FAIBLE", "MOYENNE", "ELEVEE", "CRITIQUE"]).required(),
  solution: Yup.string().nullable(),
  date_occurrence: Yup.string().required("La date est requise"),
})

export default function AddDysfonctionnementModal({ isOpen, services, onClose, onSuccess }: Props) {
  const { apiClient } = useAuth()
  const [submitting, setSubmitting] = useState(false)

  const formik = useFormik({
    initialValues: {
      titre: "",
      description: "",
      id_service: "",
      statut: "OUVERT",
      priorite: "MOYENNE",
      solution: "",
      date_occurrence: jourBenin(),
    },
    validationSchema,
    onSubmit: async (values, { resetForm }) => {
      setSubmitting(true)
      try {
        const res = await apiClient("/api/dysfonctionnements", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            ...values,
            id_service: values.id_service || null,
            solution: values.solution || null,
          }),
        })
        if (!res.ok) {
          const data = await res.json()
          throw new Error(data.error || "Erreur lors de la création")
        }
        toast.success("Dysfonctionnement enregistré avec succès")
        resetForm()
        onSuccess()
      } catch (err: unknown) {
        toast.error(err instanceof Error ? err.message : "Erreur lors de la création")
      } finally {
        setSubmitting(false)
      }
    },
  })

  if (!isOpen) return null

  const inputClass = (field: string) =>
    `w-full px-3 py-2 border rounded-lg bg-white dark:bg-gray-700 text-gray-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#d61353] ${
      formik.touched[field as keyof typeof formik.touched] && formik.errors[field as keyof typeof formik.errors]
        ? "border-red-500"
        : "border-gray-300 dark:border-gray-600"
    }`

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 max-sm:items-end max-sm:p-0">
      <div className="fixed inset-0 bg-black/50 backdrop-blur-sm" onClick={onClose} />
      <div className="relative z-10 bg-white dark:bg-gray-800 rounded-2xl shadow-2xl w-full max-w-lg flex flex-col max-h-[90vh] overflow-hidden max-sm:w-full max-sm:rounded-b-none max-sm:max-h-[92dvh] max-sm:border-b-[length:env(safe-area-inset-bottom)] max-sm:border-b-transparent max-sm:animate-in max-sm:slide-in-from-bottom max-sm:duration-200">
        <div className="flex items-center justify-between px-5 py-4 border-b border-gray-100 dark:border-gray-700 shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 rounded-xl bg-amber-50 dark:bg-amber-900/20 flex items-center justify-center">
              <X className="w-4 h-4 text-amber-500 rotate-45" />
            </div>
            <h2 className="text-base font-bold text-gray-900 dark:text-white">Signaler un dysfonctionnement</h2>
          </div>
          <button onClick={onClose} className="w-8 h-8 flex items-center justify-center rounded-lg text-gray-400 hover:bg-gray-100 dark:hover:bg-gray-700 transition max-sm:min-w-11 max-sm:min-h-11 max-sm:inline-flex max-sm:items-center max-sm:justify-center">
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={formik.handleSubmit} className="flex flex-col flex-1 overflow-hidden">
        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          {/* Titre */}
          <div>
            <label className="block text-sm font-medium mb-1">Titre *</label>
            <input
              {...formik.getFieldProps("titre")}
              className={inputClass("titre")}
              placeholder="Ex: Panne GPS sur les véhicules de service"
            />
            {formik.touched.titre && formik.errors.titre && (
              <p className="text-xs text-red-500 mt-1">{formik.errors.titre}</p>
            )}
          </div>

          {/* Description */}
          <div>
            <label className="block text-sm font-medium mb-1">Description du problème *</label>
            <textarea
              {...formik.getFieldProps("description")}
              rows={3}
              className={inputClass("description")}
              placeholder="Décrivez le problème rencontré en détail..."
            />
            {formik.touched.description && formik.errors.description && (
              <p className="text-xs text-red-500 mt-1">{formik.errors.description}</p>
            )}
          </div>

          {/* Service + Date */}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-sm font-medium mb-1">Service concerné</label>
              <select {...formik.getFieldProps("id_service")} className={inputClass("id_service")}>
                <option value="">-- Aucun --</option>
                {services.map((s) => (
                  <option key={s.id_service} value={s.id_service}>{s.nom}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium mb-1">Date d&apos;occurrence *</label>
              <input
                type="date"
                {...formik.getFieldProps("date_occurrence")}
                className={inputClass("date_occurrence")}
              />
              {formik.touched.date_occurrence && formik.errors.date_occurrence && (
                <p className="text-xs text-red-500 mt-1">{formik.errors.date_occurrence}</p>
              )}
            </div>
          </div>

          {/* Statut + Priorité */}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-sm font-medium mb-1">Statut</label>
              <select {...formik.getFieldProps("statut")} className={inputClass("statut")}>
                <option value="OUVERT">Ouvert</option>
                <option value="EN_COURS">En cours</option>
                <option value="RESOLU">Résolu</option>
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium mb-1">Priorité</label>
              <select {...formik.getFieldProps("priorite")} className={inputClass("priorite")}>
                <option value="FAIBLE">Faible</option>
                <option value="MOYENNE">Moyenne</option>
                <option value="ELEVEE">Élevée</option>
                <option value="CRITIQUE">Critique</option>
              </select>
            </div>
          </div>

          {/* Solution */}
          <div>
            <label className="block text-sm font-medium mb-1">Solution apportée (optionnel)</label>
            <textarea
              {...formik.getFieldProps("solution")}
              rows={3}
              className={inputClass("solution")}
              placeholder="Si vous avez déjà une solution, renseignez-la ici..."
            />
          </div>

        </div>
          <div className="flex items-center justify-end gap-3 px-5 py-4 border-t border-gray-100 dark:border-gray-700 bg-gray-50/50 dark:bg-gray-800/50 shrink-0">
            <button type="button" onClick={onClose} className="px-4 h-9 rounded-lg text-sm font-medium text-gray-600 dark:text-gray-300 bg-white dark:bg-gray-700 border border-gray-200 dark:border-gray-600 hover:bg-gray-50 transition max-sm:h-11 max-sm:flex-1">
              Annuler
            </button>
            <button type="submit" disabled={submitting} className="px-5 h-9 bg-[#d61353] hover:bg-[#b01044] disabled:opacity-50 text-white text-sm font-semibold rounded-lg shadow-sm transition flex items-center gap-2 max-sm:h-11 max-sm:flex-1">
              {submitting && <span className="w-4 h-4 border-2 border-white/40 border-t-white rounded-full animate-spin" />}
              {submitting ? "Enregistrement..." : "Enregistrer"}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}
