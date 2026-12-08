"use client";

import { useFormik } from "formik";
import * as Yup from "yup";
import { X, UserPlus } from "lucide-react";
import { useAuth } from "@/app/context/AuthContext";
import { toast } from "react-toastify";

export type Client = {
  id_client: string; nom: string; prenom: string; entreprise?: string | null;
  domaine_entreprise?: string | null; adresse?: string | null; contact?: string | null;
  fonction_contact?: string | null; commentaire?: string | null; mail?: string | null;
  type_client?: string | null; created_at: string; updated_at?: string | null;
};

interface AddClientProps {
  isOpen: boolean; onClose: () => void; onAddClient?: (client: Client) => void;
}

const inputCls = "w-full px-3 h-9 text-sm border border-gray-200 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-700 text-gray-900 dark:text-white placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-[#d61353]/30 focus:border-[#d61353] transition"
const labelCls = "block text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wider mb-1"

export default function AddClientModal({ isOpen, onClose, onAddClient }: AddClientProps) {
  const { apiClient } = useAuth();

  const formik = useFormik({
    initialValues: {
      nom: "", prenom: "", entreprise: "", domaine_entreprise: "",
      adresse: "", contact: "", fonction_contact: "", commentaire: "", mail: "", type_client: "EXTERNE",
    },
    validationSchema: Yup.object({
      entreprise: Yup.string().required("Entreprise requise"),
      mail: Yup.string().email("Email invalide").nullable(),
      type_client: Yup.string().required("Type requis"),
    }),
    onSubmit: async (values, { resetForm }) => {
      try {
        const res = await apiClient("/api/clients", {
          method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(values),
        });
        if (!res.ok) { const e = await res.json().catch(() => ({})); throw new Error(e.message || "Erreur lors de l'ajout"); }
        const created: Client = await res.json();
        toast.success("Client ajouté avec succès");
        if (onAddClient) onAddClient(created);
        resetForm(); onClose();
      } catch (err) { toast.error(err instanceof Error ? err.message : "Erreur lors de l'ajout du client"); }
    },
  });

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 max-sm:items-end max-sm:p-0">
      <div className="fixed inset-0 bg-black/50 backdrop-blur-sm" onClick={onClose} />
      <div className="relative z-10 w-full max-w-lg bg-white dark:bg-gray-800 rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[90vh] max-sm:w-full max-sm:rounded-b-none max-sm:max-h-[92dvh] max-sm:border-b-[length:env(safe-area-inset-bottom)] max-sm:border-b-transparent max-sm:animate-in max-sm:slide-in-from-bottom max-sm:duration-200">

        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-gray-100 dark:border-gray-700 shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 rounded-xl bg-[#d61353]/10 flex items-center justify-center">
              <UserPlus className="w-4 h-4 text-[#d61353]" />
            </div>
            <h2 className="text-base font-bold text-gray-900 dark:text-white">Ajouter un client</h2>
          </div>
          <button onClick={onClose} className="w-8 h-8 flex items-center justify-center rounded-lg text-gray-400 hover:text-gray-600 hover:bg-gray-100 dark:hover:bg-gray-700 transition max-sm:min-w-11 max-sm:min-h-11 max-sm:inline-flex max-sm:items-center max-sm:justify-center">
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <form onSubmit={formik.handleSubmit} className="flex flex-col flex-1 overflow-hidden">
          <div className="flex-1 overflow-y-auto px-5 py-5 space-y-4">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className={labelCls}>Nom</label>
                <input type="text" name="nom" value={formik.values.nom} onChange={formik.handleChange} className={inputCls} />
              </div>
              <div>
                <label className={labelCls}>Prénom</label>
                <input type="text" name="prenom" value={formik.values.prenom} onChange={formik.handleChange} className={inputCls} />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className={labelCls}>Entreprise *</label>
                <input type="text" name="entreprise" value={formik.values.entreprise} onChange={formik.handleChange} onBlur={formik.handleBlur} className={inputCls} />
                {formik.touched.entreprise && formik.errors.entreprise && <p className="text-red-500 text-xs mt-1">{formik.errors.entreprise}</p>}
              </div>
              <div>
                <label className={labelCls}>Domaine</label>
                <input type="text" name="domaine_entreprise" value={formik.values.domaine_entreprise} onChange={formik.handleChange} className={inputCls} />
              </div>
            </div>

            <div>
              <label className={labelCls}>Adresse</label>
              <input type="text" name="adresse" value={formik.values.adresse} onChange={formik.handleChange} className={inputCls} />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className={labelCls}>Email</label>
                <input type="email" name="mail" value={formik.values.mail} onChange={formik.handleChange} onBlur={formik.handleBlur} className={inputCls} />
                {formik.touched.mail && formik.errors.mail && <p className="text-red-500 text-xs mt-1">{formik.errors.mail}</p>}
              </div>
              <div>
                <label className={labelCls}>Contact</label>
                <input type="tel" inputMode="tel" name="contact" value={formik.values.contact} onChange={formik.handleChange} className={inputCls} />
              </div>
            </div>

            <div>
              <label className={labelCls}>Fonction du contact</label>
              <input type="text" name="fonction_contact" value={formik.values.fonction_contact} onChange={formik.handleChange} className={inputCls} />
            </div>

            <div>
              <label className={labelCls}>Commentaire</label>
              <textarea name="commentaire" value={formik.values.commentaire} onChange={formik.handleChange} rows={2} className={`${inputCls} h-auto py-2 resize-none`} />
            </div>

            <div>
              <label className={labelCls}>Type</label>
              <select name="type_client" value={formik.values.type_client} onChange={formik.handleChange} className={inputCls}>
                <option value="EXTERNE">EXTERNE</option>
                <option value="INTERNE">INTERNE</option>
              </select>
            </div>
          </div>

          {/* Footer */}
          <div className="flex items-center justify-end gap-3 px-5 py-4 border-t border-gray-100 dark:border-gray-700 bg-gray-50/50 dark:bg-gray-800/50 shrink-0">
            <button type="button" onClick={onClose} className="px-4 h-9 rounded-lg text-sm font-medium text-gray-600 dark:text-gray-300 bg-white dark:bg-gray-700 border border-gray-200 dark:border-gray-600 hover:bg-gray-50 dark:hover:bg-gray-600 transition max-sm:h-11 max-sm:flex-1">
              Annuler
            </button>
            <button type="submit" disabled={formik.isSubmitting} className="px-5 h-9 bg-[#d61353] hover:bg-[#b01044] disabled:opacity-50 text-white text-sm font-semibold rounded-lg shadow-sm transition flex items-center gap-2 max-sm:h-11 max-sm:flex-1">
              {formik.isSubmitting && <span className="w-4 h-4 border-2 border-white/40 border-t-white rounded-full animate-spin" />}
              {formik.isSubmitting ? "Ajout..." : "Ajouter"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
