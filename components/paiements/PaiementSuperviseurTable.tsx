"use client";

import { useState, useEffect, useCallback } from "react";
import { useAuth } from "@/app/context/AuthContext";
import { toast } from "react-toastify";
import {
  CreditCard,
  Search,
  Filter,
  DollarSign,
  CheckCircle,
  Clock,
  Ban,
  FileText,
  FileCheck,
  UserCheck,
  User,
  Calendar,
  PlusCircle,
  AlertTriangle,
} from "lucide-react";
import { Input } from "@/components/ui/input";
import Link from "next/link";
import { formatMoney } from "./lots/outils";
import AssocierFactureModal from "./AssocierFactureModal";
import PayerSuperviseurModal from "./PayerSuperviseurModal";
import AddPaiementTiersSuperviseurModal from "./AddPaiementTiersSuperviseurModal";
import TropPercuSuperviseurModal from "./TropPercuSuperviseurModal";
import { ouvrirJustificatif } from "./factures/ouvrirJustificatif";

interface PaiementSuperviseurItem {
  id_paiement_superviseur: string;
  id_campagne: string;
  id_superviseur: string;
  tarif_journalier: number;
  nb_jours: number;
  /** Jours de la période prévue (nb_jours = jours déjà acquis, un de plus à chaque minuit) */
  nb_jours_prevus?: number;
  montant_total: number;
  /** Prestation payée avec la supervision (superviseur qui participe aussi), et pénalités retirées */
  montant_prestation?: number;
  sanction_montant?: number;
  /** JOURNALIER : jours × tarif cumulés ; TIERS : montant fixe saisi à la main */
  type?: "JOURNALIER" | "TIERS";
  date_debut: string;
  date_fin: string;
  statut: "EN_ATTENTE" | "PAYE" | "ANNULE";
  date_paiement?: string | null;
  description?: string | null;
  superviseur: {
    id_user: string;
    nom: string;
    prenom: string;
    email: string;
    contact?: string | null;
  };
  campagne: {
    id_campagne: string;
    nom_campagne: string;
    date_debut: string;
    date_fin: string;
    status: string;
    service?: { nom: string };
    client?: { nom: string; entreprise?: string | null };
  };
  facture?: {
    id_facture: string;
    numero_facture: string;
    fichier_url: string | null;
  } | null;
}

