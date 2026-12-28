"use client"

import React, { useCallback, useEffect, useRef, useState } from "react";
import { formaterDateHeureBenin } from "@/lib/utils/dateHeureBenin";
import { ChevronDown, ChevronRight, ChevronLeft, Eye, Pencil, Trash2, Plus, Megaphone, Search, Clock, LayoutGrid, FileText } from "lucide-react";
import Link from "next/link";
import { useSearchParams, useRouter, usePathname } from "next/navigation";
import { useAuth } from "@/app/context/AuthContext";
import { toast } from "react-toastify";
import AddCampagneModal from "@/components/campagnes/AddCampagne";
import EditCampagneModal from "@/components/campagnes/EditCampagne";
import DeleteCampagneModal from "@/components/campagnes/DeleteCampagne";
import RapportJournalierModal from "@/components/campagnes/RapportJournalierModal";
import { Input } from "@/components/ui/input";
import { Paginate } from "@/components/Paginate";
import AlerteSansProforma from "@/components/campagnes/AlerteSansProforma";
import BadgesADefinir from "@/components/campagnes/BadgesADefinir";
import CampagnesAPlanifier from "@/components/campagnes/CampagnesAPlanifier";

interface CampagneNode {
  id_campagne: string;
  nom_campagne: string;
  numero_campagne?: string | null;
  id_superviseur?: string | null;
  id_gestionnaire?: string | null;
  id_proforma?: string | null;
  date_debut?: string;
  date_fin?: string;
  status?: string;
  type_campagne?: string;
  client?: { nom?: string; prenom?: string; entreprise?: string; id_client?: string };
  service?: { nom?: string; id_service?: string };
  lieu?: { nom?: string; ville?: string; id_lieu?: string };
  gestionnaire?: { nom?: string; prenom?: string; email?: string; id_user?: string; type_user?: string };
  quantite_service?: number;
  _count?: { affectations?: number };
  nbr_prestataire?: number;
  children?: CampagneNode[];
}

const STATUS_CONFIG: Record<string, { label: string; className: string }> = {
  EN_COURS:  { label: "En cours",  className: "bg-blue-50  text-blue-700  dark:bg-blue-900/30  dark:text-blue-400  ring-1 ring-blue-200  dark:ring-blue-800" },
  TERMINEE:  { label: "Terminée",  className: "bg-emerald-50 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-400 ring-1 ring-emerald-200 dark:ring-emerald-800" },
  PLANIFIEE: { label: "Planifiée", className: "bg-amber-50  text-amber-700  dark:bg-amber-900/30  dark:text-amber-400  ring-1 ring-amber-200  dark:ring-amber-800" },
  ANNULEE:   { label: "Annulée",   className: "bg-red-50    text-red-600    dark:bg-red-900/30    dark:text-red-400    ring-1 ring-red-200    dark:ring-red-800" },
};

