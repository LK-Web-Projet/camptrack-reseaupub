"use client"

import { useState, useEffect, useRef } from "react"
import { useAuth } from "@/app/context/AuthContext"
import { toast, ToastContainer } from "react-toastify"
import { Plus, User as UserIcon, Search, MoreVertical, Pencil, Trash2, KeyRound, RotateCcw } from "lucide-react"
import { Input } from "@/components/ui/input"
import AddUserModal from "@/components/user/AddUser"
import EditUserModal from "@/components/user/EditUser"
import DeleteUserModal from "@/components/user/DeleteUser"
import ChangePasswordModal from "@/components/user/ChangePasswordModal"
import { Paginate } from "../Paginate"
import { useSearchParams, useRouter, usePathname } from "next/navigation"

interface User {
  id_user: string
  nom: string
  prenom: string
  type_user: string
  role_nom?: string
  email: string
  contact: string
  created_at: string
  is_active?: boolean
  est_agent_ia?: boolean
  fiche_prestataire?: { id_prestataire: string; nom: string; prenom: string } | null
}

const ROLE_CONFIG: Record<string, { label: string; className: string }> = {
  ADMIN:               { label: "Admin",        className: "bg-[#d61353]/10 text-[#d61353] ring-1 ring-[#d61353]/30" },
  SUPERVISEUR_CAMPAGNE:{ label: "Superviseur",  className: "bg-blue-50 text-blue-700 dark:bg-blue-900/30 dark:text-blue-400 ring-1 ring-blue-200 dark:ring-blue-800" },
  CONTROLEUR:          { label: "Contrôleur",   className: "bg-amber-50 text-amber-700 dark:bg-amber-900/30 dark:text-amber-400 ring-1 ring-amber-200 dark:ring-amber-800" },
  OPERATIONNEL:        { label: "Opérationnel", className: "bg-emerald-50 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-400 ring-1 ring-emerald-200 dark:ring-emerald-800" },
  EQUIPE:              { label: "Équipe",        className: "bg-gray-100 text-gray-600 dark:bg-gray-700 dark:text-gray-400 ring-1 ring-gray-200 dark:ring-gray-600" },
  COMPTABLE:           { label: "Comptable",     className: "bg-purple-50 text-purple-700 dark:bg-purple-900/30 dark:text-purple-400 ring-1 ring-purple-200 dark:ring-purple-800" },
}

// ── Menu 3 points par ligne ────────────────────────────────────────────────
function ActionMenu({
  user,
  onEdit,
  onDelete,
  onChangePassword,
  onReactivate,
}: {
  user: User
  onEdit: () => void
  onDelete: () => void
  onChangePassword: () => void
  onReactivate: () => void
}) {
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLDivElement>(null)

  // Fermer si clic en dehors
  useEffect(() => {
    if (!open) return
    function handle(e: MouseEvent) {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false)
    }
    document.addEventListener("mousedown", handle)
    return () => document.removeEventListener("mousedown", handle)
  }, [open])

  return (
    <div ref={ref} className="relative">
      <button
        onClick={() => setOpen(v => !v)}
        className="p-1.5 rounded-lg text-gray-400 hover:bg-gray-100 dark:hover:bg-gray-700 hover:text-gray-600 dark:hover:text-gray-300 transition"
        title="Actions"
      >
        <MoreVertical className="w-4 h-4" />
      </button>

      {open && (
        <div className="absolute right-0 top-full mt-1 z-50 w-48 bg-white dark:bg-gray-800 rounded-xl shadow-lg border border-gray-100 dark:border-gray-700 py-1 overflow-hidden">
          <button
            onClick={() => { setOpen(false); onEdit() }}
            className="w-full flex items-center gap-2.5 px-4 py-2.5 text-sm text-gray-700 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-700/50 transition text-left"
          >
            <Pencil className="w-4 h-4 text-blue-500" />
            Modifier
          </button>
          <button
            onClick={() => { setOpen(false); onChangePassword() }}
            className="w-full flex items-center gap-2.5 px-4 py-2.5 text-sm text-gray-700 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-700/50 transition text-left"
          >
            <KeyRound className="w-4 h-4 text-amber-500" />
            Changer le mot de passe
          </button>
          <div className="my-1 border-t border-gray-100 dark:border-gray-700" />
          {user.is_active === false ? (
            <button
              onClick={() => { setOpen(false); onReactivate() }}
              className="w-full flex items-center gap-2.5 px-4 py-2.5 text-sm text-emerald-600 dark:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-900/20 transition text-left"
            >
              <RotateCcw className="w-4 h-4" />
              Réactiver
            </button>
          ) : (
            <button
              onClick={() => { setOpen(false); onDelete() }}
              className="w-full flex items-center gap-2.5 px-4 py-2.5 text-sm text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-900/20 transition text-left"
            >
              <Trash2 className="w-4 h-4" />
              Supprimer
            </button>
          )}
        </div>
      )}
    </div>
  )
}

