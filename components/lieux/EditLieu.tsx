"use client";

import { useState } from "react";
import { useFormik } from "formik";
import * as Yup from "yup";
import { X, Pencil } from "lucide-react";
import { useAuth } from "@/app/context/AuthContext";
import { toast } from "react-toastify";
import { LIEU_TYPES, LIEU_TYPE_VALUES } from "@/lib/constants/lieuTypes";

const TYPE_LIBRE = "__AUTRE__"

export type Lieu = { id_lieu: string; nom: string; ville: string; type?: string | null; created_at: string };
interface EditLieuProps { isOpen: boolean; onClose: () => void; lieu: Lieu | null; onLieuUpdated: () => void }

const inputCls = "w-full px-3 h-9 text-sm border border-gray-200 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-700 text-gray-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#d61353]/30 focus:border-[#d61353] transition"
const labelCls = "block text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wider mb-1"

export default function EditLieu({ isOpen, onClose, lieu, onLieuUpdated }: EditLieuProps) {
  const { apiClient } = useAuth();
  // true si le lieu chargé a un type qui ne correspond à aucun preset connu (saisi librement
  // auparavant). Calculé une fois à l'initialisation : ce composant n'est monté par le parent que
  // pendant l'édition (voir lieuToEdit && <EditLieuModal .../> dans LieuTable.tsx), donc chaque édition
  // est un montage frais — pas besoin d'effet pour le resynchroniser.
  const [typeLibre, setTypeLibre] = useState(() => !!lieu?.type && !(LIEU_TYPE_VALUES as readonly string[]).includes(lieu.type));
  const formik = useFormik({
    enableReinitialize: true,
    initialValues: { nom: lieu?.nom || "", ville: lieu?.ville || "", type: lieu?.type || "" },
    validationSchema: Yup.object({ nom: Yup.string().required("Nom requis"), ville: Yup.string().required("Ville requise"), type: Yup.string().optional() }),
    onSubmit: async (values, { setSubmitting }) => {
      if (!lieu) return;
      try {
        const res = await apiClient(`/api/lieux/${lieu.id_lieu}`, { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify(values) });
        if (!res.ok) throw new Error("Erreur lors de la modification");
        toast.success("Lieu modifié avec succès");
        onLieuUpdated(); onClose();
      } catch { toast.error("Erreur lors de la modification du lieu"); }
      finally { setSubmitting(false); }
    },
  });

  if (!isOpen || !lieu) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 max-sm:items-end max-sm:p-0">
      <div className="fixed inset-0 bg-black/50 backdrop-blur-sm" onClick={onClose} />
      <div className="relative z-10 w-full max-w-sm bg-white dark:bg-gray-800 rounded-2xl shadow-2xl overflow-hidden max-sm:w-full max-sm:rounded-b-none max-sm:max-h-[92dvh] max-sm:overflow-y-auto max-sm:border-b-[length:env(safe-area-inset-bottom)] max-sm:border-b-transparent max-sm:animate-in max-sm:slide-in-from-bottom max-sm:duration-200">
        <div className="flex items-center justify-between px-5 py-4 border-b border-gray-100 dark:border-gray-700">
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 rounded-xl bg-blue-50 dark:bg-blue-900/20 flex items-center justify-center">
              <Pencil className="w-4 h-4 text-blue-600 dark:text-blue-400" />
            </div>
            <h2 className="text-base font-bold text-gray-900 dark:text-white">Modifier le lieu</h2>
          </div>
          <button onClick={onClose} className="w-8 h-8 flex items-center justify-center rounded-lg text-gray-400 hover:bg-gray-100 dark:hover:bg-gray-700 transition max-sm:min-w-11 max-sm:min-h-11 max-sm:inline-flex max-sm:items-center max-sm:justify-center"><X className="w-4 h-4" /></button>
        </div>
        <form onSubmit={formik.handleSubmit}>
          <div className="px-5 py-5 space-y-4">
            <div>
              <label className={labelCls}>Nom *</label>
              <input type="text" name="nom" value={formik.values.nom} onChange={formik.handleChange} onBlur={formik.handleBlur} className={inputCls} />
              {formik.touched.nom && formik.errors.nom && <p className="text-red-500 text-xs mt-1">{formik.errors.nom}</p>}
            </div>
            <div>
              <label className={labelCls}>Ville *</label>
              <input type="text" name="ville" value={formik.values.ville} onChange={formik.handleChange} onBlur={formik.handleBlur} className={inputCls} />
              {formik.touched.ville && formik.errors.ville && <p className="text-red-500 text-xs mt-1">{formik.errors.ville}</p>}
            </div>
            <div>
              <label className={labelCls}>Type</label>
              <select
                value={typeLibre ? TYPE_LIBRE : formik.values.type}
                onChange={(e) => {
                  const v = e.target.value;
                  if (v === TYPE_LIBRE) { setTypeLibre(true); formik.setFieldValue("type", ""); }
                  else { setTypeLibre(false); formik.setFieldValue("type", v); }
                }}
                onBlur={formik.handleBlur}
                className={inputCls}
              >
                <option value="">Aucun</option>
                {LIEU_TYPES.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
                <option value={TYPE_LIBRE}>Autre (préciser)</option>
              </select>
              {typeLibre && (
                <input type="text" placeholder="Précisez le type" value={formik.values.type}
                  onChange={(e) => formik.setFieldValue("type", e.target.value)} className={`${inputCls} mt-2`} />
              )}
            </div>
          </div>
          <div className="flex items-center justify-end gap-3 px-5 py-4 border-t border-gray-100 dark:border-gray-700 bg-gray-50/50 dark:bg-gray-800/50">
            <button type="button" onClick={onClose} className="px-4 h-9 rounded-lg text-sm font-medium text-gray-600 dark:text-gray-300 bg-white dark:bg-gray-700 border border-gray-200 dark:border-gray-600 hover:bg-gray-50 transition max-sm:h-11 max-sm:flex-1">Annuler</button>
            <button type="submit" disabled={formik.isSubmitting} className="px-5 h-9 bg-[#d61353] hover:bg-[#b01044] disabled:opacity-50 text-white text-sm font-semibold rounded-lg shadow-sm transition flex items-center gap-2 max-sm:h-11 max-sm:flex-1">
              {formik.isSubmitting && <span className="w-4 h-4 border-2 border-white/40 border-t-white rounded-full animate-spin" />}
              {formik.isSubmitting ? "Modification..." : "Enregistrer"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
