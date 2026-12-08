"use client";

import { useFormik } from "formik";
import * as Yup from "yup";
import { X, Pencil } from "lucide-react";
import { useAuth } from "@/app/context/AuthContext";
import { toast } from "react-toastify";
import type { ConfigurationPaiement } from "./AddConfigurationPaiement";

interface EditConfigurationPaiementProps {
  isOpen: boolean;
  onClose: () => void;
  configuration: ConfigurationPaiement | null;
  onSaved: () => void;
}

const inputCls = "w-full px-3 h-9 text-sm border border-gray-200 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-700 text-gray-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#d61353]/30 focus:border-[#d61353] transition";
const labelCls = "block text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wider mb-1";

export default function EditConfigurationPaiement({ isOpen, onClose, configuration, onSaved }: EditConfigurationPaiementProps) {
  const { apiClient } = useAuth();

  const formik = useFormik({
    enableReinitialize: true,
    initialValues: {
      montant_base: configuration ? String(configuration.montant_base) : "",
      montant_penalite: configuration ? String(configuration.montant_penalite) : "0",
      montant_desinstallation: configuration ? String(configuration.montant_desinstallation) : "0",
    },
    validationSchema: Yup.object({
      montant_base: Yup.number().min(0, "Doit être positif").required("Montant de base obligatoire"),
      montant_penalite: Yup.number().min(0, "Doit être positif"),
      montant_desinstallation: Yup.number().min(0, "Doit être positif"),
    }),
    onSubmit: async (values, { setSubmitting }) => {
      if (!configuration) return;
      try {
        const res = await apiClient(`/api/configurations-paiement/${configuration.id_configuration}`, {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            montant_base: Number(values.montant_base),
            montant_penalite: Number(values.montant_penalite || 0),
            montant_desinstallation: Number(values.montant_desinstallation || 0),
          }),
        });
        if (!res.ok) {
          const e = await res.json().catch(() => ({}));
          throw new Error(e.error || "Erreur lors de la modification");
        }
        toast.success("Configuration modifiée avec succès");
        onSaved();
        onClose();
      } catch (err) {
        toast.error(err instanceof Error ? err.message : "Erreur lors de la modification");
      } finally {
        setSubmitting(false);
      }
    },
  });

  if (!isOpen || !configuration) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 max-sm:items-end max-sm:p-0">
      <div className="fixed inset-0 bg-black/50 backdrop-blur-sm" onClick={onClose} />
      <div className="relative z-10 w-full max-w-sm bg-white dark:bg-gray-800 rounded-2xl shadow-2xl overflow-hidden max-sm:w-full max-sm:rounded-b-none max-sm:max-h-[92dvh] max-sm:overflow-y-auto max-sm:border-b-[length:env(safe-area-inset-bottom)] max-sm:border-b-transparent max-sm:animate-in max-sm:slide-in-from-bottom max-sm:duration-200">
        <div className="flex items-center justify-between px-5 py-4 border-b border-gray-100 dark:border-gray-700">
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 rounded-xl bg-blue-50 dark:bg-blue-900/20 flex items-center justify-center">
              <Pencil className="w-4 h-4 text-blue-600 dark:text-blue-400" />
            </div>
            <h2 className="text-base font-bold text-gray-900 dark:text-white">Modifier la configuration</h2>
          </div>
          <button onClick={onClose} className="w-8 h-8 flex items-center justify-center rounded-lg text-gray-400 hover:bg-gray-100 dark:hover:bg-gray-700 transition max-sm:min-w-11 max-sm:min-h-11 max-sm:inline-flex max-sm:items-center max-sm:justify-center"><X className="w-4 h-4" /></button>
        </div>
        <form onSubmit={formik.handleSubmit}>
          <div className="px-5 py-5 space-y-4">
            <div>
              <label className={labelCls}>Service</label>
              <input type="text" disabled value={configuration.service.nom} className={`${inputCls} opacity-70 cursor-not-allowed`} />
            </div>
            <div>
              <label className={labelCls}>Type de client</label>
              <input type="text" disabled value={configuration.type_client} className={`${inputCls} opacity-70 cursor-not-allowed`} />
            </div>
            <div>
              <label className={labelCls}>Montant de base (FCFA) *</label>
              <input type="number" inputMode="numeric" min={0} name="montant_base" value={formik.values.montant_base} onChange={formik.handleChange} onBlur={formik.handleBlur} className={inputCls} />
              {formik.touched.montant_base && formik.errors.montant_base && <p className="text-red-500 text-xs mt-1">{formik.errors.montant_base}</p>}
            </div>
            <div>
              <label className={labelCls}>Montant de pénalité (FCFA)</label>
              <input type="number" inputMode="numeric" min={0} name="montant_penalite" value={formik.values.montant_penalite} onChange={formik.handleChange} onBlur={formik.handleBlur} className={inputCls} />
              {formik.touched.montant_penalite && formik.errors.montant_penalite && <p className="text-red-500 text-xs mt-1">{formik.errors.montant_penalite}</p>}
            </div>
            <div>
              <label className={labelCls}>Montant de désinstallation (FCFA)</label>
              <input type="number" inputMode="numeric" min={0} name="montant_desinstallation" value={formik.values.montant_desinstallation} onChange={formik.handleChange} onBlur={formik.handleBlur} className={inputCls} />
              {formik.touched.montant_desinstallation && formik.errors.montant_desinstallation && <p className="text-red-500 text-xs mt-1">{formik.errors.montant_desinstallation}</p>}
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