// ── Table principale ───────────────────────────────────────────────────────
export default function TableUser() {
  const { apiClient } = useAuth()
  const [users, setUsers]           = useState<User[]>([])
  const [loading, setLoading]       = useState(true)
  const [error, setError]           = useState<string | null>(null)
  const [totalPages, setTotalPages] = useState(1)

  const [isAddOpen,      setIsAddOpen]      = useState(false)
  const [isEditOpen,     setIsEditOpen]     = useState(false)
  const [isDeleteOpen,   setIsDeleteOpen]   = useState(false)
  const [isPasswordOpen, setIsPasswordOpen] = useState(false)
  const [selected, setSelected]             = useState<User | null>(null)

  const router      = useRouter()
  const pathname    = usePathname()
  const searchParam = useSearchParams()
  const page        = parseInt(searchParam?.get("page") || "1")
  const searchFromUrl = searchParam?.get("search") || ""
  const [searchInput, setSearchInput] = useState(searchFromUrl)

  // Debounce recherche → URL
  useEffect(() => {
    // Avoid resetting page when the URL already matches the local input
    if (searchInput === searchFromUrl) return
    const timer = setTimeout(() => {
      const params = new URLSearchParams(searchParam?.toString())
      if (searchInput) { params.set("search", searchInput) } else { params.delete("search") }
      params.set("page", "1")
      router.push(`${pathname}?${params.toString()}`)
    }, 400)
    return () => clearTimeout(timer)
  }, [searchInput, searchFromUrl, searchParam, pathname, router])

  // Chargement des utilisateurs
  useEffect(() => {
    const fetch = async () => {
      setLoading(true)
      try {
        const params = new URLSearchParams()
        params.set("page", String(page))
        params.set("limit", "20")
        if (searchFromUrl) params.set("search", searchFromUrl)
        const res = await apiClient(`/api/users?${params}`)
        if (!res.ok) throw new Error()
        const data = await res.json()
        setUsers(Array.isArray(data) ? data : data?.users || [])
        setTotalPages(data?.pagination?.totalPages || 1)
      } catch {
        setError("Impossible de charger les utilisateurs")
        toast.error("Impossible de charger les utilisateurs")
      } finally {
        setLoading(false)
      }
    }
    fetch()
  }, [apiClient, page, searchFromUrl])

  // AddUserModal a déjà fait le POST : on ajoute simplement l'utilisateur créé en tête de liste.
  // (Un second POST ici créait une erreur trompeuse puis "existe déjà" au nouvel essai.)
  const handleAddUser = (created: User) => {
    setUsers(prev => [created, ...prev.filter(u => u.id_user !== created.id_user)])
  }

  const reactivateUser = async (u: User) => {
    try {
      const res = await apiClient(`/api/users/${u.id_user}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ is_active: true }),
      })
      if (!res.ok) {
        const e = await res.json().catch(() => ({}))
        throw new Error(e.error || "Erreur lors de la réactivation")
      }
      setUsers(prev => prev.map(x => x.id_user === u.id_user ? { ...x, is_active: true } : x))
      toast.success("Utilisateur réactivé")
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Erreur lors de la réactivation")
    }
  }

  const handleEditUser = (updatedUser: User) => {
    setUsers(prev => prev.map(u => u.id_user === updatedUser.id_user ? updatedUser : u))
  }

  const confirmDelete = async () => {
    if (!selected) return
    try {
      const res = await apiClient(`/api/users/${selected.id_user}`, { method: "DELETE" })
      if (!res.ok) throw new Error()
      // Suppression = désactivation : le compte reste en base (email réservé), on l'affiche comme désactivé
      setUsers(prev => prev.map(u => u.id_user === selected.id_user ? { ...u, is_active: false } : u))
      toast.success("Utilisateur désactivé avec succès")
    } catch {
      toast.error("Erreur lors de la suppression")
    } finally {
      setSelected(null); setIsDeleteOpen(false)
    }
  }

  return (
    <div className="min-h-screen bg-gray-50 dark:bg-gray-900 p-4 sm:p-6">
      <ToastContainer />

      {/* En-tête */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 mb-6">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-[#d61353]/10 flex items-center justify-center shrink-0">
            <UserIcon className="w-5 h-5 text-[#d61353]" />
          </div>
          <div>
            <h1 className="text-lg font-bold text-gray-900 dark:text-white">Utilisateurs</h1>
            <p className="text-xs text-gray-400 dark:text-gray-500">{users.length} résultat{users.length > 1 ? "s" : ""}</p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <div className="relative flex-1 sm:w-60">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
            <Input
              placeholder="Rechercher un utilisateur..."
              value={searchInput}
              onChange={e => setSearchInput(e.target.value)}
              className="pl-9 h-9 bg-white dark:bg-gray-800 border-gray-200 dark:border-gray-700 text-sm"
            />
          </div>
          <button
            onClick={() => setIsAddOpen(true)}
            className="flex items-center gap-2 bg-[#d61353] hover:bg-[#b01044] text-white px-4 h-9 rounded-lg transition text-sm font-medium shadow-sm whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            <span className="hidden sm:inline">Nouvel utilisateur</span>
            <span className="sm:hidden">Ajouter</span>
          </button>
        </div>
      </div>

      {/* Tableau */}
      <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-100 dark:border-gray-700 shadow-sm overflow-hidden">
        {loading ? (
          <div className="flex flex-col items-center justify-center py-16 gap-3">
            <div className="w-8 h-8 border-4 border-[#d61353]/20 border-t-[#d61353] rounded-full animate-spin" />
            <p className="text-sm text-gray-400">Chargement...</p>
          </div>
        ) : error ? (
          <div className="flex flex-col items-center justify-center py-16">
            <p className="text-sm text-red-500">{error}</p>
          </div>
        ) : users.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-16 gap-3">
            <div className="w-14 h-14 rounded-2xl bg-gray-100 dark:bg-gray-700 flex items-center justify-center">
              <UserIcon className="w-7 h-7 text-gray-300 dark:text-gray-500" />
            </div>
            <p className="text-sm text-gray-500 dark:text-gray-400">Aucun utilisateur trouvé</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full tableau-cartes">
              <thead>
                <tr className="border-b border-gray-100 dark:border-gray-700 bg-gray-50/70 dark:bg-gray-700/30">
                  {["Utilisateur", "Rôle", "Email", "Créé le", "Actions"].map(h => (
                    <th key={h} className="px-4 py-3 text-left text-xs font-semibold text-gray-500 dark:text-gray-400 uppercase tracking-wider">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-50 dark:divide-gray-700/50">
                {users.map(u => {
                  const roleCfg = ROLE_CONFIG[u.type_user] ?? { label: u.role_nom || u.type_user, className: "bg-indigo-50 text-indigo-700 dark:bg-indigo-900/30 dark:text-indigo-400 ring-1 ring-indigo-200 dark:ring-indigo-800" }
                  return (
                    <tr key={u.id_user} className={`hover:bg-gray-50/70 dark:hover:bg-gray-700/20 transition-colors ${u.is_active === false ? "opacity-60" : ""}`}>
                      <td data-titre className="px-4 py-3.5">
                        <div className="flex items-center gap-3">
                          <div className="w-8 h-8 rounded-full bg-[#d61353]/10 flex items-center justify-center shrink-0">
                            <span className="text-xs font-bold text-[#d61353]">{u.nom?.[0]?.toUpperCase() ?? "?"}</span>
                          </div>
                          <div>
                            <p className="text-sm font-medium text-gray-900 dark:text-white flex items-center gap-2">
                              {u.nom} {u.prenom}
                              {u.est_agent_ia && (
                                <span title="Compte utilisé par un agent IA" className="px-1.5 py-0.5 rounded text-[10px] font-semibold uppercase bg-amber-100 text-amber-800 dark:bg-amber-900/30 dark:text-amber-300">🤖 Agent IA</span>
                              )}
                              {u.fiche_prestataire && (
                                <span title={`Relié à la fiche prestataire de ${u.fiche_prestataire.nom} ${u.fiche_prestataire.prenom}`} className="px-1.5 py-0.5 rounded text-[10px] font-semibold uppercase bg-blue-50 text-blue-700 dark:bg-blue-900/30 dark:text-blue-300">Aussi prestataire</span>
                              )}
                              {u.is_active === false && (
                                <span className="px-1.5 py-0.5 rounded text-[10px] font-semibold uppercase bg-gray-200 text-gray-600 dark:bg-gray-700 dark:text-gray-300">Désactivé</span>
                              )}
                            </p>
                            <p className="text-xs text-gray-400">{u.contact}</p>
                          </div>
                        </div>
                      </td>
                      <td data-label="Rôle" className="px-4 py-3.5">
                        <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium ${roleCfg.className}`}>
                          {roleCfg.label}
                        </span>
                      </td>
                      <td data-label="Email" className="px-4 py-3.5 text-sm text-gray-600 dark:text-gray-300">{u.email}</td>
                      <td data-label="Créé le" className="px-4 py-3.5 text-sm text-gray-500 dark:text-gray-400 whitespace-nowrap">
                        {new Date(u.created_at).toLocaleDateString("fr-FR")}
                      </td>
                      <td data-actions className="px-4 py-3.5">
                        <ActionMenu
                          user={u}
                          onEdit={() => { setSelected(u); setIsEditOpen(true) }}
                          onDelete={() => { setSelected(u); setIsDeleteOpen(true) }}
                          onChangePassword={() => { setSelected(u); setIsPasswordOpen(true) }}
                          onReactivate={() => reactivateUser(u)}
                        />
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
            {totalPages > 1 && (
              <div className="border-t border-gray-100 dark:border-gray-700">
                <Paginate pages={totalPages} currentPage={page} />
              </div>
            )}
          </div>
        )}
      </div>

      {/* Modaux */}
      <AddUserModal
        isOpen={isAddOpen}
        onClose={() => setIsAddOpen(false)}
        onAddUser={handleAddUser}
      />
      <EditUserModal
        isOpen={isEditOpen}
        onClose={() => { setIsEditOpen(false); setSelected(null) }}
        onUpdateUser={handleEditUser as (user: any) => void}
        user={selected}
      />
      <DeleteUserModal
        isOpen={isDeleteOpen}
        onClose={() => { setIsDeleteOpen(false); setSelected(null) }}
        onConfirm={confirmDelete}
      />
      <ChangePasswordModal
        isOpen={isPasswordOpen}
        onClose={() => { setIsPasswordOpen(false); setSelected(null) }}
        user={selected}
      />
    </div>
  )
}
