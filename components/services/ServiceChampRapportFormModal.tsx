"use client";

import { useFormik } from "formik";
import * as Yup from "yup";
import { X, ListPlus } from "lucide-react";
import { useAuth } from "@/app/context/AuthContext";
import { toast } from "react-toastify";

export type TypeChampRapport = "NOMBRE" | "TEXTE" | "HEURE" | "BOOLEEN" | "LISTE_CHOIX";
export type ModeAgregation = "SOMME" | "MOYENNE" | "MAX" | "DERNIERE_VALEUR" | "LISTE";

export type ServiceChampRapport = {
  id_champ_rapport: string;
  cle: string;
  label: string;
  type_champ: TypeChampRapport;
  unite: string | null;
  obligatoire: boolean;
  ordre: number;
  options: string[] | null;
  agregation: ModeAgregation | null;
  actif: boolean;
};

interface ServiceChampRapportFormModalProps {
  isOpen: boolean;
  onClose: () => void;
  idService: string;
  champ: ServiceChampRapport | null; // null = création
  onSaved: () => void;
}

const inputCls = "w-full px-3 h-9 text-sm border border-gray-200 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-700 text-gray-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#d61353]/30 focus:border-[#d61353] transition"
const labelCls = "block text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wider mb-1"

const TYPE_OPTIONS: Array<{ value: TypeChampRapport; label: string }> = [
  { value: "NOMBRE", label: "Nombre" },
  { value: "TEXTE", label: "Texte" },
  { value: "HEURE", label: "Heure (HH:mm)" },
  { value: "BOOLEEN", label: "Oui / Non" },
  { value: "LISTE_CHOIX", label: "Liste de choix" },
]

const AGREGATION_OPTIONS: Array<{ value: ModeAgregation | ""; label: string }> = [
  { value: "", label: "Aucune (non totalisé dans le rapport final)" },
  { value: "SOMME", label: "Somme" },
  { value: "MOYENNE", label: "Moyenne" },
  { value: "MAX", label: "Maximum" },
  { value: "DERNIERE_VALEUR", label: "Dernière valeur" },
  { value: "LISTE", label: "Liste chronologique" },
]

function slugify(label: string): string {
  return label
    .toLowerCase()
    .normalize("NFD").replace(/[̀-ͯ]/g, "") // accents
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "")
    .slice(0, 60)
}