export default function CampagneTreeTable() {
  const { apiClient, hasPermission, peutModifierCampagne } = useAuth();
  const peutCreer = hasPermission("campagnes.ecriture");
  const peutSupprimer = hasPermission("campagnes.suppression");
  // Même règle que l'API (requireCampagneEcriture) : permission « Modifier une campagne », et pour un
  // superviseur seulement les campagnes dont il est le superviseur actuel. Le formulaire grise ensuite
  // les informations de base sans la permission « Modifier les informations de base ».
  const canEdit = (c: CampagneNode) => peutModifierCampagne(c.id_superviseur);

  const [roots, setRoots] = useState<CampagneNode[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [isDeleteOpen, setIsDeleteOpen] = useState(false);
  const [campagneToEdit, setCampagneToEdit] = useState<CampagneNode | null>(null);
  const [campagneToDelete, setCampagneToDelete] = useState<CampagneNode | null>(null);
  const [isRapportJournalierOpen, setIsRapportJournalierOpen] = useState(false);

  const searchParam = useSearchParams();
  const page = parseInt(searchParam?.get("page") || "1");
  const searchFromUrl = searchParam?.get("search") || "";
  const statusFromUrl = searchParam?.get("status") || "";
  const clientFromUrl = searchParam?.get("clientId") || "";
  const serviceFromUrl = searchParam?.get("serviceId") || "";
  const sansProformaFromUrl = searchParam?.get("sansProforma") === "1";
  const viewFromUrl = (searchParam?.get("view") || "recent") as "recent" | "all";

  const router = useRouter();
  const pathname = usePathname();

  const [searchInput, setSearchInput] = useState(searchFromUrl);
  const [statusFilter, setStatusFilter] = useState(statusFromUrl);
  const [clientFilter, setClientFilter] = useState(clientFromUrl);
  const [clients, setClients] = useState<any[]>([]);
  const [services, setServices] = useState<any[]>([]);
  const [totalPages, setTotalPages] = useState(1);

  const fetchTree = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const limit = viewFromUrl === "recent" ? "6" : "5";
      const params = new URLSearchParams({ page: viewFromUrl === "recent" ? "1" : String(page), limit });
      if (searchFromUrl) params.set('search', searchFromUrl);
      if (statusFromUrl) params.set('status', statusFromUrl);
      if (clientFromUrl) params.set('clientId', clientFromUrl);
      if (serviceFromUrl) params.set('serviceId', serviceFromUrl);
      if (sansProformaFromUrl) params.set('sansProforma', '1');

      const res = await apiClient(`/api/campagnes/tree?${params.toString()}`);
      if (!res.ok) {
        const body = await res.json().catch(() => ({})) as Record<string, string>;
        throw new Error(body.error || `Erreur ${res.status}`);
      }
      const data = await res.json();
      setRoots(data.roots || []);
      setTotalPages(data.pagination?.totalPages || 1);
    } catch (err: unknown) {
      console.error("Erreur fetch campagnes tree:", err);
      const message = err instanceof Error ? err.message : "Erreur lors du chargement des campagnes";
      setError(message);
      toast.error(message);
    } finally {
      setLoading(false);
    }
  }, [apiClient, page, searchFromUrl, statusFromUrl, clientFromUrl, serviceFromUrl, sansProformaFromUrl, viewFromUrl]);

  useEffect(() => { fetchTree(); }, [fetchTree, page, searchFromUrl, statusFromUrl, clientFromUrl, serviceFromUrl, sansProformaFromUrl, viewFromUrl]);

  // Load clients for filter
  useEffect(() => {
    (async () => {
      try {
        const res = await apiClient(`/api/clients?limit=500`);
        if (!res.ok) return;
        const body = await res.json();
        setClients(body.clients || []);
      } catch (e) {
        console.error('failed loading clients', e);
      }
    })();
  }, [apiClient]);

  // Load services for the filter band
  useEffect(() => {
    (async () => {
      try {
        const res = await apiClient(`/api/services?limit=100`);
        if (!res.ok) return;
        const body = await res.json();
        const sorted = [...(body.services || [])].sort(
          (a, b) => (b._count?.campagnes || 0) - (a._count?.campagnes || 0)
        );
        setServices(sorted);
      } catch (e) {
        console.error('failed loading services', e);
      }
    })();
  }, [apiClient]);

  const handleAddCampagne = () => { setIsModalOpen(false); fetchTree(); };
  const handleEditCampagne = () => { setIsEditModalOpen(false); setCampagneToEdit(null); fetchTree(); };

  const toggle = (id: string) => setExpanded(prev => ({ ...prev, [id]: !prev[id] }));

  const filterScrollRef = useRef<HTMLDivElement>(null);
  const scrollFilters = (direction: "left" | "right") => {
    filterScrollRef.current?.scrollBy({ left: direction === "left" ? -200 : 200, behavior: "smooth" });
  };

  // Debounce search input -> update URL
  useEffect(() => {
    if (searchInput === searchFromUrl) return;
    const timer = setTimeout(() => {
      const params = new URLSearchParams(searchParam?.toString());
      if (searchInput) params.set('search', searchInput); else params.delete('search');
      params.set('page', '1');
      router.push(`${pathname}?${params.toString()}`);
    }, 400);
    return () => clearTimeout(timer);
  }, [searchInput, pathname, router, searchParam, searchFromUrl]);

  const onChangeStatus = (val: string) => {
    const params = new URLSearchParams(searchParam?.toString());
    if (val) params.set('status', val); else params.delete('status');
    params.set('page', '1');
    router.push(`${pathname}?${params.toString()}`);
  };

  const onChangeClient = (val: string) => {
    const params = new URLSearchParams(searchParam?.toString());
    if (val) params.set('clientId', val); else params.delete('clientId');
    params.set('page', '1');
    router.push(`${pathname}?${params.toString()}`);
  };

  const onSelectRecent = () => {
    const params = new URLSearchParams(searchParam?.toString());
    params.set('view', 'recent');
    params.delete('serviceId');
    params.set('page', '1');
    router.push(`${pathname}?${params.toString()}`);
  };

  const onSelectAll = () => {
    const params = new URLSearchParams(searchParam?.toString());
    params.set('view', 'all');
    params.delete('serviceId');
    params.set('page', '1');
    router.push(`${pathname}?${params.toString()}`);
  };

  const onSelectService = (id: string) => {
    const params = new URLSearchParams(searchParam?.toString());
    if (serviceFromUrl === id) {
      params.delete('serviceId');
      params.set('view', 'recent');
    } else {
      params.set('serviceId', id);
      params.set('view', 'all');
    }
    params.set('page', '1');
    router.push(`${pathname}?${params.toString()}`);
  };

  // Flatten descendants (preorder) to render under a single dropdown
  const flattenDescendants = (node: CampagneNode, depth = 1, acc: { node: CampagneNode; depth: number }[] = []) => {
    if (!node.children || node.children.length === 0) return acc;
    for (const child of node.children) {
      acc.push({ node: child, depth });
      flattenDescendants(child, depth + 1, acc);
    }
    return acc;
  };

  const renderRoot = (node: CampagneNode) => {
    const hasAnyDesc = node.children && node.children.length > 0;
    const pct = node.nbr_prestataire && node._count?.affectations ? Math.round((node._count.affectations / node.nbr_prestataire) * 100) : 0;

    const statusCfg = STATUS_CONFIG[node.status ?? ""] ?? { label: node.status ?? "-", className: "bg-gray-100 text-gray-600 dark:bg-gray-700 dark:text-gray-400 ring-1 ring-gray-200" };

    const rootRow = (
      <React.Fragment key={node.id_campagne}>
        <tr className="hover:bg-gray-50/70 dark:hover:bg-gray-700/20 transition-colors">
          <td data-titre className="px-4 py-3.5">
            <div className="flex items-center gap-2">
              {hasAnyDesc ? (
                <button onClick={() => toggle(node.id_campagne)} className="p-1 rounded-md max-md:min-w-11 max-md:min-h-11 max-md:-ml-3 inline-flex items-center justify-center" aria-label="Afficher les renouvellements">
                  {expanded[node.id_campagne] ? <ChevronDown className="w-4 h-4" /> : <ChevronRight className="w-4 h-4" />}
                </button>
              ) : (<span style={{ width: 18 }} />)}

              <div>
                <div className="text-sm font-medium text-gray-900 dark:text-white flex items-center gap-2 flex-wrap">
                  <Link href={`/dashboard/campagnes/${node.id_campagne}`} className="hover:underline">{node.nom_campagne}</Link>
                  {!node.id_proforma && <AlerteSansProforma compact />}
                  <BadgesADefinir compact idLieu={node.lieu?.id_lieu} idGestionnaire={node.id_gestionnaire} />
                </div>
                {node.numero_campagne && <p className="text-xs font-mono text-gray-400">{node.numero_campagne}</p>}
                {node.client?.entreprise && <p className="text-xs text-gray-400">{node.client.entreprise}</p>}
              </div>
            </div>
          </td>
          <td data-label="Type" className="px-4 py-3.5 text-sm text-gray-600 dark:text-gray-300">{node.type_campagne ?? "-"}</td>
          <td data-label="Statut" className="px-4 py-3.5">
            <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium ${statusCfg.className}`}>{statusCfg.label}</span>
          </td>
          <td data-label="Période" className="px-4 py-3.5 text-xs text-gray-500 dark:text-gray-400 whitespace-nowrap">
            <div><div>{formaterDateHeureBenin(node.date_debut)}</div>
            <div className="text-gray-400 dark:text-gray-500">{formaterDateHeureBenin(node.date_fin)}</div></div>
          </td>
          <td data-label="Service" className="px-4 py-3.5 text-sm text-gray-600 dark:text-gray-300">{node.service?.nom ?? "-"}</td>
          <td data-label="Assignations" className="px-4 py-3.5">
            {node.nbr_prestataire ? (
              <div className="w-32 space-y-1">
                <div className="flex justify-between text-xs text-gray-500 dark:text-gray-400">
                  <span>{node._count?.affectations || 0}/{node.nbr_prestataire}</span>
                  <span className="font-semibold">{pct}%</span>
                </div>
                <div className="h-1.5 bg-gray-100 dark:bg-gray-700 rounded-full overflow-hidden">
                  <div className={`h-full rounded-full transition-all duration-500 ${pct >= 100 ? "bg-emerald-500" : "bg-[#d61353]"}`} style={{ width: `${Math.min(100, pct)}%` }} />
                </div>
              </div>
            ) : (<span className="text-xs text-gray-400">-</span>)}
          </td>
          <td data-actions className="px-4 py-3.5">
            <div className="flex items-center gap-1.5">
              <Link href={`/dashboard/campagnes/${node.id_campagne}`}>
                <button title="Voir" aria-label="Voir" className="p-1.5 rounded-lg bg-emerald-50 text-emerald-600 hover:bg-emerald-100 transition">
                  <Eye className="w-4 h-4" />
                </button>
              </Link>
              {canEdit(node) && (
                <>
                  <button title="Modifier" aria-label="Modifier" onClick={() => { setCampagneToEdit(node); setIsEditModalOpen(true) }} className="p-1.5 rounded-lg bg-blue-50 dark:bg-blue-900/20 text-blue-600 dark:text-blue-400 hover:bg-blue-100 dark:hover:bg-blue-900/40 transition">
                    <Pencil className="w-4 h-4" />
                  </button>
                  {peutSupprimer && (
                    <button title="Supprimer" aria-label="Supprimer" onClick={() => { setCampagneToDelete(node); setIsDeleteOpen(true) }} className="p-1.5 rounded-lg bg-red-50 dark:bg-red-900/20 text-red-500 dark:text-red-400 hover:bg-red-100 dark:hover:bg-red-900/40 transition">
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </>
              )}
            </div>
          </td>
        </tr>
      </React.Fragment>
    );

    // If expanded, render all descendants flattened (no nested dropdowns)
    const descendants = expanded[node.id_campagne] ? flattenDescendants(node) : [];

    const descendantRows = descendants.map(({ node: desc, depth }) => {
      const indent = Math.min(depth * 12, 60);
      const pctDesc = desc.nbr_prestataire && desc._count?.affectations ? Math.round((desc._count.affectations / desc.nbr_prestataire) * 100) : 0;
      const descStatusCfg = STATUS_CONFIG[desc.status ?? ""] ?? { label: desc.status ?? "-", className: "bg-gray-100 text-gray-600 dark:bg-gray-700 dark:text-gray-400 ring-1 ring-gray-200" };
      return (
        <tr key={desc.id_campagne} data-renouvellement className="hover:bg-gray-50/70 dark:hover:bg-gray-700/20 transition-colors">
          <td data-titre className="px-4 py-3.5">
            <div style={{ marginLeft: indent }} className="flex items-center gap-2">
              <span style={{ width: 18 }} className="max-md:hidden" />
              <div>
                <div className="text-sm font-medium text-gray-900 dark:text-white flex items-center gap-2 flex-wrap">
                  <Link href={`/dashboard/campagnes/${desc.id_campagne}`} className="hover:underline">{desc.nom_campagne}</Link>
                  <span className="md:hidden inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-medium bg-[#d61353]/10 text-[#d61353]">Renouvellement</span>
                  {!desc.id_proforma && <AlerteSansProforma compact />}
                  <BadgesADefinir compact idLieu={desc.lieu?.id_lieu} idGestionnaire={desc.id_gestionnaire} />
                </div>
                {desc.numero_campagne && <p className="text-xs font-mono text-gray-400">{desc.numero_campagne}</p>}
                {desc.client?.entreprise && <p className="text-xs text-gray-400">{desc.client.entreprise}</p>}
              </div>
            </div>
          </td>
          <td data-label="Type" className="px-4 py-3.5 text-sm text-gray-600 dark:text-gray-300">{desc.type_campagne ?? "-"}</td>
          <td data-label="Statut" className="px-4 py-3.5">
            <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium ${descStatusCfg.className}`}>{descStatusCfg.label}</span>
          </td>
          <td data-label="Période" className="px-4 py-3.5 text-xs text-gray-500 dark:text-gray-400 whitespace-nowrap">
            <div><div>{formaterDateHeureBenin(desc.date_debut)}</div>
            <div className="text-gray-400 dark:text-gray-500">{formaterDateHeureBenin(desc.date_fin)}</div></div>
          </td>
          <td data-label="Service" className="px-4 py-3.5 text-sm text-gray-600 dark:text-gray-300">{desc.service?.nom ?? "-"}</td>
          <td data-label="Assignations" className="px-4 py-3.5">
            {desc.nbr_prestataire ? (
              <div className="w-32 space-y-1">
                <div className="flex justify-between text-xs text-gray-500 dark:text-gray-400">
                  <span>{desc._count?.affectations || 0}/{desc.nbr_prestataire}</span>
                  <span className="font-semibold">{pctDesc}%</span>
                </div>
                <div className="h-1.5 bg-gray-100 dark:bg-gray-700 rounded-full overflow-hidden">
                  <div className={`h-full rounded-full transition-all duration-500 ${pctDesc >= 100 ? "bg-emerald-500" : "bg-[#d61353]"}`} style={{ width: `${Math.min(100, pctDesc)}%` }} />
                </div>
              </div>
            ) : (<span className="text-xs text-gray-400">-</span>)}
          </td>
          <td data-actions className="px-4 py-3.5">
            <div className="flex items-center gap-1.5">
              <Link href={`/dashboard/campagnes/${desc.id_campagne}`}>
                <button title="Voir" aria-label="Voir" className="p-1.5 rounded-lg bg-emerald-50 dark:bg-emerald-900/20 text-emerald-600 dark:text-emerald-400 hover:bg-emerald-100 dark:hover:bg-emerald-900/40 transition">
                  <Eye className="w-4 h-4" />
                </button>
              </Link>
              {canEdit(desc) && (
                <>
                  <button title="Modifier" aria-label="Modifier" onClick={() => { setCampagneToEdit(desc); setIsEditModalOpen(true) }} className="p-1.5 rounded-lg bg-blue-50 dark:bg-blue-900/20 text-blue-600 dark:text-blue-400 hover:bg-blue-100 dark:hover:bg-blue-900/40 transition">
                    <Pencil className="w-4 h-4" />
                  </button>
                  {peutSupprimer && (
                    <button title="Supprimer" aria-label="Supprimer" onClick={() => { setCampagneToDelete(desc); setIsDeleteOpen(true) }} className="p-1.5 rounded-lg bg-red-50 dark:bg-red-900/20 text-red-500 dark:text-red-400 hover:bg-red-100 dark:hover:bg-red-900/40 transition">
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </>
              )}
            </div>
          </td>
        </tr>
      );
    });

    return [rootRow, ...descendantRows];
  };

  const totalCount = roots.reduce((acc, r) => acc + 1 + (r.children ? flattenDescendants(r).length : 0), 0);

  return (
    <div className="min-h-screen bg-gray-50 dark:bg-gray-900 p-4 sm:p-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 mb-6">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-[#d61353]/10 flex items-center justify-center shrink-0">
            <Megaphone className="w-5 h-5 text-[#d61353]" />
          </div>
          <div>
            <h1 className="text-lg font-bold text-gray-900 dark:text-white">Campagnes</h1>
            <p className="text-xs text-gray-400 dark:text-gray-500">{totalCount} résultat{totalCount > 1 ? "s" : ""}</p>
          </div>
        </div>

        <div className="flex flex-col sm:flex-row sm:items-center gap-3 w-full justify-end">
          <div className="flex items-center gap-2 w-full sm:w-auto">
            <div className="relative flex-1 sm:flex-none">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
              <Input placeholder="Rechercher une campagne..." value={searchInput} onChange={(e:any) => setSearchInput(e.target.value)} className="pl-9 h-9 bg-white dark:bg-gray-800 border-gray-200 dark:border-gray-700 text-sm" />
            </div>
            <select value={statusFilter} onChange={(e) => { setStatusFilter(e.target.value); onChangeStatus(e.target.value); }} className="h-9 bg-white dark:bg-gray-800 border-gray-200 dark:border-gray-700 text-sm px-2 rounded">
              <option value="">Tous statuts</option>
              <option value="PLANIFIEE">Planifiée</option>
              <option value="EN_COURS">En cours</option>
              <option value="TERMINEE">Terminée</option>
              <option value="ANNULEE">Annulée</option>
            </select>
            <select value={clientFilter} onChange={(e) => { setClientFilter(e.target.value); onChangeClient(e.target.value); }} className="h-9 bg-white dark:bg-gray-800 border-gray-200 dark:border-gray-700 text-sm px-2 rounded">
              <option value="">Tous clients</option>
              {clients.map(c => (
                <option key={c.id_client} value={c.id_client}>{c.entreprise || c.nom || c.mail || c.id_client}</option>
              ))}
            </select>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={() => setIsRapportJournalierOpen(true)}
              className="flex items-center gap-2 bg-blue-600 hover:bg-blue-700 text-white px-4 h-9 rounded-lg transition text-sm font-medium shadow-sm whitespace-nowrap"
            >
              <FileText className="w-4 h-4" />
              <span className="hidden sm:inline">Rapport du jour</span>
            </button>
            {peutCreer && (
              <button onClick={() => setIsModalOpen(true)} className="flex items-center gap-2 bg-[#d61353] hover:bg-[#b01044] text-white px-4 h-9 rounded-lg transition text-sm font-medium shadow-sm whitespace-nowrap">
                <Plus className="w-4 h-4" />
                <span className="hidden sm:inline">Nouvelle campagne</span>
                <span className="sm:hidden">Ajouter</span>
              </button>
            )}
            <button onClick={() => fetchTree()} className="flex items-center gap-2 bg-gray-200 dark:bg-gray-700 text-gray-800 dark:text-gray-200 px-3 py-1 rounded"> <Plus className="w-4 h-4 rotate-45"/> Rafraîchir</button>
          </div>
        </div>
      </div>

      <CampagnesAPlanifier onPlanifiee={fetchTree} />

      <div className="flex items-center gap-1 mb-4">
        <button
          onClick={() => scrollFilters("left")}
          aria-label="Défiler vers la gauche"
          className="shrink-0 p-1.5 rounded-full bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 text-gray-500 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-700/50 transition"
        >
          <ChevronLeft className="w-4 h-4" />
        </button>

        <div ref={filterScrollRef} className="flex items-center gap-3 sm:gap-2 overflow-x-auto scrollbar-hide pb-1 flex-1">
          <button
            onClick={onSelectRecent}
            className={`shrink-0 inline-flex items-center justify-center gap-1.5 min-w-[42vw] sm:min-w-0 px-4 py-2 sm:px-3 sm:py-1.5 rounded-full text-sm sm:text-xs font-medium whitespace-nowrap transition ${
              viewFromUrl === 'recent' && !serviceFromUrl
                ? 'bg-[#d61353] text-white shadow-sm'
                : 'bg-white dark:bg-gray-800 text-gray-600 dark:text-gray-300 border border-gray-200 dark:border-gray-700 hover:bg-gray-50 dark:hover:bg-gray-700/50'
            }`}
          >
            <Clock className="w-3.5 h-3.5" />
            Récents
          </button>
          <button
            onClick={onSelectAll}
            className={`shrink-0 inline-flex items-center justify-center gap-1.5 min-w-[42vw] sm:min-w-0 px-4 py-2 sm:px-3 sm:py-1.5 rounded-full text-sm sm:text-xs font-medium whitespace-nowrap transition ${
              viewFromUrl === 'all' && !serviceFromUrl
                ? 'bg-[#d61353] text-white shadow-sm'
                : 'bg-white dark:bg-gray-800 text-gray-600 dark:text-gray-300 border border-gray-200 dark:border-gray-700 hover:bg-gray-50 dark:hover:bg-gray-700/50'
            }`}
          >
            <LayoutGrid className="w-3.5 h-3.5" />
            Tout
          </button>

          {services.length > 0 && (
            <span className="shrink-0 w-px h-5 bg-gray-200 dark:bg-gray-700 mx-1" />
          )}

          {services.map((s) => (
            <button
              key={s.id_service}
              onClick={() => onSelectService(s.id_service)}
              title={s.nom}
              className={`shrink-0 inline-flex items-center justify-center min-w-[42vw] sm:min-w-0 px-4 py-2 sm:px-3 sm:py-1.5 rounded-full text-sm sm:text-xs font-medium whitespace-nowrap transition ${
                serviceFromUrl === s.id_service
                  ? 'bg-[#d61353] text-white shadow-sm'
                  : 'bg-white dark:bg-gray-800 text-gray-600 dark:text-gray-300 border border-gray-200 dark:border-gray-700 hover:bg-gray-50 dark:hover:bg-gray-700/50'
              }`}
            >
              {s.nom}
            </button>
          ))}
        </div>

        <button
          onClick={() => scrollFilters("right")}
          aria-label="Défiler vers la droite"
          className="shrink-0 p-1.5 rounded-full bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 text-gray-500 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-700/50 transition"
        >
          <ChevronRight className="w-4 h-4" />
        </button>
      </div>

      <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-100 dark:border-gray-700 shadow-sm overflow-hidden">
        {loading ? (
          <div className="flex flex-col items-center justify-center py-16 gap-3">
            <div className="w-8 h-8 border-4 border-[#d61353]/20 border-t-[#d61353] rounded-full animate-spin" />
            <p className="text-sm text-gray-400 dark:text-gray-500">Chargement des campagnes...</p>
          </div>
        ) : error ? (
          <div className="flex flex-col items-center justify-center py-16 gap-3">
            <div className="w-12 h-12 rounded-xl bg-red-50 dark:bg-red-900/20 flex items-center justify-center">
              <Megaphone className="w-6 h-6 text-red-400" />
            </div>
            <p className="text-sm text-red-500">{error}</p>
          </div>
        ) : roots.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-16 gap-3">
            <div className="w-14 h-14 rounded-2xl bg-gray-100 dark:bg-gray-700 flex items-center justify-center">
              <Megaphone className="w-7 h-7 text-gray-300 dark:text-gray-500" />
            </div>
            <p className="text-sm text-gray-500 dark:text-gray-400">Aucune campagne trouvée</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full tableau-cartes">
              <thead>
                <tr className="border-b border-gray-100 dark:border-gray-700 bg-gray-50/70 dark:bg-gray-700/30">
                  {['Campagne','Type','Statut','Période','Service','Assignations','Actions'].map(h=> (
                    <th key={h} className="px-4 py-3 text-left text-xs font-semibold text-gray-500 dark:text-gray-400 uppercase tracking-wider whitespace-nowrap">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-50 dark:divide-gray-700/50">
                {roots.flatMap(root => renderRoot(root))}
              </tbody>
            </table>
            {viewFromUrl === 'all' && totalPages > 1 && <div className="border-t border-gray-100 dark:border-gray-700"><Paginate pages={totalPages} currentPage={page} /></div>}
          </div>
        )}
      </div>

      <AddCampagneModal isOpen={isModalOpen} onClose={() => setIsModalOpen(false)} onAddCampagne={handleAddCampagne} />
      {campagneToEdit && <EditCampagneModal isOpen={isEditModalOpen} campagne={campagneToEdit as any} onClose={() => { setIsEditModalOpen(false); setCampagneToEdit(null); }} onEditCampagne={handleEditCampagne} />}
      <DeleteCampagneModal isOpen={isDeleteOpen} campagne={campagneToDelete} onClose={() => { setIsDeleteOpen(false); setCampagneToDelete(null) }} onCampagneUpdated={() => { fetchTree(); setIsDeleteOpen(false); setCampagneToDelete(null) }} />
      <RapportJournalierModal isOpen={isRapportJournalierOpen} onClose={() => setIsRapportJournalierOpen(false)} />
    </div>
  );
}
