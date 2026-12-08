"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, usePathname, useSearchParams } from "next/navigation";
import { toast } from "react-toastify";
import { Layers, PlusCircle, Clock, ChevronRight, Search, X } from "lucide-react";
import { useAuth } from "@/app/context/AuthContext";
import { Paginate } from "@/components/Paginate";
import LotPreparationModal from "./LotPreparationModal";
import { BadgeStatutLot, formatDate, formatMoney } from "./outils";

interface Lot {
  id_lot: string;
  reference: string;
  statut: string;
  montant_total: number;
  nb_lignes: number;
  created_at: string;
  valide_le: string | null;
  annule_le: string | null;
  campagne: { id_campagne: string; nom_campagne: string };
  cree_par_nom: string | null;
}

const FILTRES = [
  { valeur: "EN_ATTENTE", libelle: "En attente" },
  { valeur: "PAYE", libelle: "Payés" },
  { valeur: "ANNULE", libelle: "Annulés" },
  { valeur: "", libelle: "Tous" },
];

export default function LotsTable() {
  const { apiClient, hasPermission } = useAuth();
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  // Par défaut on montre ce qui reste à traiter
  const statut = searchParams?.get("statut") ?? "EN_ATTENTE";
  const page = parseInt(searchParams?.get("page") || "1", 10);
  const recherche = searchParams?.get("search") ?? "";
  // Texte tapé, envoyé dans l'URL (donc à l'API) après une courte pause.
  const [saisie, setSaisie] = useState(recherche);

  const [lots, setLots] = useState<Lot[]>([]);
  const [enAttente, setEnAttente] = useState<{ nombre: number; montant: number } | null>(null);
  const [totalPages, setTotalPages] = useState(1);
  const [loading, setLoading] = useState(true);
  const [preparationOuverte, setPreparationOuverte] = useState(false);

  const fetchLots = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams({ page: String(page), limit: "15" });
      if (statut) params.set("statut", statut);
      if (recherche) params.set("search", recherche);
      const res = await apiClient(`/api/paiements/lots?${params.toString()}`);
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Erreur lors du chargement des lots");
      setLots(data.lots || []);
      setEnAttente(data.en_attente || null);
      setTotalPages(data.pagination?.totalPages || 1);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Erreur inconnue");
    } finally {
      setLoading(false);
    }
  }, [apiClient, statut, page, recherche]);

  useEffect(() => {
    fetchLots();
  }, [fetchLots]);

  const changerFiltre = (valeur: string) => {
    const params = new URLSearchParams();
    params.set("statut", valeur);
    params.set("page", "1");
    if (recherche) params.set("search", recherche);
    router.push(`${pathname}?${params.toString()}`);
  };

  // L'URL fait foi (retour arrière, lien partagé) : la saisie suit ses changements.
  useEffect(() => {
    setSaisie((actuelle) => (actuelle.trim() === recherche ? actuelle : recherche));
  }, [recherche]);

  useEffect(() => {
    const valeur = saisie.trim();
    if (valeur === recherche) return;
    const minuteur = setTimeout(() => {
      const params = new URLSearchParams(searchParams?.toString() ?? "");
      if (valeur) params.set("search", valeur);
      else params.delete("search");
      params.set("page", "1");
      router.replace(`${pathname}?${params.toString()}`);
    }, 350);
    return () => clearTimeout(minuteur);
  }, [saisie, recherche, searchParams, pathname, router]);

  return (
    <div className="min-h-screen bg-gray-50 dark:bg-gray-900 p-4 sm:p-6 space-y-5">
      {/* En-tête */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-[#d61353]/10 flex items-center justify-center shrink-0">
            <Layers className="w-5 h-5 text-[#d61353]" />
          </div>
          <div>
            <h1 className="text-lg font-bold text-gray-900 dark:text-white">Paiements groupés</h1>
            <p className="text-xs text-gray-400 dark:text-gray-500">
              Un lot par fichier exporté vers l&apos;application de paiement
            </p>
          </div>
        </div>
        {hasPermission("paiements.lots_export") && (
          <button
            onClick={() => setPreparationOuverte(true)}
            className="flex items-center gap-2 px-4 h-9 bg-[#d61353] hover:bg-[#b01044] rounded-lg transition text-sm text-white font-medium self-start sm:self-auto"
          >
            <PlusCircle className="w-4 h-4" />
            Nouveau paiement groupé
          </button>
        )}
      </div>

      {/* À traiter */}
      {enAttente && enAttente.nombre > 0 && (
        <div className="bg-white dark:bg-gray-800 rounded-xl border border-amber-100 dark:border-amber-900/40 shadow-sm p-4 flex items-center gap-4">
          <div className="w-10 h-10 rounded-full bg-amber-50 dark:bg-amber-900/20 flex items-center justify-center shrink-0">
            <Clock className="w-5 h-5 text-amber-500" />
          </div>
          <div>
            <p className="text-sm font-semibold text-gray-900 dark:text-white">
              {enAttente.nombre} lot{enAttente.nombre > 1 ? "s" : ""} en attente de paiement
            </p>
            <p className="text-xs text-gray-500 dark:text-gray-400">
              {formatMoney(enAttente.montant)} à marquer comme payé une fois le paiement effectué
            </p>
          </div>
        </div>
      )}

      {/* Filtres + recherche */}
      <div className="flex flex-col md:flex-row md:items-center gap-3">
      <div className="inline-flex self-start rounded-xl border border-gray-200 dark:border-gray-700 p-1 bg-white dark:bg-gray-800 text-sm">
        {FILTRES.map((f) => (
          <button
            key={f.libelle}
            onClick={() => changerFiltre(f.valeur)}
            className={`px-3 py-1.5 rounded-lg font-medium transition ${
              statut === f.valeur
                ? "bg-gray-900 text-white dark:bg-white dark:text-gray-900"
                : "text-gray-600 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-700"
            }`}
          >
            {f.libelle}
          </button>
        ))}
      </div>
        <div className="relative flex-1 md:max-w-md">
          <Search className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            value={saisie}
            onChange={(e) => setSaisie(e.target.value)}
            placeholder="Rechercher : référence, campagne, prestataire, numéro MoMo…"
            aria-label="Rechercher un paiement groupé"
            className="w-full h-10 pl-9 pr-9 rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 text-sm text-gray-900 dark:text-white placeholder:text-gray-400 focus:outline-none focus:ring-2 focus:ring-[#d61353]/30"
          />
          {saisie && (
            <button
              type="button"
              onClick={() => setSaisie("")}
              aria-label="Effacer la recherche"
              className="absolute right-2 top-1/2 -translate-y-1/2 p-1 rounded-md text-gray-400 hover:text-gray-600 dark:hover:text-gray-200"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>

      {/* Liste */}
      <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-100 dark:border-gray-700 shadow-sm overflow-hidden">
        {loading ? (
          <div className="flex justify-center py-16">
            <div className="w-8 h-8 border-4 border-[#d61353]/20 border-t-[#d61353] rounded-full animate-spin" />
          </div>
        ) : lots.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-16 gap-2 text-center px-4">
            <Layers className="w-8 h-8 text-gray-300 dark:text-gray-600" />
            <p className="text-sm text-gray-500 dark:text-gray-400">
              {recherche ? `Aucun paiement groupé ne correspond à « ${recherche} ».` : "Aucun paiement groupé ici."}
            </p>
            {!recherche && hasPermission("paiements.lots_export") && (
              <p className="text-xs text-gray-400">
                Cliquez sur « Nouveau paiement groupé » pour exporter les paiements d&apos;une campagne.
              </p>
            )}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full tableau-cartes">
              <thead>
                <tr className="border-b border-gray-100 dark:border-gray-700 bg-gray-50/70 dark:bg-gray-700/30 text-xs font-semibold text-gray-500 dark:text-gray-400 uppercase tracking-wider">
                  <th className="px-4 py-3 text-left">Référence</th>
                  <th className="px-4 py-3 text-left">Campagne</th>
                  <th className="px-4 py-3 text-right">Prestataires</th>
                  <th className="px-4 py-3 text-right">Montant</th>
                  <th className="px-4 py-3 text-left">Exporté</th>
                  <th className="px-4 py-3 text-center">Statut</th>
                  <th className="px-4 py-3" />
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-50 dark:divide-gray-700/50">
                {lots.map((lot) => (
                  <tr
                    key={lot.id_lot}
                    onClick={() => router.push(`/paiements/lots/${lot.id_lot}`)}
                    className="cursor-pointer hover:bg-gray-50/70 dark:hover:bg-gray-700/20 transition-colors"
                  >
                    <td data-titre className="px-4 py-3.5">
                      <Link
                        href={`/paiements/lots/${lot.id_lot}`}
                        onClick={(e) => e.stopPropagation()}
                        className="font-mono text-sm font-medium text-gray-900 dark:text-white hover:underline"
                      >
                        {lot.reference}
                      </Link>
                    </td>
                    <td data-label="Campagne" className="px-4 py-3.5 text-sm text-gray-700 dark:text-gray-300">{lot.campagne.nom_campagne}</td>
                    <td data-label="Prestataires" className="px-4 py-3.5 text-sm text-right tabular-nums text-gray-700 dark:text-gray-300">{lot.nb_lignes}</td>
                    <td data-label="Montant" className="px-4 py-3.5 text-sm text-right font-bold tabular-nums text-gray-900 dark:text-white whitespace-nowrap">
                      {formatMoney(lot.montant_total)}
                    </td>
                    <td data-label="Exporté" className="px-4 py-3.5 text-xs text-gray-500 dark:text-gray-400 whitespace-nowrap"><div>
                      {formatDate(lot.created_at)}
                      {lot.cree_par_nom && <span className="block">par {lot.cree_par_nom}</span>}
                    </div></td>
                    <td data-label="Statut" className="px-4 py-3.5 text-center">
                      <BadgeStatutLot statut={lot.statut} />
                    </td>
                    <td data-masque-mobile className="px-4 py-3.5 text-gray-300">
                      <ChevronRight className="w-4 h-4" />
                    </td>
                  </tr>
                ))}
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

      {preparationOuverte && <LotPreparationModal isOpen onClose={() => setPreparationOuverte(false)} />}
    </div>
  );
}
