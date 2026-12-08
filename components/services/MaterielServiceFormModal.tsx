"use client";

import { useFormik } from "formik";
import * as Yup from "yup";
import { X, Wrench } from "lucide-react";
import { useAuth } from "@/app/context/AuthContext";
import { toast } from "react-toastify";

export type MaterielService = {
  id_materiel_service: string;
  nom_materiel: string;
  montant_penalite: number;
  ordre: number;
  actif: boolean;
};

interface MaterielServiceFormModalProps {
  isOpen: boolean;
  onClose: () => void;
  idService: string;
  materiel: MaterielService | null; // null = création
  onSaved: () => void;
}

const inputCls = "w-full px-3 h-9 text-sm border border-gray-200 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-700 text-gray-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#d61353]/30 focus:border-[#d61353] transition"
const labelCls = "block text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wider mb-1"

export default function MaterielServiceFormModal({ isOpen, onClose, idService, materiel, onSaved }: MaterielServiceFormModalProps) {
  const { apiClient } = useAuth();
  const isEdit = !!materiel;

  const formik = useFormik({
    enableReinitialize: true,
    initialValues: {
      nom_materiel: materiel?.nom_materiel || "",
      montant_penalite: materiel?.montant_penalite ?? 0,
      ordre: materiel?.ordre ?? 0,
      actif: materiel?.actif ?? true,
    },
    validationSchema: Yup.object({
      nom_materiel: Yup.string().trim().min(2, "Trop court").required("Nom du matériel obligatoire"),
      montant_penalite: Yup.number().min(0, "Ne peut pas être négatif").required("Montant obligatoire"),
      ordre: Yup.number().min(0).optional(),
    }),
    onSubmit: async (values, { setSubmitting }) => {
      try {
        const payload: Record<string, unknown> = {
          nom_materiel: values.nom_materiel.trim(),
          montant_penalite: Number(values.montant_penalite) || 0,
          ordre: Number(values.ordre) || 0,
        };
        if (isEdit) payload.actif = values.actif;

        const url = isEdit
          ? `/api/services/${idService}/materiels-service/${materiel!.id_materiel_service}`
          : `/api/services/${idService}/materiels-service`;
        const res = await apiClient(url, {
          method: isEdit ? "PATCH" : "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        });
        if (!res.ok) { const e = await res.json().catch(() => ({})); throw new Error(e.message || "Erreur"); }

        toast.success(isEdit ? "Matériel modifié avec succès" : "Matériel ajouté avec succès");
        onSaved();
        onClose();
      } catch (err) {
        toast.error(err instanceof Error ? err.message : "Erreur lors de l'enregistrement");
      } finally {
        setSubmitting(false);
      }
    },
  });

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 max-sm:items-end max-sm:p-0">
      <div className="fixed inset-0 bg-black/50 backdrop-blur-sm" onClick={onClose} />
      <div className="relative z-10 w-full max-w-md bg-white dark:bg-gray-800 rounded-2xl shadow-2xl overflow-hidden max-h-[90vh] overflow-y-auto max-sm:w-full max-sm:mx-0 max-sm:rounded-b-none max-sm:max-h-[92dvh] max-sm:border-b-[length:env(safe-area-inset-bottom)] max-sm:border-b-transparent max-sm:animate-in max-sm:slide-in-from-bottom max-sm:duration-200">
        <div className="flex items-center justify-between px-5 py-4 border-b border-gray-100 dark:border-gray-700">
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 rounded-xl bg-[#d61353]/10 flex items-center justify-center">
              <Wrench className="w-4 h-4 text-[#d61353]" />
            </div>
            <h2 className="text-base font-bold text-gray-900 dark:text-white">
              {isEdit ? "Modifier le matériel" : "Ajouter un matériel à vérifier"}
            </h2>
          </div>
          <button onClick={onClose} className="w-8 h-8 flex items-center justify-center rounded-lg text-gray-400 hover:bg-gray-100 dark:hover:bg-gray-700 transition max-sm:min-w-11 max-sm:min-h-11 max-sm:inline-flex max-sm:items-center max-sm:justify-center">
            <X className="w-4 h-4" />
          </button>
        </div>
        <form onSubmit={formik.handleSubmit}>
          <div className="px-5 py-5 space-y-4">
            <div>
              <label className={labelCls}>Nom du matériel *</label>
              <input type="text" name="nom_materiel" placeholder="Ex: Panneau, Support, Éclairage"
                value={formik.values.nom_materiel} onChange={formik.handleChange} onBlur={formik.handleBlur} className={inputCls} />
              {formik.touched.nom_materiel && formik.errors.nom_materiel && <p className="text-red-500 text-xs mt-1">{formik.errors.nom_materiel}</p>}
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className={labelCls}>Pénalité si dégradé (XOF) *</label>
                <input type="number" inputMode="numeric" name="montant_penalite" min={0} value={formik.values.montant_penalite}
                  onChange={formik.handleChange} onBlur={formik.handleBlur} className={inputCls} />
                {formik.touched.montant_penalite && formik.errors.montant_penalite && <p className="text-red-500 text-xs mt-1">{formik.errors.montant_penalite}</p>}
              </div>
              <div>
                <label className={labelCls}>Ordre d&apos;affichage</label>
                <input type="number" inputMode="numeric" name="ordre" min={0} value={formik.values.ordre} onChange={formik.handleChange} className={inputCls} />
              </div>
            </div>
            <p className="text-xs text-gray-400 -mt-2">
              Appliquée automatiquement quand ce matériel est constaté en état MAUVAIS lors d&apos;une vérification.
            </p>

            {isEdit && (
              <label className="flex items-center gap-2 text-sm text-gray-700 dark:text-gray-300">
                <input type="checkbox" name="actif" checked={formik.values.actif} onChange={formik.handleChange}
                  className="w-4 h-4 rounded border-gray-300 text-[#d61353] focus:ring-[#d61353]/30" />
                Matériel actif (visible dans la checklist de vérification)
              </label>
            )}
          </div>
          <div className="sticky bottom-0 z-10 flex items-center justify-end gap-3 px-5 py-4 border-t border-gray-100 dark:border-gray-700 bg-gray-50 dark:bg-gray-800">
            <button type="button" onClick={onClose} className="px-4 h-9 rounded-lg text-sm font-medium text-gray-600 dark:text-gray-300 bg-white dark:bg-gray-700 border border-gray-200 dark:border-gray-600 hover:bg-gray-50 transition max-sm:h-11 max-sm:flex-1">Annuler</button>
            <button type="submit" disabled={formik.isSubmitting} className="px-5 h-9 bg-[#d61353] hover:bg-[#b01044] disabled:opacity-50 text-white text-sm font-semibold rounded-lg shadow-sm transition flex items-center gap-2 max-sm:h-11 max-sm:flex-1">
              {formik.isSubmitting && <span className="w-4 h-4 border-2 border-white/40 border-t-white rounded-full animate-spin" />}
              {formik.isSubmitting ? "Enregistrement..." : "Enregistrer"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
