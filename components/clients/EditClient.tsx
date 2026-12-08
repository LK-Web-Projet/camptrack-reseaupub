"use client";

import React from "react";
import { Formik, Form, Field } from "formik";
import * as Yup from "yup";
import { X, Pencil } from "lucide-react";
import { Client } from "./AddClient";
import { useAuth } from "@/app/context/AuthContext";
import { toast } from "react-toastify";

interface EditClientProps {
  isOpen: boolean; onClose: () => void; client: Client | null; onEditClient: (client: Client) => void;
}

const Schema = Yup.object().shape({
  nom: Yup.string().nullable(),
  prenom: Yup.string().nullable(),
  entreprise: Yup.string().required("Entreprise requise"),
  mail: Yup.string().email("Email invalide").nullable(),
  type_client: Yup.string().required("Type requis"),
});

const inputCls = "w-full px-3 h-9 text-sm border border-gray-200 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-700 text-gray-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#d61353]/30 focus:border-[#d61353] transition"
const labelCls = "block text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wider mb-1"

export default function EditClientModal({ isOpen, onClose, client, onEditClient }: EditClientProps) {
  const { apiClient } = useAuth();
  if (!isOpen || !client) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 max-sm:items-end max-sm:p-0">
      <div className="fixed inset-0 bg-black/50 backdrop-blur-sm" onClick={onClose} />
      <div className="relative z-10 w-full max-w-lg bg-white dark:bg-gray-800 rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[90vh] max-sm:w-full max-sm:rounded-b-none max-sm:max-h-[92dvh] max-sm:border-b-[length:env(safe-area-inset-bottom)] max-sm:border-b-transparent max-sm:animate-in max-sm:slide-in-from-bottom max-sm:duration-200">

        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-gray-100 dark:border-gray-700 shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 rounded-xl bg-blue-50 dark:bg-blue-900/20 flex items-center justify-center">
              <Pencil className="w-4 h-4 text-blue-600 dark:text-blue-400" />
            </div>
            <h2 className="text-base font-bold text-gray-900 dark:text-white">Modifier le client</h2>
          </div>
          <button onClick={onClose} className="w-8 h-8 flex items-center justify-center rounded-lg text-gray-400 hover:text-gray-600 hover:bg-gray-100 dark:hover:bg-gray-700 transition max-sm:min-w-11 max-sm:min-h-11 max-sm:inline-flex max-sm:items-center max-sm:justify-center">
            <X className="w-4 h-4" />
          </button>
        </div>

        <Formik
          enableReinitialize
          initialValues={{
            nom: client.nom || "", prenom: client.prenom || "", entreprise: client.entreprise || "",
            adresse: client.adresse || "", domaine_entreprise: client.domaine_entreprise || "",
            contact: client.contact || "", mail: client.mail || "", type_client: client.type_client || "EXTERNE",
          }}
          validationSchema={Schema}
          onSubmit={async (values, { setSubmitting }) => {
            try {
              const res = await apiClient(`/api/clients/${client.id_client}`, {
                method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify(values),
              });
              if (!res.ok) throw new Error("Erreur lors de la modification");
              const updated: Client = await res.json();
              onEditClient(updated);
              toast.success("Client modifié avec succès");
              onClose();
            } catch (err) {
              toast.error("Erreur lors de la modification du client");
            } finally { setSubmitting(false); }
          }}
        >
          {({ values, setFieldValue, errors, touched, isSubmitting }) => (
            <Form className="flex flex-col flex-1 overflow-hidden">
              <div className="flex-1 overflow-y-auto px-5 py-5 space-y-4">
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className={labelCls}>Nom</label>
                    <Field name="nom" className={inputCls} />
                  </div>
                  <div>
                    <label className={labelCls}>Prénom</label>
                    <Field name="prenom" className={inputCls} />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className={labelCls}>Entreprise *</label>
                    <Field name="entreprise" className={inputCls} />
                    {touched.entreprise && errors.entreprise && <p className="text-red-500 text-xs mt-1">{errors.entreprise}</p>}
                  </div>
                  <div>
                    <label className={labelCls}>Domaine</label>
                    <Field name="domaine_entreprise" className={inputCls} />
                  </div>
                </div>

                <div>
                  <label className={labelCls}>Adresse</label>
                  <Field name="adresse" className={inputCls} />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className={labelCls}>Email</label>
                    <Field name="mail" type="email" className={inputCls} />
                    {touched.mail && errors.mail && <p className="text-red-500 text-xs mt-1">{errors.mail}</p>}
                  </div>
                  <div>
                    <label className={labelCls}>Contact</label>
                    <Field name="contact" type="tel" inputMode="tel" className={inputCls} />
                  </div>
                </div>

                <div>
                  <label className={labelCls}>Type</label>
                  <Field as="select" name="type_client" className={inputCls}>
                    <option value="EXTERNE">EXTERNE</option>
                    <option value="INTERNE">INTERNE</option>
                    <option value="CLIENT">CLIENT</option>
                    <option value="PROSPECT">PROSPECT</option>
                    <option value="PARTENAIRE">PARTENAIRE</option>
                  </Field>
                  {touched.type_client && errors.type_client && <p className="text-red-500 text-xs mt-1">{errors.type_client}</p>}
                </div>
              </div>

              <div className="flex items-center justify-end gap-3 px-5 py-4 border-t border-gray-100 dark:border-gray-700 bg-gray-50/50 dark:bg-gray-800/50 shrink-0">
                <button type="button" onClick={onClose} className="px-4 h-9 rounded-lg text-sm font-medium text-gray-600 dark:text-gray-300 bg-white dark:bg-gray-700 border border-gray-200 dark:border-gray-600 hover:bg-gray-50 dark:hover:bg-gray-600 transition max-sm:h-11 max-sm:flex-1">
                  Annuler
                </button>
                <button type="submit" disabled={isSubmitting} className="px-5 h-9 bg-[#d61353] hover:bg-[#b01044] disabled:opacity-50 text-white text-sm font-semibold rounded-lg shadow-sm transition flex items-center gap-2 max-sm:h-11 max-sm:flex-1">
                  {isSubmitting && <span className="w-4 h-4 border-2 border-white/40 border-t-white rounded-full animate-spin" />}
                  {isSubmitting ? "Modification..." : "Enregistrer"}
                </button>
              </div>
            </Form>
          )}
        </Formik>
      </div>
    </div>
  );
}
