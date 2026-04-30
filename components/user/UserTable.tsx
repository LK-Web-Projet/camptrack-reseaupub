"use client"

import { useState, useEffect } from "react"
import { useAuth } from "@/app/context/AuthContext"
import { toast, ToastContainer } from "react-toastify"
import { Pencil, Trash2, Plus, User, Search } from "lucide-react"
import { Input } from "@/components/ui/input"
import AddUserModal from "@/components/user/AddUser"
import EditUserModal from "@/components/user/EditUser"
import DeleteUserModal from "@/components/user/DeleteUser"
import { Paginate } from "../Paginate"

import { useSearchParams, useRouter, usePathname } from "next/navigation";

interface User {
  id_user: string
  nom: string
  prenom: string
  type_user: "ADMIN" | "SUPERVISEUR_CAMPAGNE" | "CONTROLEUR" | "OPERATIONNEL" | "EQUIPE"
  email: string
  contact: string
  created_at: string
}

const ROLE_CONFIG: Record<string, { label: string; className: string }> = {
  ADMIN:               { label: "Admin",        className: "bg-[#d61353]/10 text-[#d61353] ring-1 ring-[#d61353]/30" },
  SUPERVISEUR_CAMPAGNE:{ label: "Superviseur",  className: "bg-blue-50 text-blue-700 dark:bg-blue-900/30 dark:text-blue-400 ring-1 ring-blue-200 dark:ring-blue-800" },
  CONTROLEUR:          { label: "Contrôleur",   className: "bg-amber-50 text-amber-700 dark:bg-amber-900/30 dark:text-amber-400 ring-1 ring-amber-200 dark:ring-amber-800" },
  OPERATIONNEL:        { label: "Opérationnel", className: "bg-emerald-50 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-400 ring-1 ring-emerald-200 dark:ring-emerald-800" },
  EQUIPE:              { label: "Équipe",        className: "bg-gray-100 text-gray-600 dark:bg-gray-700 dark:text-gray-400 ring-1 ring-gray-200 dark:ring-gray-600" },
};

