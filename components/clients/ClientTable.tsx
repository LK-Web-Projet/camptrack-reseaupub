"use client";

import { useState, useEffect } from "react";
import { Plus, Pencil, Trash2, User, Search, Eye, Link2 } from "lucide-react";
import RelierClientProformaModal, { type ClientARelier } from "@/components/clients/RelierClientProformaModal";
import AddClientModal from "@/components/clients/AddClient";
import EditClientModal from "@/components/clients/EditClient";
import DeleteClientModal from "@/components/clients/DeleteClient";
import { toast } from "react-toastify";
import { useAuth } from "@/app/context/AuthContext";
import { Paginate } from "../Paginate";

import { useSearchParams, useRouter, usePathname } from "next/navigation";
import { Input } from "@/components/ui/input"

type Client = {
  id_client: string;
  nom?: string | null;
  prenom?: string | null;
  entreprise?: string | null;
  domaine_entreprise?: string | null;
  adresse?: string | null;
  contact?: string | null;
  mail?: string | null;
  type_client?: string | null;
  // Fiche Proforma reliée (Proforma est la source des clients)
  id_client_proforma?: string | null;
  created_at: string;
  updated_at?: string | null;
};

const formatDate = (iso?: string | null) => {
  if (!iso) return "-";
  const d = new Date(iso);
  return `${String(d.getDate()).padStart(2, "0")}/${String(
    d.getMonth() + 1
  ).padStart(2, "0")}/${d.getFullYear()}`;
};

