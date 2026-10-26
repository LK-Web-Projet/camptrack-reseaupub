"use client"

import { useState } from "react"
import { useFormik } from "formik"
import * as Yup from "yup"
import { useAuth } from "@/app/context/AuthContext"
import { toast } from "react-toastify"
import { User, Mail, Lock, Shield, Eye, EyeOff, CheckCircle } from "lucide-react"

const ROLE_LABELS: Record<string, string> = {
  ADMIN: "Administrateur",
  SUPERVISEUR_CAMPAGNE: "Superviseur",
  CONTROLEUR: "Contrôleur",
  OPERATIONNEL: "Opérationnel",
  EQUIPE: "Équipe",
}

const ROLE_COLORS: Record<string, string> = {
  ADMIN: "bg-[#d61353]/10 text-[#d61353] ring-1 ring-[#d61353]/30",
  SUPERVISEUR_CAMPAGNE: "bg-blue-50 text-blue-700 ring-1 ring-blue-200 dark:bg-blue-900/30 dark:text-blue-400 dark:ring-blue-800",
  CONTROLEUR: "bg-amber-50 text-amber-700 ring-1 ring-amber-200 dark:bg-amber-900/30 dark:text-amber-400 dark:ring-amber-800",
  OPERATIONNEL: "bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200 dark:bg-emerald-900/30 dark:text-emerald-400 dark:ring-emerald-800",
  EQUIPE: "bg-gray-100 text-gray-600 ring-1 ring-gray-200 dark:bg-gray-700 dark:text-gray-400 dark:ring-gray-600",
}

const inputClass = "w-full px-3 h-9 border border-gray-200 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-700 text-sm text-gray-900 dark:text-white placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-[#d61353]/30 focus:border-[#d61353] transition"
const disabledClass = "w-full px-3 h-9 border border-gray-200 dark:border-gray-600 rounded-lg bg-gray-50 dark:bg-gray-700/50 text-sm text-gray-500 dark:text-gray-400 cursor-not-allowed"

