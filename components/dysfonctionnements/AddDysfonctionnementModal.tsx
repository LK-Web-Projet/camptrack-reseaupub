"use client"

import { useState } from "react"
import { useFormik } from "formik"
import * as Yup from "yup"
import { X } from "lucide-react"
import { useAuth } from "@/app/context/AuthContext"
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
      date_occurrence: new Date().toISOString().split("T")[0],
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
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50">
      <div className="bg-white dark:bg-gray-900 rounded-2xl shadow-2xl w-full max-w-lg mx-4 max-h-[90vh] overflow-y-auto">
        <div className="flex items-center justify-between p-5 border-b dark:border-gray-700">
          <h2 className="text-lg font-bold text-[#d61353]">Signaler un dysfonctionnement</h2>
          <button onClick={onClose} className="p-1 rounded-lg hover:bg-gray-100 dark:hover:bg-gray-800 transition">
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={formik.handleSubmit} className="p-5 space-y-4">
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

          {/* Boutons */}
          <div className="flex justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-lg border border-gray-300 dark:border-gray-600 hover:bg-gray-50 dark:hover:bg-gray-800 transition text-sm"
            >
              Annuler
            </button>
            <Button
              type="submit"
              disabled={submitting}
              className="bg-[#d61353] hover:bg-[#b01044] text-white px-4 py-2 rounded-lg text-sm"
            >
              {submitting ? "Enregistrement..." : "Enregistrer"}
            </Button>
          </div>
        </form>
      </div>
    </div>
  )
}