export default function ClientTable() {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const { apiClient } = useAuth()
  const [clients, setClients] = useState<Client[]>([]);
  const router = useRouter();
  const pathname = usePathname();

  const searchParam = useSearchParams();
  const page = parseInt(searchParam?.get("page") || "1");
  const searchFromUrl = searchParam?.get("search") || "";
  const [totalPages, setTotalPages] = useState(1);

  // État local de la searchbar
  const [searchInput, setSearchInput] = useState(searchFromUrl);

  // Debounce : mettre à jour l'URL 400ms après la dernière frappe
  useEffect(() => {
    if (searchInput === searchFromUrl) return;
    const timer = setTimeout(() => {
      const params = new URLSearchParams(searchParam?.toString());
      if (searchInput) {
        params.set("search", searchInput);
      } else {
        params.delete("search");
      }
      params.set("page", "1");
      router.push(`${pathname}?${params.toString()}`);
    }, 400);
    return () => clearTimeout(timer);
  }, [searchInput, searchFromUrl, searchParam, pathname, router]);

  useEffect(() => {
    const fetchClients = async () => {
      setLoading(true);
      try {
        const params = new URLSearchParams();
        params.set("page", String(page));
        params.set("limit", "7");
        if (searchFromUrl) params.set("search", searchFromUrl);
        const res = await apiClient(`/api/clients?${params.toString()}`);

        if (!res.ok) throw new Error("Erreur lors du chargement des clients");

        const data = await res.json();
        setClients(Array.isArray(data) ? data : data?.clients || []);
        setTotalPages(data?.pagination?.totalPages || 1);
      } catch (e) {
        setError("Impossible de charger les clients");
        toast.error("Impossible de charger les clients");
      } finally {
        setLoading(false);
      }
    };

    fetchClients();
  }, [apiClient, page, searchFromUrl]);

  const handleAddClient = async (newUser: Client) => {
    try {
      const res = await apiClient("/api/clients", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify(newUser),
      })
      if (!res.ok) throw new Error("Erreur lors de l'ajout")
      const created = await res.json()
      setClients((prev) => [...prev, created])
      toast.success("Client ajouté avec succès")
    } catch {
      toast.error("Erreur lors de l'ajout du client")
    }
  }

  const [isAddOpen, setIsAddOpen] = useState(false);
  const [isEditOpen, setIsEditOpen] = useState(false);
  const [isDeleteOpen, setIsDeleteOpen] = useState(false);
  const [clientToEdit, setClientToEdit] = useState<Client | null>(null);
  const [clientARelier, setClientARelier] = useState<ClientARelier | null>(null);
  const [clientToDelete, setClientToDelete] = useState<Client | null>(null);


  const handleEditClient = async (updatedClient: Client) => {
    try {
      const res = await apiClient(`/api/clients/${updatedClient.id_client}`, {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify(updatedClient),
      })
      if (!res.ok) throw new Error("Erreur lors de la modification")
      const client = await res.json()
      setClients((prev) => prev.map((c) => (c.id_client === client.id_client ? client : c)))
      toast.success("Utilisateur modifié avec succès")
    } catch {
      toast.error("Erreur lors de la modification de l'utilisateur")
    }
  }


  const confirmDeleteClient = async (client: Client) => {
    if (clientToDelete) {
      try {
        const res = await apiClient(`/api/clients/${client.id_client}`, {
          method: "DELETE",
        })
        if (!res.ok) throw new Error("Erreur lors de la suppression")
        setClients((prev) => prev.filter((c) => c.id_client !== clientToDelete.id_client))
        toast.success("Client supprimé avec succès")


      } catch {
        toast.error("Erreur lors de la suppression de lu client")
      } finally {
        setClientToDelete(null)
        setIsDeleteOpen(false)
      }
    }
  }

  const { hasPermission } = useAuth()
  const peutCreer = hasPermission("clients.ecriture")
  const peutModifier = hasPermission("clients.modification")
  const peutSupprimer = hasPermission("clients.suppression")

  return (
    <div className="min-h-screen bg-gray-50 dark:bg-gray-900 p-4 sm:p-6">

      {/* En-tête */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 mb-6">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-[#d61353]/10 flex items-center justify-center shrink-0">
            <User className="w-5 h-5 text-[#d61353]" />
          </div>
          <div>
            <h1 className="text-lg font-bold text-gray-900 dark:text-white">Clients</h1>
            <p className="text-xs text-gray-400 dark:text-gray-500">{clients.length} résultat{clients.length > 1 ? "s" : ""}</p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <div className="relative flex-1 sm:w-60">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
            <Input placeholder="Rechercher un client..." value={searchInput} onChange={(e) => setSearchInput(e.target.value)} className="pl-9 h-9 bg-white dark:bg-gray-800 border-gray-200 dark:border-gray-700 text-sm" />
          </div>
          {peutCreer && (
            <button onClick={() => setIsAddOpen(true)} className="flex items-center gap-2 bg-[#d61353] hover:bg-[#b01044] text-white px-4 h-9 rounded-lg transition text-sm font-medium shadow-sm whitespace-nowrap">
              <Plus className="w-4 h-4" />
              <span className="hidden sm:inline">Nouveau client</span>
              <span className="sm:hidden">Ajouter</span>
            </button>
          )}
        </div>
      </div>

      {/* Table card */}
      <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-100 dark:border-gray-700 shadow-sm overflow-hidden">
        {loading ? (
          <div className="flex flex-col items-center justify-center py-16 gap-3">
            <div className="w-8 h-8 border-4 border-[#d61353]/20 border-t-[#d61353] rounded-full animate-spin" />
            <p className="text-sm text-gray-400">Chargement des clients...</p>
          </div>
        ) : error ? (
          <div className="flex flex-col items-center justify-center py-16 gap-3">
            <p className="text-sm text-red-500">{error}</p>
          </div>
        ) : clients.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-16 gap-3">
            <div className="w-14 h-14 rounded-2xl bg-gray-100 dark:bg-gray-700 flex items-center justify-center">
              <User className="w-7 h-7 text-gray-300 dark:text-gray-500" />
            </div>
            <p className="text-sm text-gray-500 dark:text-gray-400">Aucun client trouvé</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full tableau-cartes">
              <thead>
                <tr className="border-b border-gray-100 dark:border-gray-700 bg-gray-50/70 dark:bg-gray-700/30">
                  {["Client", "Entreprise", "Contact", "Type", "Créé le", "Actions"].map(h => (
                    <th key={h} className="px-4 py-3 text-left text-xs font-semibold text-gray-500 dark:text-gray-400 uppercase tracking-wider">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-50 dark:divide-gray-700/50">
                {clients.map((c) => (
                  <tr key={c.id_client} className="hover:bg-gray-50/70 dark:hover:bg-gray-700/20 transition-colors">
                    <td data-titre className="px-4 py-3.5">
                      <div className="flex items-center gap-3">
                        <div className="w-8 h-8 rounded-full bg-[#d61353]/10 flex items-center justify-center shrink-0">
                          <span className="text-xs font-bold text-[#d61353]">
                            {(c.nom?.[0] ?? c.entreprise?.[0] ?? "?").toUpperCase()}
                          </span>
                        </div>
                        <div>
                          <p className="text-sm font-medium text-gray-900 dark:text-white">{c.nom} {c.prenom}</p>
                          {c.mail && <p className="text-xs text-gray-400">{c.mail}</p>}
                        </div>
                      </div>
                    </td>
                    <td data-label="Entreprise" className="px-4 py-3.5">
                      <div><p className="text-sm text-gray-700 dark:text-gray-300">{c.entreprise || "-"}</p>
                      {c.adresse && <p className="text-xs text-gray-400">{c.adresse}</p>}
                      {c.id_client_proforma ? (
                        <button
                          type="button"
                          onClick={() => peutModifier && setClientARelier(c)}
                          title="Fiche reliée au client de Proforma"
                          className="mt-1 inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-medium bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200 dark:bg-emerald-900/30 dark:text-emerald-400 dark:ring-emerald-800"
                        >
                          <Link2 className="w-3 h-3" /> Proforma
                        </button>
                      ) : peutModifier ? (
                        <button
                          type="button"
                          onClick={() => setClientARelier(c)}
                          className="mt-1 inline-flex items-center gap-1 text-[11px] font-medium text-[#d61353] hover:underline"
                        >
                          <Link2 className="w-3 h-3" /> Relier à Proforma
                        </button>
                      ) : null}</div>
                    </td>
                    <td data-label="Contact" className="px-4 py-3.5 text-sm text-gray-600 dark:text-gray-300">{c.contact || "-"}</td>
                    <td data-label="Type" className="px-4 py-3.5">
                      {c.type_client ? (
                        <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-sky-50 text-sky-700 dark:bg-sky-900/30 dark:text-sky-400 ring-1 ring-sky-200 dark:ring-sky-800">
                          {c.type_client}
                        </span>
                      ) : <span className="text-gray-400 text-sm">-</span>}
                    </td>
                    <td data-label="Créé le" className="px-4 py-3.5 text-sm text-gray-500 dark:text-gray-400 whitespace-nowrap">{formatDate(c.created_at)}</td>
                    <td data-actions className="px-4 py-3.5">
                      <div className="flex items-center gap-1.5">
                        <button title="Voir" aria-label="Voir" onClick={() => router.push(`/dashboard/clients/${c.id_client}`)} className="p-1.5 rounded-lg bg-emerald-50 dark:bg-emerald-900/20 text-emerald-600 dark:text-emerald-400 hover:bg-emerald-100 dark:hover:bg-emerald-900/40 transition">
                          <Eye className="w-4 h-4" />
                        </button>
                        {peutModifier && (
                          <button title="Modifier" aria-label="Modifier" onClick={() => { setClientToEdit(c); setIsEditOpen(true); }} className="p-1.5 rounded-lg bg-blue-50 dark:bg-blue-900/20 text-blue-600 dark:text-blue-400 hover:bg-blue-100 dark:hover:bg-blue-900/40 transition">
                            <Pencil className="w-4 h-4" />
                          </button>
                        )}
                        {peutSupprimer && (
                          <button title="Supprimer" aria-label="Supprimer" onClick={() => { setClientToDelete(c); setIsDeleteOpen(true); }} className="p-1.5 rounded-lg bg-red-50 dark:bg-red-900/20 text-red-500 dark:text-red-400 hover:bg-red-100 dark:hover:bg-red-900/40 transition">
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {totalPages > 1 && <div className="border-t border-gray-100 dark:border-gray-700"><Paginate pages={totalPages} currentPage={page} /></div>}
          </div>
        )}
      </div>

      <AddClientModal isOpen={isAddOpen} onClose={() => setIsAddOpen(false)} onAddClient={(client) => { handleAddClient(client); setIsAddOpen(false); }} />
      {clientToEdit && <EditClientModal isOpen={isEditOpen} onClose={() => setIsEditOpen(false)} client={clientToEdit as any} onEditClient={(c) => { handleEditClient(c); setIsEditOpen(false); setClientToEdit(null); }} />}
      <RelierClientProformaModal
        client={clientARelier}
        onClose={() => setClientARelier(null)}
        onRelie={(maj) => setClients((prev) => prev.map((c) => (c.id_client === maj.id_client ? { ...c, entreprise: maj.entreprise, id_client_proforma: maj.id_client_proforma } : c)))}
      />
      <DeleteClientModal isOpen={isDeleteOpen} onClose={() => { setIsDeleteOpen(false); setClientToDelete(null); }} onConfirm={() => { if (clientToDelete) confirmDeleteClient(clientToDelete); }} />
    </div>
  );
}