export default function ServiceChampRapportFormModal({ isOpen, onClose, idService, champ, onSaved }: ServiceChampRapportFormModalProps) {
  const { apiClient } = useAuth();
  const isEdit = !!champ;

  const formik = useFormik({
    enableReinitialize: true,
    initialValues: {
      label: champ?.label || "",
      cle: champ?.cle || "",
      type_champ: champ?.type_champ || ("NOMBRE" as TypeChampRapport),
      unite: champ?.unite || "",
      obligatoire: champ?.obligatoire ?? false,
      ordre: champ?.ordre ?? 0,
      options: champ?.options?.join(", ") || "",
      agregation: champ?.agregation || ("" as ModeAgregation | ""),
      actif: champ?.actif ?? true,
    },
    validationSchema: Yup.object({
      label: Yup.string().trim().min(2, "Trop court").required("Libellé obligatoire"),
      cle: Yup.string().trim().matches(/^[a-z][a-z0-9_]*$/, "Minuscules, chiffres et underscores uniquement").min(2, "Trop court").required("Clé obligatoire"),
      type_champ: Yup.string().required(),
      unite: Yup.string().optional(),
      ordre: Yup.number().min(0).optional(),
      options: Yup.string().when("type_champ", {
        is: "LISTE_CHOIX",
        then: (s) => s.required("Indiquez au moins une option, séparée par des virgules"),
      }),
    }),
    onSubmit: async (values, { setSubmitting }) => {
      try {
        const options = values.type_champ === "LISTE_CHOIX"
          ? values.options.split(",").map((o) => o.trim()).filter(Boolean)
          : undefined;

        const payload: Record<string, unknown> = {
          label: values.label.trim(),
          unite: values.unite.trim() || null,
          obligatoire: values.obligatoire,
          ordre: Number(values.ordre) || 0,
          agregation: values.agregation || null,
          ...(options !== undefined ? { options } : {}),
        };
        if (!isEdit) {
          payload.cle = values.cle.trim();
          payload.type_champ = values.type_champ;
        }

        const url = isEdit
          ? `/api/services/${idService}/champs-rapport/${champ!.id_champ_rapport}`
          : `/api/services/${idService}/champs-rapport`;
        const res = await apiClient(url, {
          method: isEdit ? "PATCH" : "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        });
        if (!res.ok) { const e = await res.json().catch(() => ({})); throw new Error(e.message || "Erreur"); }

        toast.success(isEdit ? "Champ modifié avec succès" : "Champ ajouté avec succès");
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

  const handleLabelChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    formik.setFieldValue("label", e.target.value);
    if (!isEdit && !formik.touched.cle) {
      formik.setFieldValue("cle", slugify(e.target.value));
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 max-sm:items-end max-sm:p-0">
      <div className="fixed inset-0 bg-black/50 backdrop-blur-sm" onClick={onClose} />
      <div className="relative z-10 w-full max-w-md bg-white dark:bg-gray-800 rounded-2xl shadow-2xl overflow-hidden max-h-[90vh] overflow-y-auto max-sm:w-full max-sm:mx-0 max-sm:rounded-b-none max-sm:max-h-[92dvh] max-sm:border-b-[length:env(safe-area-inset-bottom)] max-sm:border-b-transparent max-sm:animate-in max-sm:slide-in-from-bottom max-sm:duration-200">
        <div className="flex items-center justify-between px-5 py-4 border-b border-gray-100 dark:border-gray-700">
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 rounded-xl bg-[#d61353]/10 flex items-center justify-center">
              <ListPlus className="w-4 h-4 text-[#d61353]" />
            </div>
            <h2 className="text-base font-bold text-gray-900 dark:text-white">
              {isEdit ? "Modifier le champ" : "Ajouter un champ de rapport"}
            </h2>
          </div>
          <button onClick={onClose} className="w-8 h-8 flex items-center justify-center rounded-lg text-gray-400 hover:bg-gray-100 dark:hover:bg-gray-700 transition max-sm:min-w-11 max-sm:min-h-11 max-sm:inline-flex max-sm:items-center max-sm:justify-center">
            <X className="w-4 h-4" />
          </button>
        </div>
        <form onSubmit={formik.handleSubmit}>
          <div className="px-5 py-5 space-y-4">
            <div>
              <label className={labelCls}>Libellé *</label>
              <input type="text" name="label" placeholder="Ex: Nombre de vélos déployés"
                value={formik.values.label} onChange={handleLabelChange} onBlur={formik.handleBlur} className={inputCls} />
              {formik.touched.label && formik.errors.label && <p className="text-red-500 text-xs mt-1">{formik.errors.label}</p>}
            </div>

            <div>
              <label className={labelCls}>Clé technique *</label>
              <input type="text" name="cle" placeholder="nombre_velos_deployes"
                value={formik.values.cle} onChange={formik.handleChange} onBlur={formik.handleBlur}
                disabled={isEdit} className={`${inputCls} font-mono disabled:opacity-60 disabled:cursor-not-allowed`} />
              {formik.touched.cle && formik.errors.cle && <p className="text-red-500 text-xs mt-1">{formik.errors.cle}</p>}
              {isEdit && <p className="text-xs text-gray-400 mt-1">Non modifiable après création.</p>}
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className={labelCls}>Type *</label>
                <select name="type_champ" value={formik.values.type_champ} onChange={formik.handleChange}
                  disabled={isEdit} className={`${inputCls} disabled:opacity-60 disabled:cursor-not-allowed`}>
                  {TYPE_OPTIONS.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
                </select>
              </div>
              <div>
                <label className={labelCls}>Unité</label>
                <input type="text" name="unite" placeholder="Ex: vélos, heures"
                  value={formik.values.unite} onChange={formik.handleChange} className={inputCls} />
              </div>
            </div>

            {formik.values.type_champ === "LISTE_CHOIX" && (
              <div>
                <label className={labelCls}>Options *</label>
                <input type="text" name="options" placeholder="Beau temps, Pluie, Vent fort"
                  value={formik.values.options} onChange={formik.handleChange} onBlur={formik.handleBlur} className={inputCls} />
                <p className="text-xs text-gray-400 mt-1">Séparez les options par des virgules.</p>
                {formik.touched.options && formik.errors.options && <p className="text-red-500 text-xs mt-1">{formik.errors.options}</p>}
              </div>
            )}

            <div>
              <label className={labelCls}>Agrégation dans le rapport final</label>
              <select name="agregation" value={formik.values.agregation} onChange={formik.handleChange} className={inputCls}>
                {AGREGATION_OPTIONS.map((a) => <option key={a.value} value={a.value}>{a.label}</option>)}
              </select>
            </div>

            <div className="grid grid-cols-2 gap-3 items-end">
              <div>
                <label className={labelCls}>Ordre d&apos;affichage</label>
                <input type="number" inputMode="numeric" name="ordre" min={0} value={formik.values.ordre} onChange={formik.handleChange} className={inputCls} />
              </div>
              <label className="flex items-center gap-2 h-9 text-sm text-gray-700 dark:text-gray-300">
                <input type="checkbox" name="obligatoire" checked={formik.values.obligatoire} onChange={formik.handleChange}
                  className="w-4 h-4 rounded border-gray-300 text-[#d61353] focus:ring-[#d61353]/30" />
                Champ obligatoire
              </label>
            </div>

            {isEdit && (
              <label className="flex items-center gap-2 text-sm text-gray-700 dark:text-gray-300">
                <input type="checkbox" name="actif" checked={formik.values.actif} onChange={formik.handleChange}
                  className="w-4 h-4 rounded border-gray-300 text-[#d61353] focus:ring-[#d61353]/30" />
                Champ actif (visible dans le formulaire de saisie)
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