export default function ProfilePage() {
  const { user, apiClient } = useAuth()
  const [loadingEmail, setLoadingEmail] = useState(false)
  const [loadingPassword, setLoadingPassword] = useState(false)
  const [showCurrent, setShowCurrent] = useState(false)
  const [showNew, setShowNew] = useState(false)
  const [showConfirm, setShowConfirm] = useState(false)

  const formikEmail = useFormik({
    initialValues: { email: user?.email || "" },
    enableReinitialize: true,
    validationSchema: Yup.object({ email: Yup.string().email("Email invalide").required("L'email est requis") }),
    onSubmit: async (values) => {
      setLoadingEmail(true)
      try {
        const res = await apiClient(`/api/users/${user?.id_user}`, {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ email: values.email }),
        })
        if (!res.ok) throw new Error("Erreur lors de la mise à jour de l'email")
        toast.success("Email mis à jour avec succès")
      } catch { toast.error("Impossible de mettre à jour l'email") }
      finally { setLoadingEmail(false) }
    },
  })

  const formikPassword = useFormik({
    initialValues: { currentPassword: "", newPassword: "", confirmPassword: "" },
    validationSchema: Yup.object({
      currentPassword: Yup.string().required("Mot de passe actuel requis"),
      newPassword: Yup.string().min(6, "Minimum 6 caractères").required("Nouveau mot de passe requis"),
      confirmPassword: Yup.string().oneOf([Yup.ref("newPassword")], "Les mots de passe ne correspondent pas").required("Confirmation requise"),
    }),
    onSubmit: async (values, { resetForm }) => {
      setLoadingPassword(true)
      try {
        const res = await apiClient("/api/auth/change-password", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(values),
        })
        if (!res.ok) {
          const data = await res.json().catch(() => ({}))
          throw new Error(data.error || "Impossible de changer le mot de passe")
        }
        toast.success("Mot de passe changé avec succès")
        resetForm()
      } catch (err) { toast.error(err instanceof Error ? err.message : "Impossible de changer le mot de passe") }
      finally { setLoadingPassword(false) }
    },
  })

  const initials = user ? ((user.prenom?.[0] ?? "") + (user.nom?.[0] ?? "")).toUpperCase() || (user.email?.[0]?.toUpperCase() ?? "?") : "?"
  const roleCls = ROLE_COLORS[user?.type_user ?? ""] ?? "bg-gray-100 text-gray-600 ring-1 ring-gray-200"
  const roleLabel = ROLE_LABELS[user?.type_user ?? ""] ?? user?.type_user ?? ""

  return (
    <div className="min-h-screen bg-gray-50 dark:bg-gray-900 p-4 sm:p-6 space-y-5 max-w-2xl mx-auto">

      {/* Identity card */}
      <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-100 dark:border-gray-700 shadow-sm p-5">
        <div className="flex items-center gap-4">
          <div className="w-16 h-16 rounded-2xl bg-[#d61353] flex items-center justify-center shrink-0 shadow-lg shadow-[#d61353]/30">
            <span className="text-xl font-bold text-white">{initials}</span>
          </div>
          <div>
            <h1 className="text-base font-bold text-gray-900 dark:text-white">
              {user?.prenom ?? ""} {user?.nom ?? ""}
            </h1>
            <p className="text-sm text-gray-400 dark:text-gray-500">{user?.email}</p>
            <span className={`inline-flex items-center mt-1.5 px-2.5 py-0.5 rounded-full text-xs font-semibold ${roleCls}`}>
              {roleLabel}
            </span>
          </div>
        </div>
      </div>

      {/* Informations */}
      <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-100 dark:border-gray-700 shadow-sm overflow-hidden">
        <div className="flex items-center gap-3 px-5 py-4 border-b border-gray-100 dark:border-gray-700">
          <div className="w-8 h-8 rounded-lg bg-[#d61353]/10 flex items-center justify-center">
            <User className="w-4 h-4 text-[#d61353]" />
          </div>
          <h2 className="text-sm font-bold text-gray-800 dark:text-white">Mes informations</h2>
        </div>

        <div className="p-5 space-y-4">
          {/* Read-only fields */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wider">Nom</label>
              <input type="text" value={user?.nom || ""} disabled className={disabledClass} />
            </div>
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wider">Prénom</label>
              <input type="text" value={user?.prenom || ""} disabled className={disabledClass} />
            </div>
            <div className="space-y-1.5 sm:col-span-2">
              <label className="text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wider">Rôle</label>
              <input type="text" value={roleLabel} disabled className={disabledClass} />
            </div>
          </div>

          {/* Email : seul l'ADMIN peut le modifier (PUT /api/users/[id] → requireAdmin) */}
          {user?.type_user !== "ADMIN" ? (
            <div className="pt-3 border-t border-gray-100 dark:border-gray-700 space-y-1.5">
              <label className="text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wider">Email</label>
              <input type="email" value={user?.email || ""} disabled className={disabledClass} />
              <p className="text-xs text-gray-400 dark:text-gray-500">Pour modifier votre email, contactez un administrateur.</p>
            </div>
          ) : (
          <div className="pt-3 border-t border-gray-100 dark:border-gray-700">
            <div className="flex items-center gap-2 mb-3">
              <Mail className="w-3.5 h-3.5 text-gray-400" />
              <p className="text-sm font-semibold text-gray-700 dark:text-gray-300">Modifier mon email</p>
            </div>
            <form onSubmit={formikEmail.handleSubmit} className="flex flex-col sm:flex-row gap-3">
              <div className="flex-1 space-y-1">
                <input
                  type="email"
                  name="email"
                  value={formikEmail.values.email}
                  onChange={formikEmail.handleChange}
                  onBlur={formikEmail.handleBlur}
                  placeholder="votre@email.com"
                  className={inputClass}
                />
                {formikEmail.touched.email && formikEmail.errors.email && (
                  <p className="text-red-500 text-xs">{formikEmail.errors.email}</p>
                )}
              </div>
              <button type="submit" disabled={loadingEmail} className="flex items-center gap-2 px-4 h-9 bg-[#d61353] hover:bg-[#b01044] disabled:opacity-60 text-white text-sm font-semibold rounded-lg shadow-sm transition whitespace-nowrap shrink-0">
                {loadingEmail ? <span className="w-4 h-4 border-2 border-white/40 border-t-white rounded-full animate-spin" /> : <CheckCircle className="w-4 h-4" />}
                {loadingEmail ? "Mise à jour..." : "Mettre à jour"}
              </button>
            </form>
          </div>
          )}
        </div>
      </div>

      {/* Sécurité */}
      <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-100 dark:border-gray-700 shadow-sm overflow-hidden">
        <div className="flex items-center gap-3 px-5 py-4 border-b border-gray-100 dark:border-gray-700">
          <div className="w-8 h-8 rounded-lg bg-amber-50 dark:bg-amber-900/20 flex items-center justify-center">
            <Shield className="w-4 h-4 text-amber-600 dark:text-amber-400" />
          </div>
          <h2 className="text-sm font-bold text-gray-800 dark:text-white">Sécurité</h2>
        </div>

        <div className="p-5">
          <form onSubmit={formikPassword.handleSubmit} className="space-y-4 max-w-sm">
            {[
              { name: "currentPassword", label: "Mot de passe actuel", show: showCurrent, setShow: setShowCurrent },
              { name: "newPassword", label: "Nouveau mot de passe", show: showNew, setShow: setShowNew },
              { name: "confirmPassword", label: "Confirmer le nouveau mot de passe", show: showConfirm, setShow: setShowConfirm },
            ].map(({ name, label, show, setShow }) => {
              const field = name as keyof typeof formikPassword.values
              return (
                <div key={name} className="space-y-1.5">
                  <label className="text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wider">{label}</label>
                  <div className="relative">
                    <input
                      type={show ? "text" : "password"}
                      name={name}
                      value={formikPassword.values[field]}
                      onChange={formikPassword.handleChange}
                      onBlur={formikPassword.handleBlur}
                      className={`${inputClass} pr-10`}
                    />
                    <button type="button" onClick={() => setShow(!show)} className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600 dark:hover:text-gray-300">
                      {show ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                  {formikPassword.touched[field] && formikPassword.errors[field] && (
                    <p className="text-red-500 text-xs">{formikPassword.errors[field]}</p>
                  )}
                </div>
              )
            })}

            <button type="submit" disabled={loadingPassword} className="w-full flex items-center justify-center gap-2 h-9 bg-[#d61353] hover:bg-[#b01044] disabled:opacity-60 text-white text-sm font-semibold rounded-lg shadow-sm transition mt-2">
              {loadingPassword ? <span className="w-4 h-4 border-2 border-white/40 border-t-white rounded-full animate-spin" /> : <Lock className="w-4 h-4" />}
              {loadingPassword ? "Changement en cours..." : "Changer le mot de passe"}
            </button>
          </form>
        </div>
      </div>
    </div>
  )
}