export default function PaiementSuperviseurTable() {
  const { apiClient, hasPermission } = useAuth();
  const peutGerer = hasPermission("paiements.ecriture");
  const peutAssocierFacture = hasPermission("factures.ecriture");
  const peutCreerTiers = hasPermission("paiements.creation");
  const [isTiersModalOpen, setIsTiersModalOpen] = useState(false);

  const [paiements, setPaiements] = useState<PaiementSuperviseurItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [statutFilter, setStatutFilter] = useState("all");
  const [totalMontant, setTotalMontant] = useState(0);

  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [isFactureModalOpen, setIsFactureModalOpen] = useState(false);
  const [paiementAPayer, setPaiementAPayer] = useState<PaiementSuperviseurItem | null>(null);
  const [paiementTropPercu, setPaiementTropPercu] = useState<PaiementSuperviseurItem | null>(null);

  const fetchPaiements = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams({ limit: "50" });
      if (statutFilter !== "all") params.append("statut", statutFilter);
      if (search.trim()) params.append("search", search.trim());

      const res = await apiClient(`/api/paiements-superviseur?${params.toString()}`);
      if (!res.ok) throw new Error("Erreur lors du chargement des paiements superviseur");

      const data = await res.json();
      setPaiements(data.paiements || []);
      setTotalMontant(data.totaux?.totalMontant || 0);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Erreur inconnue");
    } finally {
      setLoading(false);
    }
  }, [apiClient, statutFilter, search]);

  useEffect(() => {
    fetchPaiements();
  }, [fetchPaiements]);

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const isAllSelected = paiements.length > 0 && paiements.every((p) => selectedIds.has(p.id_paiement_superviseur));

  const toggleSelectAll = () => {
    if (isAllSelected) {
      setSelectedIds(new Set());
    } else {
      setSelectedIds(new Set(paiements.map((p) => p.id_paiement_superviseur)));
    }
  };

  const selectedList = paiements
    .filter((p) => selectedIds.has(p.id_paiement_superviseur))
    .map((p) => ({
      id: p.id_paiement_superviseur,
      montant: p.montant_total,
      label: `${p.superviseur.prenom} ${p.superviseur.nom} - ${p.campagne.nom_campagne}`,
      type: "superviseur" as const,
    }));

  const selectedTotal = selectedList.reduce((acc, p) => acc + p.montant, 0);

  const ouvrirPaiement = (id: string) => {
    if (!peutGerer) return;
    const p = paiements.find((x) => x.id_paiement_superviseur === id);
    if (p) setPaiementAPayer(p);
  };

  const getStatutBadge = (statut: string) => {
    switch (statut) {
      case "PAYE":
        return (
          <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-emerald-50 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-400">
            Payé
          </span>
        );
      case "ANNULE":
        return (
          <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-gray-100 text-gray-600 dark:bg-gray-700 dark:text-gray-400">
            Annulé
          </span>
        );
      default:
        return (
          <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-amber-50 text-amber-700 dark:bg-amber-900/30 dark:text-amber-400">
            En attente
          </span>
        );
    }
  };

  return (
    <div className="p-4 sm:p-6 space-y-4">
      {/* En-tête */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <h1 className="text-xl font-bold text-gray-900 dark:text-white flex items-center gap-2">
            <UserCheck className="w-5 h-5 text-[#d61353]" />
            Paiements superviseurs
          </h1>
          <p className="text-xs text-gray-500 dark:text-gray-400">
            Forfaits journaliers de chaque superviseur assigné à une campagne, et paiements tiers
          </p>
        </div>

        <div className="flex items-center gap-3 max-sm:w-full max-sm:flex-col max-sm:items-stretch">
        {peutCreerTiers && (
          <button
            onClick={() => setIsTiersModalOpen(true)}
            className="flex items-center justify-center gap-2 px-4 py-2 text-sm rounded-lg bg-[#d61353] hover:bg-[#b01044] text-white font-medium shadow-sm transition max-sm:h-11"
          >
            <PlusCircle className="w-4 h-4" />
            Créer un paiement tiers
          </button>
        )}

        <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-100 dark:border-gray-700 px-4 py-2 shadow-sm flex items-center gap-3">
          <div className="w-8 h-8 rounded-lg bg-[#d61353]/10 flex items-center justify-center">
            <DollarSign className="w-4 h-4 text-[#d61353]" />
          </div>
          <div>
            <p className="text-[10px] uppercase font-semibold text-gray-400">Total affiché</p>
            <p className="text-sm font-bold text-gray-900 dark:text-white">{formatMoney(totalMontant)}</p>
          </div>
        </div>
        </div>
      </div>

      {/* Barre de filtres */}
      <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-100 dark:border-gray-700 shadow-sm p-4 flex flex-wrap items-center gap-3">
        <div className="flex items-center gap-2 shrink-0">
          <Filter className="w-4 h-4 text-gray-400" />
          <select
            value={statutFilter}
            onChange={(e) => setStatutFilter(e.target.value)}
            className="h-9 text-sm border border-gray-200 dark:border-gray-600 rounded-lg px-2.5 bg-white dark:bg-gray-700 text-gray-900 dark:text-white focus:border-[#d61353] focus:outline-none"
          >
            <option value="all">Tous les statuts</option>
            <option value="EN_ATTENTE">En attente</option>
            <option value="PAYE">Payés</option>
            <option value="ANNULE">Annulés</option>
          </select>
        </div>

        <div className="relative flex-1 min-w-[200px]">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
          <Input
            placeholder="Superviseur, campagne..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="pl-9 h-9 bg-white dark:bg-gray-700 border-gray-200 dark:border-gray-600 text-sm"
          />
        </div>
      </div>

      {/* Table */}
      <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-100 dark:border-gray-700 shadow-sm overflow-hidden">
        {loading ? (
          <div className="flex flex-col items-center justify-center py-16 gap-3">
            <div className="w-8 h-8 border-4 border-[#d61353]/20 border-t-[#d61353] rounded-full animate-spin" />
            <p className="text-sm text-gray-400">Chargement des paiements superviseur...</p>
          </div>
        ) : paiements.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-16 gap-3">
            <div className="w-14 h-14 rounded-2xl bg-gray-100 dark:bg-gray-700 flex items-center justify-center">
              <UserCheck className="w-7 h-7 text-gray-300 dark:text-gray-500" />
            </div>
            <p className="text-sm text-gray-500 dark:text-gray-400">Aucun paiement superviseur trouvé</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            {/* Mobile : l'en-tête du tableau (et sa case « tout sélectionner ») est masqué en mode cartes */}
            {peutAssocierFacture && (
              <label className="md:hidden flex items-center gap-3 mx-3 mt-3 px-4 min-h-11 rounded-xl border border-gray-100 dark:border-gray-700 bg-gray-50 dark:bg-gray-900/40 text-sm font-medium text-gray-700 dark:text-gray-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={isAllSelected}
                  onChange={toggleSelectAll}
                  className="w-5 h-5 rounded border-gray-300 dark:border-gray-600 text-[#d61353] focus:ring-[#d61353]"
                />
                Tout sélectionner sur cette page
              </label>
            )}
            <table className="min-w-full tableau-cartes">
              <thead>
                <tr className="border-b border-gray-100 dark:border-gray-700 bg-gray-50/70 dark:bg-gray-700/30">
                  {peutAssocierFacture && (
                  <th className="px-4 py-3 text-center w-10">
                    <input
                      type="checkbox"
                      checked={isAllSelected}
                      onChange={toggleSelectAll}
                      className="rounded border-gray-300 dark:border-gray-600 text-[#d61353] focus:ring-[#d61353] cursor-pointer"
                      title="Tout sélectionner"
                    />
                  </th>
                  )}
                  <th className="px-4 py-3 text-left text-xs font-semibold text-gray-500 uppercase">Superviseur</th>
                  <th className="px-4 py-3 text-left text-xs font-semibold text-gray-500 uppercase">Campagne</th>
                  <th className="px-4 py-3 text-left text-xs font-semibold text-gray-500 uppercase">Période</th>
                  <th className="px-4 py-3 text-right text-xs font-semibold text-gray-500 uppercase">Tarif/j</th>
                  <th className="px-4 py-3 text-right text-xs font-semibold text-gray-500 uppercase">Jours</th>
                  <th className="px-4 py-3 text-right text-xs font-semibold text-gray-500 uppercase">Total</th>
                  <th className="px-4 py-3 text-center text-xs font-semibold text-gray-500 uppercase">Facture</th>
                  <th className="px-4 py-3 text-center text-xs font-semibold text-gray-500 uppercase">Statut</th>
                  <th className="px-4 py-3 text-center text-xs font-semibold text-gray-500 uppercase">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-50 dark:divide-gray-700/50">
                {paiements.map((p) => (
                  <tr
                    key={p.id_paiement_superviseur}
                    className={`hover:bg-gray-50/70 dark:hover:bg-gray-700/20 transition-colors ${
                      selectedIds.has(p.id_paiement_superviseur) ? "bg-[#d61353]/5 dark:bg-[#d61353]/10" : ""
                    }`}
                  >
                    {peutAssocierFacture && (
                    <td data-selection className="px-4 py-3.5 text-center">
                      <input
                        type="checkbox"
                        checked={selectedIds.has(p.id_paiement_superviseur)}
                        onChange={() => toggleSelect(p.id_paiement_superviseur)}
                        className="rounded border-gray-300 dark:border-gray-600 text-[#d61353] focus:ring-[#d61353] cursor-pointer"
                      />
                    </td>
                    )}
                    <td data-titre className="px-4 py-3.5">
                      <div className="flex items-center gap-2.5">
                        <div className="w-8 h-8 rounded-full bg-blue-50 dark:bg-blue-900/20 flex items-center justify-center shrink-0">
                          <User className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                        </div>
                        <div>
                          <p className="text-sm font-medium text-gray-900 dark:text-white">
                            {p.superviseur.prenom} {p.superviseur.nom}
                          </p>
                          <p className="text-xs text-gray-400">{p.superviseur.email}</p>
                        </div>
                      </div>
                    </td>
                    <td data-label="Campagne" className="px-4 py-3.5"><div>
                      <Link
                        href={`/campagnes/${p.campagne.id_campagne}`}
                        className="text-sm font-medium text-gray-900 dark:text-white hover:underline"
                      >
                        {p.campagne.nom_campagne}
                      </Link>
                      {p.campagne.service && (
                        <p className="text-xs text-gray-400">{p.campagne.service.nom}</p>
                      )}
                      {p.type === "TIERS" && (
                        <p className="mt-1 flex items-center gap-1.5 text-xs text-gray-500 dark:text-gray-400">
                          <span className="inline-flex items-center px-2 py-0.5 rounded-full font-medium bg-purple-50 text-purple-700 dark:bg-purple-900/30 dark:text-purple-300">
                            Tiers
                          </span>
                          {p.description && <span className="truncate max-w-[200px]" title={p.description}>{p.description}</span>}
                        </p>
                      )}
                      {p.description?.includes("Trop-perçu à régulariser") && (
                        <p className="mt-1">
                          <span
                            title={p.description}
                            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium bg-amber-50 text-amber-700 dark:bg-amber-900/30 dark:text-amber-300 cursor-help"
                          >
                            <AlertTriangle className="w-3 h-3" />
                            Trop-perçu à régulariser
                          </span>
                        </p>
                      )}
                    </div></td>
                    <td data-label="Période" className="px-4 py-3.5 text-xs text-gray-600 dark:text-gray-300 whitespace-nowrap">
                      {new Date(p.date_debut).toLocaleDateString("fr-FR")} →{" "}
                      {new Date(p.date_fin).toLocaleDateString("fr-FR")}
                    </td>
                    <td data-label="Tarif/j" className="px-4 py-3.5 text-sm text-right font-medium text-gray-700 dark:text-gray-300 whitespace-nowrap">
                      {p.type === "TIERS" ? <span className="text-gray-400">—</span> : formatMoney(p.tarif_journalier)}
                    </td>
                    <td data-label="Jours" className="px-4 py-3.5 text-sm text-right font-bold text-gray-700 dark:text-gray-300">
                      {p.type === "TIERS" ? (
                        <span className="font-normal text-gray-400">—</span>
                      ) : p.statut === "EN_ATTENTE" && (p.nb_jours_prevus ?? p.nb_jours) > p.nb_jours ? (
                        <span title="Jours acquis / jours prévus : un jour de plus est ajouté à la fin de chaque journée">
                          {p.nb_jours} <span className="font-normal text-gray-400">/ {p.nb_jours_prevus} j</span>
                        </span>
                      ) : (
                        <>{p.nb_jours} j</>
                      )}
                    </td>
                    <td data-label="Total" className="px-4 py-3.5 text-sm text-right font-bold text-gray-900 dark:text-white whitespace-nowrap">
                      <div>
                        {formatMoney(p.montant_total)}
                        {(p.montant_prestation ?? 0) > 0 && (
                          <p className="text-xs font-normal text-gray-500 dark:text-gray-400">
                            Supervision {formatMoney(p.nb_jours * p.tarif_journalier)}
                            <br />+ Prestation {formatMoney(p.montant_prestation ?? 0)}
                            {(p.sanction_montant ?? 0) > 0 && <><br />− Pénalités {formatMoney(p.sanction_montant ?? 0)}</>}
                          </p>
                        )}
                      </div>
                    </td>
                    <td data-label="Facture" className="px-4 py-3.5 text-center">
                      {p.facture ? (
                        p.facture.fichier_url ? (
                          <button
                            type="button"
                            onClick={() => ouvrirJustificatif(apiClient, p.facture!.id_facture)}
                            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium bg-blue-50 text-blue-700 dark:bg-blue-900/30 dark:text-blue-300 hover:underline max-w-[120px] truncate"
                          >
                            <FileText className="w-3 h-3 shrink-0" />
                            <span className="truncate">{p.facture.numero_facture}</span>
                          </button>
                        ) : (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium bg-gray-100 text-gray-700 dark:bg-gray-700 dark:text-gray-300">
                            <FileText className="w-3 h-3 shrink-0" />
                            {p.facture.numero_facture}
                          </span>
                        )
                      ) : (
                        <span className="text-xs text-gray-400">—</span>
                      )}
                    </td>
                    <td data-label="Statut" className="px-4 py-3.5 text-center">{getStatutBadge(p.statut)}</td>
                    <td data-actions className="px-4 py-3.5 text-center">
                      {peutGerer && p.statut === "EN_ATTENTE" && (
                        <button
                          onClick={() => ouvrirPaiement(p.id_paiement_superviseur)}
                          disabled={p.type !== "TIERS" && p.nb_jours === 0}
                          title={
                            p.type === "TIERS"
                              ? "Marquer comme payé (montant fixe)"
                              : p.nb_jours === 0
                                ? "Aucun jour acquis pour l'instant (le premier jour est dû à la fin de la journée)"
                                : "Marquer comme payé (jours acquis)"
                          }
                          aria-label="Marquer comme payé"
                          className="p-1.5 rounded-lg bg-emerald-50 dark:bg-emerald-900/20 text-emerald-600 dark:text-emerald-400 hover:bg-emerald-100 dark:hover:bg-emerald-900/40 transition disabled:opacity-50 disabled:cursor-not-allowed"
                        >
                          <DollarSign className="w-4 h-4" />
                        </button>
                      )}
                      {peutGerer && p.statut === "PAYE" && (
                        <button
                          onClick={() => setPaiementTropPercu(p)}
                          title="Signaler un trop-perçu (le superviseur a reçu plus que prévu)"
                          aria-label="Signaler un trop-perçu"
                          className="p-1.5 rounded-lg bg-amber-50 dark:bg-amber-900/20 text-amber-600 dark:text-amber-400 hover:bg-amber-100 dark:hover:bg-amber-900/40 transition"
                        >
                          <AlertTriangle className="w-4 h-4" />
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Barre d'action flottante pour la sélection */}
      {peutAssocierFacture && selectedIds.size > 0 && (
        <div className="fixed bottom-6 max-md:bottom-[calc(4.5rem+env(safe-area-inset-bottom))] left-1/2 -translate-x-1/2 z-40 bg-gray-900 text-white px-5 py-3 rounded-2xl shadow-2xl flex items-center gap-4 border border-gray-700">
          <div className="flex items-center gap-2">
            <span className="w-6 h-6 rounded-full bg-[#d61353] text-white text-xs font-bold flex items-center justify-center">
              {selectedIds.size}
            </span>
            <span className="text-sm font-medium">
              sélectionné(s) • Total : <b>{formatMoney(selectedTotal)}</b>
            </span>
          </div>

          <div className="h-4 w-px bg-gray-700" />

          <div className="flex items-center gap-2">
            <button
              onClick={() => setIsFactureModalOpen(true)}
              className="flex items-center gap-1.5 px-3.5 py-1.5 bg-[#d61353] hover:bg-[#b01044] text-white text-xs font-semibold rounded-lg shadow-sm transition"
            >
              <FileCheck className="w-3.5 h-3.5" />
              Associer une facture
            </button>

            <button
              onClick={() => setSelectedIds(new Set())}
              className="px-2.5 py-1.5 text-xs text-gray-400 hover:text-white transition"
            >
              Désélectionner
            </button>
          </div>
        </div>
      )}

      {/* Modal associer facture */}
      {isFactureModalOpen && (
        <AssocierFactureModal
          isOpen={isFactureModalOpen}
          onClose={() => setIsFactureModalOpen(false)}
          selectedPaiements={selectedList}
          onSuccess={() => {
            setSelectedIds(new Set());
            fetchPaiements();
          }}
        />
      )}

      {isTiersModalOpen && (
        <AddPaiementTiersSuperviseurModal
          isOpen={isTiersModalOpen}
          onClose={() => setIsTiersModalOpen(false)}
          onSuccess={fetchPaiements}
        />
      )}

      {paiementAPayer && (
        <PayerSuperviseurModal
          paiement={paiementAPayer}
          onClose={() => setPaiementAPayer(null)}
          onSuccess={fetchPaiements}
        />
      )}

      {paiementTropPercu && (
        <TropPercuSuperviseurModal
          paiement={paiementTropPercu}
          onClose={() => setPaiementTropPercu(null)}
          onSuccess={fetchPaiements}
        />
      )}
    </div>
  );
}

