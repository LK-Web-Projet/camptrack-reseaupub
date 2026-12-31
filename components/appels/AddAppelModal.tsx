"use client";

import { useState, useEffect } from "react";
import { useFormik } from "formik";
import * as Yup from "yup";
import { X, Phone, User, Calendar, Clock, MessageSquare, PhoneIncoming, PhoneOutgoing } from "lucide-react";
import { useAuth } from "@/app/context/AuthContext";
import { toast } from "react-toastify";
import { Button } from "@/components/ui/button";
import { SearchableSelect } from "@/components/ui/searchable-select";
import type { Appel } from "@/components/appels/AppelTable";
import { envoyerOuGarder } from "@/lib/business/fileAttente";
import { chargerListe } from "@/lib/business/listesCapture";

type Prestataire = { id_prestataire: string; nom: string; prenom: string };

interface AddAppelModalProps {
    isOpen: boolean;
    onClose: () => void;
    onAddAppel?: (appel: Appel) => void;
}

const fieldClass = "w-full px-3 py-2.5 border border-gray-200 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-700 text-sm text-gray-900 dark:text-white placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-[#d61353]/30 focus:border-[#d61353] transition";

export default function AddAppelModal({ isOpen, onClose, onAddAppel }: AddAppelModalProps) {
    const { user, apiClient } = useAuth();
    const idUtilisateur = user?.id_user;
    const [prestataires, setPrestataires] = useState<Prestataire[]>([]);

    // Dernière liste gardée sur l'appareil : on peut encore choisir un prestataire sans réseau
    useEffect(() => {
        if (!isOpen || !idUtilisateur) return;
        chargerListe<Prestataire>(
            idUtilisateur,
            "appels.prestataires",
            () => apiClient("/api/prestataires"),
            // Seulement ce que le choix affiche : le reste n'a pas à rester sur l'appareil
            (d) => ((Array.isArray(d) ? d : d?.prestataires) as Prestataire[] | undefined)?.map(
                ({ id_prestataire, nom, prenom }) => ({ id_prestataire, nom, prenom })
            )
        )
            .then(({ valeurs }) => setPrestataires(valeurs))
            .catch(() => toast.error("Impossible de charger les prestataires"));
    }, [isOpen, apiClient, idUtilisateur]);

    const formik = useFormik({
        initialValues: {
            id_prestataire: "",
            date_appel: new Date().toISOString().slice(0, 16),
            direction: "SORTANT" as "ENTRANT" | "SORTANT",
            motif: "",
            duree_minutes: "",
            commentaire: "",
        },
        validationSchema: Yup.object({
            id_prestataire: Yup.string().required("Le prestataire est requis"),
            date_appel: Yup.string().required("La date est requise"),
            direction: Yup.string().oneOf(["ENTRANT", "SORTANT"]).required(),
            motif: Yup.string().min(2, "Au moins 2 caractères").required("Le motif est requis"),
            duree_minutes: Yup.number().integer().min(0).nullable().optional(),
            commentaire: Yup.string().nullable().optional(),
        }),
        onSubmit: async (values, { resetForm }) => {
            try {
                const payload = {
                    ...values,
                    date_appel: new Date(values.date_appel).toISOString(),
                    duree_minutes: values.duree_minutes ? Number(values.duree_minutes) : null,
                    commentaire: values.commentaire || null,
                };
                const choisi = prestataires.find((p) => p.id_prestataire === values.id_prestataire);
                const res = await envoyerOuGarder(apiClient, {
                    idUtilisateur: idUtilisateur ?? "",
                    type: "appel",
                    libelle: `Appel ${values.direction === "ENTRANT" ? "de" : "à"} ${choisi ? `${choisi.nom} ${choisi.prenom}` : "un prestataire"}`,
                    detail: [values.motif, values.commentaire].filter(Boolean).join("\n"),
                    corps: payload,
                });
                if (!res) {
                    toast.info("Pas de connexion : l'appel est gardé sur cet appareil et partira au retour du réseau");
                    resetForm();
                    onClose();
                    return;
                }
                if (!res.ok) {
                    const errData = await res.json().catch(() => ({}));
                    throw new Error(errData.message || "Erreur lors de l'ajout");
                }
                const created: Appel = await res.json();
                toast.success("Appel enregistré avec succès");
                if (onAddAppel) onAddAppel(created);
                resetForm();
                onClose();
            } catch (err) {
                toast.error(err instanceof Error ? err.message : "Erreur lors de l'ajout de l'appel");
            }
        },
    });

    if (!isOpen) return null;

    return (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 max-sm:items-end max-sm:p-0">
            <div className="fixed inset-0 bg-black/50 backdrop-blur-sm" onClick={onClose} />
            <div className="relative z-10 w-full max-w-lg bg-white dark:bg-gray-800 rounded-2xl shadow-2xl overflow-hidden max-sm:w-full max-sm:rounded-b-none max-sm:max-h-[92dvh] max-sm:overflow-y-auto max-sm:border-b-[length:env(safe-area-inset-bottom)] max-sm:border-b-transparent max-sm:animate-in max-sm:slide-in-from-bottom max-sm:duration-200">

                {/* Header */}
                <div className="flex items-center justify-between px-6 py-4 border-b border-gray-100 dark:border-gray-700">
                    <div className="flex items-center gap-3">
                        <div className="w-9 h-9 rounded-xl bg-[#d61353]/10 flex items-center justify-center">
                            <Phone className="w-4.5 h-4.5 text-[#d61353]" />
                        </div>
                        <div>
                            <h2 className="text-base font-bold text-gray-900 dark:text-white">Nouvel appel</h2>
                            <p className="text-xs text-gray-400">Enregistrer un appel prestataire</p>
                        </div>
                    </div>
                    <button onClick={onClose} className="w-8 h-8 flex items-center justify-center rounded-lg text-gray-400 hover:text-gray-600 hover:bg-gray-100 dark:hover:bg-gray-700 transition max-sm:min-w-11 max-sm:min-h-11 max-sm:inline-flex max-sm:items-center max-sm:justify-center">
                        <X className="w-4 h-4" />
                    </button>
                </div>

                {/* Form */}
                <form onSubmit={formik.handleSubmit} className="px-6 py-5 space-y-4 max-h-[75vh] overflow-y-auto">

                    {/* Prestataire */}
                    <div>
                        <label className="flex items-center gap-1.5 text-xs font-semibold text-gray-500 dark:text-gray-400 uppercase tracking-wide mb-1.5">
                            <User className="w-3.5 h-3.5" /> Prestataire <span className="text-[#d61353]">*</span>
                        </label>
                        <SearchableSelect
                            value={formik.values.id_prestataire}
                            onChange={(val) => {
                                formik.setFieldValue("id_prestataire", val);
                                formik.setFieldTouched("id_prestataire", true);
                            }}
                            placeholder="Sélectionner un prestataire..."
                            searchPlaceholder="Rechercher un prestataire..."
                            emptyMessage="Aucun prestataire trouvé"
                            options={prestataires.map((p) => ({ value: p.id_prestataire, label: `${p.nom} ${p.prenom}` }))}
                        />
                        {formik.touched.id_prestataire && formik.errors.id_prestataire && (
                            <p className="text-xs text-red-500 mt-1">{formik.errors.id_prestataire}</p>
                        )}
                    </div>

                    {/* Date + Direction côte à côte */}
                    <div className="grid grid-cols-2 gap-3">
                        <div>
                            <label className="flex items-center gap-1.5 text-xs font-semibold text-gray-500 dark:text-gray-400 uppercase tracking-wide mb-1.5">
                                <Calendar className="w-3.5 h-3.5" /> Date <span className="text-[#d61353]">*</span>
                            </label>
                            <input type="datetime-local" name="date_appel" value={formik.values.date_appel} onChange={formik.handleChange} onBlur={formik.handleBlur} className={fieldClass} />
                            {formik.touched.date_appel && formik.errors.date_appel && (
                                <p className="text-xs text-red-500 mt-1">{String(formik.errors.date_appel)}</p>
                            )}
                        </div>
                        <div>
                            <label className="flex items-center gap-1.5 text-xs font-semibold text-gray-500 dark:text-gray-400 uppercase tracking-wide mb-1.5">
                                Direction <span className="text-[#d61353]">*</span>
                            </label>
                            <select name="direction" value={formik.values.direction} onChange={formik.handleChange} className={fieldClass}>
                                <option value="SORTANT">📞 Sortant</option>
                                <option value="ENTRANT">📲 Entrant</option>
                            </select>
                        </div>
                    </div>

                    {/* Motif */}
                    <div>
                        <label className="flex items-center gap-1.5 text-xs font-semibold text-gray-500 dark:text-gray-400 uppercase tracking-wide mb-1.5">
                            <MessageSquare className="w-3.5 h-3.5" /> Motif <span className="text-[#d61353]">*</span>
                        </label>
                        <input type="text" name="motif" value={formik.values.motif} onChange={formik.handleChange} onBlur={formik.handleBlur} placeholder="Raison de l'appel..." className={fieldClass} />
                        {formik.touched.motif && formik.errors.motif && (
                            <p className="text-xs text-red-500 mt-1">{formik.errors.motif}</p>
                        )}
                    </div>

                    {/* Durée */}
                    <div>
                        <label className="flex items-center gap-1.5 text-xs font-semibold text-gray-500 dark:text-gray-400 uppercase tracking-wide mb-1.5">
                            <Clock className="w-3.5 h-3.5" /> Durée (minutes)
                        </label>
                        <input type="number" inputMode="numeric" name="duree_minutes" value={formik.values.duree_minutes} onChange={formik.handleChange} min={0} placeholder="Optionnel" className={fieldClass} />
                    </div>

                    {/* Commentaire */}
                    <div>
                        <label className="text-xs font-semibold text-gray-500 dark:text-gray-400 uppercase tracking-wide mb-1.5 block">Commentaire</label>
                        <textarea name="commentaire" value={formik.values.commentaire} onChange={formik.handleChange} placeholder="Notes supplémentaires..." rows={3} className={`${fieldClass} resize-none`} />
                    </div>
                </form>

                {/* Footer */}
                <div className="flex items-center justify-end gap-3 px-6 py-4 border-t border-gray-100 dark:border-gray-700 bg-gray-50/50 dark:bg-gray-800/50">
                    <button type="button" onClick={onClose} className="px-4 h-9 rounded-lg text-sm font-medium text-gray-600 dark:text-gray-300 bg-white dark:bg-gray-700 border border-gray-200 dark:border-gray-600 hover:bg-gray-50 dark:hover:bg-gray-600 transition max-sm:h-11 max-sm:flex-1">
                        Annuler
                    </button>
                    <Button type="submit" loading={formik.isSubmitting} onClick={() => formik.handleSubmit()} className="px-5 h-9 bg-[#d61353] hover:bg-[#b01044] text-white text-sm font-semibold rounded-lg shadow-sm shadow-[#d61353]/20 transition">
                        Enregistrer l&apos;appel
                    </Button>
                </div>
            </div>
        </div>
    );
}
