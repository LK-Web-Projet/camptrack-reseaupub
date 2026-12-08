"use client";

import { useCallback, useEffect, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { toast } from "react-toastify";
import { useConfirm } from "@/components/providers/ConfirmProvider";
import { FileText, Search, X, Eye, ExternalLink, Trash2 } from "lucide-react";
import { useAuth } from "@/app/context/AuthContext";
import { Input } from "@/components/ui/input";
import { Paginate } from "@/components/Paginate";
import { formatMoney } from "../lots/outils";
import FactureDetailModal from "./FactureDetailModal";
import { ouvrirJustificatif } from "./ouvrirJustificatif";

interface FactureLigne {
  id_facture: string;
  numero_facture: string;
  date_facture: string;
  montant_total: number;
  montant_lie: number;
  fournisseur_nom: string | null;
  fichier_url: string | null;
  created_by: string | null;
  beneficiaires: string[];
  _count: { paiements_prestataire: number; paiements_superviseur: number };
}

export default function FacturesTable() {
  const { apiClient, hasPermission } = useAuth();
  const confirmer = useConfirm();
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const page = parseInt(searchParams?.get("page") || "1", 10);
  const searchFromUrl = searchParams?.get("search") || "";

  const [factures, setFactures] = useState<FactureLigne[]>([]);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [loading, setLoading] = useState(true);
  const [searchInput, setSearchInput] = useState(searchFromUrl);
  const [ouverte, setOuverte] = useState<string | null>(null);
  const [suppression, setSuppression] = useState<string | null>(null);

  useEffect(() => {
    if (searchInput === searchFromUrl) return;
    const timer = setTimeout(() => {
      const params = new URLSearchParams(searchParams?.toString());
      if (searchInput) params.set("search", searchInput);
      else params.delete("search");
      params.set("page", "1");
      router.push(`${pathname}?${params.toString()}`);
    }, 400);
    return () => clearTimeout(timer);
  }, [searchInput, searchFromUrl, searchParams, pathname, router]);

  const fetchFactures = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams({ page: String(page), limit: "15" });
      if (searchFromUrl) params.set("search", searchFromUrl);
      const res = await apiClient(`/api/factures?${params.toString()}`);
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Erreur lors du chargement des factures");
      setFactures(data.factures || []);
      setTotal(data.pagination?.total || 0);
      setTotalPages(data.pagination?.totalPages || 1);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Erreur inconnue");
    } finally {
      setLoading(false);
    }
  }, [apiClient, page, searchFromUrl]);

  useEffect(() => {
    fetchFactures();
  }, [fetchFactures]);

  const supprimer = async (f: FactureLigne) => {
    if (!(await confirmer({ titre: "Supprimer la facture", message: `Supprimer la facture ${f.numero_facture} ? Les paiements liés seront dissociés (ils ne sont pas supprimés).`, libelleConfirmer: "Supprimer", danger: true }))) return;
    setSuppression(f.id_facture);
    try {
      const res = await apiClient(`/api/factures/${f.id_facture}`, { method: "DELETE" });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Erreur lors de la suppression");
      toast.success("Facture supprimée");
      fetchFactures();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Erreur inconnue");
    } finally {
      setSuppression(null);
    }
  };

  return (
    <div className="min-h-screen bg-gray-50 dark:bg-gray-900 p-4 sm:p-6 space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-[#d61353]/10 flex items-center justify-center shrink-0">
            <FileText className="w-5 h-5 text-[#d61353]" />
          </div>
          <div>
            <h1 className="text-lg font-bold text-gray-900 dark:text-white">Factures</h1>
            <p className="text-xs text-gray-400 dark:text-gray-500">
              {total} facture{total > 1 ? "s" : ""} · pour en ajouter une, cochez des paiements dans l&apos;onglet Paiements
            </p>
          </div>
        </div>
        <div className="relative sm:w-80">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
          <Input
            placeholder="N° facture, fournisseur, prestataire, campagne…"
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
            className="pl-9 pr-8 h-9 bg-white dark:bg-gray-800 border-gray-200 dark:border-gray-700 text-sm"
          />
          {searchInput && (
            <button type="button" onClick={() => setSearchInput("")} aria-label="Effacer la recherche" className="absolute right-2.5 top-1/2 -translate-y-1/2 text-gray-400 hover:text-[#d61353]">
              <X className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>

      <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-100 dark:border-gray-700 shadow-sm overflow-hidden">
        {loading ? (
          <div className="flex flex-col items-center justify-center py-16 gap-3">
            <div className="w-8 h-8 border-4 border-[#d61353]/20 border-t-[#d61353] rounded-full animate-spin" />
            <p className="text-sm text-gray-400">Chargement des factures…</p>
          </div>
        ) : factures.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-16 gap-2">
            <FileText className="w-8 h-8 text-gray-300 dark:text-gray-600" />
            <p className="text-sm text-gray-500 dark:text-gray-400">Aucune facture trouvée</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full tableau-cartes">
              <thead>
                <tr className="border-b border-gray-100 dark:border-gray-700 bg-gray-50/70 dark:bg-gray-700/30">
                  {[
                    { l: "N° facture", a: "text-left" },
                    { l: "Date", a: "text-left" },
                    { l: "Fournisseur", a: "text-left" },
                    { l: "Bénéficiaires", a: "text-left" },
                    { l: "Montant facture", a: "text-right" },
                    { l: "Paiements liés", a: "text-right" },
                    { l: "Actions", a: "text-center" },
                  ].map(({ l, a }) => (
                    <th key={l} className={`px-4 py-3 text-xs font-semibold text-gray-500 dark:text-gray-400 uppercase tracking-wider ${a}`}>{l}</th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-50 dark:divide-gray-700/50">
                {factures.map((f) => {
                  const nbPaiements = f._count.paiements_prestataire + f._count.paiements_superviseur;
                  const ecart = f.montant_total - f.montant_lie;
                  const apercu = f.beneficiaires.slice(0, 2).join(", ");
                  const reste = f.beneficiaires.length - 2;
                  return (
                    <tr key={f.id_facture} className="hover:bg-gray-50/70 dark:hover:bg-gray-700/20 transition-colors cursor-pointer" onClick={() => setOuverte(f.id_facture)}>
                      <td data-titre className="px-4 py-3.5 text-sm font-semibold text-gray-900 dark:text-white whitespace-nowrap">{f.numero_facture}</td>
                      <td data-label="Date" className="px-4 py-3.5 text-sm text-gray-600 dark:text-gray-300 whitespace-nowrap">{new Date(f.date_facture).toLocaleDateString("fr-FR")}</td>
                      <td data-label="Fournisseur" className="px-4 py-3.5 text-sm text-gray-600 dark:text-gray-300">{f.fournisseur_nom || "—"}</td>
                      <td data-label="Bénéficiaires" className="px-4 py-3.5 text-sm text-gray-700 dark:text-gray-200 max-w-[260px]"><div>
                        {f.beneficiaires.length === 0 ? (
                          <span className="text-gray-400">Aucun paiement lié</span>
                        ) : (
                          <span title={f.beneficiaires.join(", ")}>
                            {apercu}
                            {reste > 0 && <span className="text-gray-400"> +{reste} autre{reste > 1 ? "s" : ""}</span>}
                          </span>
                        )}
                        <p className="text-xs text-gray-400">{nbPaiements} paiement{nbPaiements > 1 ? "s" : ""}</p>
                      </div></td>
                      <td data-label="Montant facture" className="px-4 py-3.5 text-sm text-right font-bold text-gray-900 dark:text-white whitespace-nowrap">{formatMoney(f.montant_total)}</td>
                      <td data-label="Paiements liés" className={`px-4 py-3.5 text-sm text-right font-medium whitespace-nowrap ${ecart !== 0 ? "text-amber-600 dark:text-amber-400" : "text-emerald-600"}`} title={ecart !== 0 ? `Écart : ${formatMoney(Math.abs(ecart))}` : "Montants concordants"}>
                        {formatMoney(f.montant_lie)}
                      </td>
                      <td data-actions className="px-4 py-3.5" onClick={(e) => e.stopPropagation()}>
                        <div className="flex items-center justify-center gap-1.5">
                          <button title="Voir les paiements et prestataires" aria-label="Voir les paiements et prestataires" onClick={() => setOuverte(f.id_facture)} className="p-1.5 rounded-lg bg-gray-50 dark:bg-gray-700/50 text-gray-500 dark:text-gray-400 hover:bg-[#d61353]/10 hover:text-[#d61353] transition">
                            <Eye className="w-4 h-4" />
                          </button>
                          {f.fichier_url && (
                            <button type="button" title="Ouvrir le justificatif" aria-label="Ouvrir le justificatif" onClick={() => ouvrirJustificatif(apiClient, f.id_facture)} className="p-1.5 rounded-lg bg-gray-50 dark:bg-gray-700/50 text-gray-500 dark:text-gray-400 hover:bg-[#d61353]/10 hover:text-[#d61353] transition">
                              <ExternalLink className="w-4 h-4" />
                            </button>
                          )}
                          {hasPermission("factures.suppression") && (
                            <button title="Supprimer la facture" aria-label="Supprimer la facture" disabled={suppression === f.id_facture} onClick={() => supprimer(f)} className="p-1.5 rounded-lg bg-red-50 dark:bg-red-900/20 text-red-600 dark:text-red-400 hover:bg-red-100 dark:hover:bg-red-900/40 transition disabled:opacity-50">
                              <Trash2 className="w-4 h-4" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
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

      {ouverte && <FactureDetailModal idFacture={ouverte} onClose={() => setOuverte(null)} />}
    </div>
  );
}