export default function TableUser() {
  const { apiClient } = useAuth()
  const [users, setUsers] = useState<User[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const [isModalOpen, setIsModalOpen] = useState(false)
  const [isEditModalOpen, setIsEditModalOpen] = useState(false)
  const [isDeleteOpen, setIsDeleteOpen] = useState(false)
  const [userToDelete, setUserToDelete] = useState<User | null>(null)
  const [userToEdit, setUserToEdit] = useState<User | null>(null)
  const [totalPages, setTotalPages] = useState(1);

  const router = useRouter();
  const pathname = usePathname();
  const searchParam = useSearchParams();
  const page = parseInt(searchParam?.get("page") || "1");
  const searchFromUrl = searchParam?.get("search") || "";

  // État local de la searchbar (pour l'affichage immédiat)
  const [searchInput, setSearchInput] = useState(searchFromUrl);

  // Debounce : mettre à jour l'URL 400ms après la dernière frappe
  useEffect(() => {
    const timer = setTimeout(() => {
      const params = new URLSearchParams(searchParam?.toString());
      if (searchInput) {
        params.set("search", searchInput);
      } else {
        params.delete("search");
      }
      params.set("page", "1"); // Réinitialiser à la page 1
      router.push(`${pathname}?${params.toString()}`);
    }, 400);
    return () => clearTimeout(timer);
  }, [searchInput]);

  useEffect(() => {
    const fetchUsers = async () => {
      setLoading(true)
      try {
        const params = new URLSearchParams();
        params.set("page", String(page));
        params.set("limit", "7");
        if (searchFromUrl) params.set("search", searchFromUrl);
        const res = await apiClient(`/api/users?${params.toString()}`)
        if (!res.ok) throw new Error("Erreur lors du chargement des utilisateurs")
        const data = await res.json()
        setUsers(Array.isArray(data) ? data : data?.users || [])
        setTotalPages(data?.pagination?.totalPages || 1);
      } catch (e) {
        setError("Impossible de charger les utilisateurs")
        toast.error("Impossible de charger les utilisateurs")
      } finally {
        setLoading(false)
      }
    }
    fetchUsers()
  }, [apiClient, page, searchFromUrl])

  const handleAddUser = async (newUser: User) => {
    try {
      const res = await apiClient("/api/users", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify(newUser),
      })
      if (!res.ok) throw new Error("Erreur lors de l'ajout")
      const created = await res.json()
      setUsers((prev) => [...prev, created])
      toast.success("Utilisateur ajouté avec succès")
    } catch {
      toast.error("Erreur lors de l'ajout de l'utilisateur")
    }
  }

  const handleEditUser = async (updatedUser: User) => {
    try {
      const res = await apiClient(`/api/users/${updatedUser.id_user}`, {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify(updatedUser),
      })
      if (!res.ok) throw new Error("Erreur lors de la modification")
      const user = await res.json()
      setUsers((prev) => prev.map((u) => (u.id_user === user.id_user ? user : u)))
      toast.success("Utilisateur modifié avec succès")
    } catch {
      toast.error("Erreur lors de la modification de l'utilisateur")
    }
  }

  const confirmDeleteUser = async () => {
    if (userToDelete) {
      try {
        const res = await apiClient(`/api/users/${userToDelete.id_user}`, {
          method: "DELETE",
        })
        if (!res.ok) throw new Error("Erreur lors de la suppression")
        setUsers((prev) => prev.filter((u) => u.id_user !== userToDelete.id_user))
        toast.success("Utilisateur supprimé avec succès")
      } catch {
        toast.error("Erreur lors de la suppression de l'utilisateur")
      } finally {
        setUserToDelete(null)
        setIsDeleteOpen(false)
      }
    }
  }

  return (
    <div className="min-h-screen bg-gray-50 dark:bg-gray-900 p-4 sm:p-6">
      <ToastContainer />

      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 mb-6">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-[#d61353]/10 flex items-center justify-center shrink-0">
            <User className="w-5 h-5 text-[#d61353]" />
          </div>
          <div>
            <h1 className="text-lg font-bold text-gray-900 dark:text-white">Utilisateurs</h1>
            <p className="text-xs text-gray-400 dark:text-gray-500">{users.length} résultat{users.length > 1 ? "s" : ""}</p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <div className="relative flex-1 sm:w-60">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
            <Input placeholder="Rechercher un utilisateur..." value={searchInput} onChange={(e) => setSearchInput(e.target.value)} className="pl-9 h-9 bg-white dark:bg-gray-800 border-gray-200 dark:border-gray-700 text-sm" />
          </div>
          <button onClick={() => setIsModalOpen(true)} className="flex items-center gap-2 bg-[#d61353] hover:bg-[#b01044] text-white px-4 h-9 rounded-lg transition text-sm font-medium shadow-sm whitespace-nowrap">
            <Plus className="w-4 h-4" />
            <span className="hidden sm:inline">Nouvel utilisateur</span>
            <span className="sm:hidden">Ajouter</span>
          </button>
        </div>
      </div>

      <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-100 dark:border-gray-700 shadow-sm overflow-hidden">
        {loading ? (
          <div className="flex flex-col items-center justify-center py-16 gap-3">
            <div className="w-8 h-8 border-4 border-[#d61353]/20 border-t-[#d61353] rounded-full animate-spin" />
            <p className="text-sm text-gray-400">Chargement...</p>
          </div>
        ) : error ? (
          <div className="flex flex-col items-center justify-center py-16"><p className="text-sm text-red-500">{error}</p></div>
        ) : users.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-16 gap-3">
            <div className="w-14 h-14 rounded-2xl bg-gray-100 dark:bg-gray-700 flex items-center justify-center">
              <User className="w-7 h-7 text-gray-300 dark:text-gray-500" />
            </div>
            <p className="text-sm text-gray-500 dark:text-gray-400">Aucun utilisateur trouvé</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full">
              <thead>
                <tr className="border-b border-gray-100 dark:border-gray-700 bg-gray-50/70 dark:bg-gray-700/30">
                  {["Utilisateur", "Rôle", "Email", "Créé le", "Actions"].map(h => (
                    <th key={h} className="px-4 py-3 text-left text-xs font-semibold text-gray-500 dark:text-gray-400 uppercase tracking-wider">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-50 dark:divide-gray-700/50">
                {users.map((u) => {
                  const roleCfg = ROLE_CONFIG[u.type_user] ?? { label: u.type_user, className: "bg-gray-100 text-gray-600" };
                  return (
                    <tr key={u.id_user} className="hover:bg-gray-50/70 dark:hover:bg-gray-700/20 transition-colors">
                      <td className="px-4 py-3.5">
                        <div className="flex items-center gap-3">
                          <div className="w-8 h-8 rounded-full bg-[#d61353]/10 flex items-center justify-center shrink-0">
                            <span className="text-xs font-bold text-[#d61353]">{u.nom?.[0]?.toUpperCase() ?? "?"}</span>
                          </div>
                          <div>
                            <p className="text-sm font-medium text-gray-900 dark:text-white">{u.nom} {u.prenom}</p>
                            <p className="text-xs text-gray-400">{u.contact}</p>
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-3.5">
                        <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium ${roleCfg.className}`}>{roleCfg.label}</span>
                      </td>
                      <td className="px-4 py-3.5 text-sm text-gray-600 dark:text-gray-300">{u.email}</td>
                      <td className="px-4 py-3.5 text-sm text-gray-500 dark:text-gray-400 whitespace-nowrap">{new Date(u.created_at).toLocaleDateString("fr-FR")}</td>
                      <td className="px-4 py-3.5">
                        <div className="flex items-center gap-1.5">
                          <button title="Modifier" onClick={() => { setUserToEdit(u); setIsEditModalOpen(true); }} className="p-1.5 rounded-lg bg-blue-50 dark:bg-blue-900/20 text-blue-600 dark:text-blue-400 hover:bg-blue-100 dark:hover:bg-blue-900/40 transition">
                            <Pencil className="w-4 h-4" />
                          </button>
                          <button title="Supprimer" onClick={() => { setUserToDelete(u); setIsDeleteOpen(true); }} className="p-1.5 rounded-lg bg-red-50 dark:bg-red-900/20 text-red-500 dark:text-red-400 hover:bg-red-100 dark:hover:bg-red-900/40 transition">
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            {totalPages > 1 && <div className="border-t border-gray-100 dark:border-gray-700"><Paginate pages={totalPages} currentPage={page} /></div>}
          </div>
        )}
      </div>

      <AddUserModal isOpen={isModalOpen} onClose={() => setIsModalOpen(false)} onAddUser={handleAddUser} />
      <EditUserModal isOpen={isEditModalOpen} onClose={() => { setIsEditModalOpen(false); setUserToEdit(null); }} onEditUser={handleEditUser} user={userToEdit} />
      <DeleteUserModal isOpen={isDeleteOpen} onClose={() => { setIsDeleteOpen(false); setUserToDelete(null); }} onConfirm={confirmDeleteUser} />
    </div>
  )
}
