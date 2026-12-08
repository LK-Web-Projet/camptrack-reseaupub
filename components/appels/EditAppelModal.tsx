"use client";

import { useState, useEffect } from "react";
import { useFormik } from "formik";
import * as Yup from "yup";
import { X } from "lucide-react";
import { useAuth } from "@/app/context/AuthContext";
import { toast } from "react-toastify";
import { Button } from "@/components/ui/button";
import type { Appel } from "@/components/appels/AppelTable";

type Prestataire = {
    id_prestataire: string;
    nom: string;
    prenom: string;
};

interface EditAppelModalProps {
    isOpen: boolean;
    onClose: () => void;
    appel: Appel;
    onEditAppel?: (updated: Appel) => void;
}

const toLocalDatetimeValue = (iso: string) => {
    const d = new Date(iso);
    const pad = (n: number) => String(n).padStart(2, "0");
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
};

export default function EditAppelModal({ isOpen, onClose, appel, onEditAppel }: EditAppelModalProps) {
    const { apiClient } = useAuth();
    const [prestataires, setPrestataires] = useState<Prestataire[]>([]);

    useEffect(() => {
        if (!isOpen) return;
        apiClient("/api/prestataires")
            .then((r) => r.json())
            .then((data) => {
                const list = Array.isArray(data) ? data : data?.prestataires || [];
                setPrestataires(list);
            })
            .catch(() => toast.error("Impossible de charger les prestataires"));
    }, [isOpen, apiClient]);

    const formik = useFormik({
        enableReinitialize: true,
        initialValues: {
            id_prestataire: appel.id_prestataire,
            date_appel: toLocalDatetimeValue(appel.date_appel),
            direction: appel.direction,
            motif: appel.motif,
            duree_minutes: appel.duree_minutes != null ? String(appel.duree_minutes) : "",
            commentaire: appel.commentaire || "",
        },
        validationSchema: Yup.object({
            id_prestataire: Yup.string().required("Le prestataire est requis"),
            date_appel: Yup.string().required("La date est requise"),
            direction: Yup.string().oneOf(["ENTRANT", "SORTANT"]).required(),
            motif: Yup.string().min(2, "Au moins 2 caractères").required("Le motif est requis"),
            duree_minutes: Yup.number().integer().min(0).nullable().optional(),
            commentaire: Yup.string().nullable().optional(),
        }),
        onSubmit: async (values) => {
            try {
                const payload = {
                    ...values,
                    date_appel: new Date(values.date_appel).toISOString(),
                    duree_minutes: values.duree_minutes ? Number(values.duree_minutes) : null,
                    commentaire: values.commentaire || null,
                };

                const res = await apiClient(`/api/appels/${appel.id_appel}`, {
                    method: "PATCH",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify(payload),
                });

                if (!res.ok) {
                    const errData = await res.json().catch(() => ({}));
                    throw new Error(errData.message || "Erreur lors de la modification");
                }

                const updated: Appel = await res.json();
                toast.success("Appel modifié avec succès");
                if (onEditAppel) onEditAppel(updated);
                onClose();
            } catch (err) {
                toast.error(err instanceof Error ? err.message : "Erreur lors de la modification de l'appel");
            }
        },
    });

    if (!isOpen) return null;

    return (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 max-sm:items-end max-sm:p-0">
            <div className="fixed inset-0 bg-black/50 backdrop-blur-sm" onClick={onClose} />
            <div className="relative z-10 w-full max-w-lg bg-white dark:bg-gray-800 rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[90vh] max-sm:w-full max-sm:rounded-b-none max-sm:max-h-[92dvh] max-sm:border-b-[length:env(safe-area-inset-bottom)] max-sm:border-b-transparent max-sm:animate-in max-sm:slide-in-from-bottom max-sm:duration-200">
                <div className="flex items-center justify-between px-5 py-4 border-b border-gray-100 dark:border-gray-700 shrink-0">
                    <div className="flex items-center gap-3">
                        <div className="w-8 h-8 rounded-xl bg-blue-50 dark:bg-blue-900/20 flex items-center justify-center">
                            <X className="w-4 h-4 text-blue-600 dark:text-blue-400 rotate-45" />
                        </div>
                        <h2 className="text-base font-bold text-gray-900 dark:text-white">Modifier l&apos;appel</h2>
                    </div>
                    <button onClick={onClose} className="w-8 h-8 flex items-center justify-center rounded-lg text-gray-400 hover:bg-gray-100 dark:hover:bg-gray-700 transition max-sm:min-w-11 max-sm:min-h-11 max-sm:inline-flex max-sm:items-center max-sm:justify-center">
                        <X className="w-4 h-4" />
                    </button>
                </div>

                <form onSubmit={formik.handleSubmit} className="flex flex-col flex-1 overflow-hidden">
                <div className="flex-1 overflow-y-auto px-5 py-5 space-y-4">
                    {/* Prestataire */}
                    <div>
                        <label className="block text-sm mb-1 font-medium">Prestataire *</label>
                        <select
                            name="id_prestataire"
                            value={formik.values.id_prestataire}
                            onChange={formik.handleChange}
                            onBlur={formik.handleBlur}
                            className="w-full px-3 py-2 border rounded dark:bg-gray-800 dark:text-white"
                        >
                            <option value="">Sélectionner un prestataire</option>
                            {prestataires.map((p) => (
                                <option key={p.id_prestataire} value={p.id_prestataire}>
                                    {p.nom} {p.prenom}
                                </option>
                            ))}
                        </select>
                        {formik.touched.id_prestataire && formik.errors.id_prestataire && (
                            <div className="text-red-500 text-sm mt-1">{formik.errors.id_prestataire}</div>
                        )}
                    </div>

                    {/* Date */}
                    <div>
                        <label className="block text-sm mb-1 font-medium">Date et heure de l&apos;appel *</label>
                        <input
                            type="datetime-local"
                            name="date_appel"
                            value={formik.values.date_appel}
                            onChange={formik.handleChange}
                            onBlur={formik.handleBlur}
                            className="w-full px-3 py-2 border rounded dark:bg-gray-800 dark:text-white"
                        />
                        {formik.touched.date_appel && formik.errors.date_appel && (
                            <div className="text-red-500 text-sm mt-1">{formik.errors.date_appel}</div>
                        )}
                    </div>

                    {/* Direction */}
                    <div>
                        <label className="block text-sm mb-1 font-medium">Direction *</label>
                        <select
                            name="direction"
                            value={formik.values.direction}
                            onChange={formik.handleChange}
                            className="w-full px-3 py-2 border rounded dark:bg-gray-800 dark:text-white"
                        >
                            <option value="SORTANT">Sortant</option>
                            <option value="ENTRANT">Entrant</option>
                        </select>
                    </div>

                    {/* Motif */}
                    <div>
                        <label className="block text-sm mb-1 font-medium">Motif *</label>
                        <input
                            type="text"
                            name="motif"
                            value={formik.values.motif}
                            onChange={formik.handleChange}
                            onBlur={formik.handleBlur}
                            className="w-full px-3 py-2 border rounded dark:bg-gray-800 dark:text-white"
                        />
                        {formik.touched.motif && formik.errors.motif && (
                            <div className="text-red-500 text-sm mt-1">{formik.errors.motif}</div>
                        )}
                    </div>

                    {/* Durée */}
                    <div>
                        <label className="block text-sm mb-1 font-medium">Durée (minutes)</label>
                        <input
                            type="number" inputMode="numeric"
                            name="duree_minutes"
                            value={formik.values.duree_minutes}
                            onChange={formik.handleChange}
                            min={0}
                            placeholder="Optionnel"
                            className="w-full px-3 py-2 border rounded dark:bg-gray-800 dark:text-white"
                        />
                    </div>

                    {/* Commentaire */}
                    <div>
                        <label className="block text-sm mb-1 font-medium">Commentaire</label>
                        <textarea
                            name="commentaire"
                            value={formik.values.commentaire}
                            onChange={formik.handleChange}
                            className="w-full px-3 py-2 border rounded dark:bg-gray-800 dark:text-white min-h-[80px]"
                        />
                    </div>

                </div>
                    <div className="flex items-center justify-end gap-3 px-5 py-4 border-t border-gray-100 dark:border-gray-700 bg-gray-50/50 dark:bg-gray-800/50 shrink-0">
                        <button type="button" onClick={onClose} className="px-4 h-9 rounded-lg text-sm font-medium text-gray-600 dark:text-gray-300 bg-white dark:bg-gray-700 border border-gray-200 dark:border-gray-600 hover:bg-gray-50 transition max-sm:h-11 max-sm:flex-1">
                            Annuler
                        </button>
                        <button type="submit" disabled={formik.isSubmitting} className="px-5 h-9 bg-[#d61353] hover:bg-[#b01044] disabled:opacity-50 text-white text-sm font-semibold rounded-lg shadow-sm transition flex items-center gap-2 max-sm:h-11 max-sm:flex-1">
                            {formik.isSubmitting && <span className="w-4 h-4 border-2 border-white/40 border-t-white rounded-full animate-spin" />}
                            {formik.isSubmitting ? "Sauvegarde..." : "Sauvegarder"}
                        </button>
                    </div>
                </form>
            </div>
        </div>
    );
}
