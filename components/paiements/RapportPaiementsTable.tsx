"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "react-toastify";
import { ClipboardList, Download, RefreshCw } from "lucide-react";
import { useAuth } from "@/app/context/AuthContext";
import { jourBenin } from "@/lib/utils/dateHeureBenin";
import { formatMoney } from "./lots/outils";

type StatutLigne = "PAYE" | "PARTIEL" | "EN_ATTENTE";

interface LigneRapport {
  id_campagne: string;
  nom_campagne: string;
  est_racine: boolean;
  nb_prestataires: number;
  nb_payes: number;
  nb_restants: number;
  superviseur: { id_user: string; nom: string; prenom: string } | null;
  montant_a_payer_superviseur: number;
  montant_paye_superviseur: number;
  montant_paye_prestataires: number;
  total: number;
  statut: StatutLigne;
}

interface SousTotal {
  nb_prestataires: number;
  nb_payes: number;
  nb_restants: number;
  montant_a_payer_superviseur: number;
  montant_paye_superviseur: number;
  montant_paye_prestataires: number;
  total: number;
}

interface GroupeRapport {
  id_campagne_racine: string;
  nom_campagne: string;
  lignes: LigneRapport[];
  sous_total: SousTotal;
}

interface Rapport {
  periode: { debut: string; fin: string };
  groupes: GroupeRapport[];
  total_general: SousTotal;
}

const BADGE_STATUT: Record<StatutLigne, { libelle: string; classe: string }> = {
  PAYE: { libelle: "Payé", classe: "bg-emerald-50 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-400 ring-1 ring-emerald-200 dark:ring-emerald-800" },
  PARTIEL: { libelle: "Partiel", classe: "bg-amber-50 text-amber-700 dark:bg-amber-900/30 dark:text-amber-400 ring-1 ring-amber-200 dark:ring-amber-800" },
  EN_ATTENTE: { libelle: "En attente", classe: "bg-gray-100 text-gray-600 dark:bg-gray-700 dark:text-gray-400 ring-1 ring-gray-200 dark:ring-gray-600" },
};

const MS_JOUR = 86_400_000;

/** Les 30 derniers jours jusqu'à aujourd'hui, en jours "AAAA-MM-JJ" à l'heure du Bénin. */
function periodeParDefaut() {
  const maintenant = Date.now();
  return { debut: jourBenin(new Date(maintenant - 30 * MS_JOUR)), fin: jourBenin(new Date(maintenant)) };
}

/** Message à afficher si la période saisie est inutilisable, sinon null. */
function erreurPeriode(debut: string, fin: string): string | null {
  if (!debut || !fin) return "Choisissez une date de début et une date de fin.";
  // Format AAAA-MM-JJ : la comparaison de chaînes suit l'ordre chronologique.
  if (debut > fin) return "La date de début doit être avant (ou égale à) la date de fin.";
  return null;
}

export default function RapportPaiementsTable() {
  const { apiClient } = useAuth();
  const [defaut] = useState(periodeParDefaut);
  const [dateDebut, setDateDebut] = useState(defaut.debut);
  const [dateFin, setDateFin] = useState(defaut.fin);
  const [rapport, setRapport] = useState<Rapport | null>(null);
  const [loading, setLoading] = useState(true);
  const [isExporting, setIsExporting] = useState(false);
  // Numéro de la dernière requête lancée : une réponse plus ancienne arrivée en retard est ignorée,
  // pour que le tableau corresponde toujours aux dates sélectionnées.
  const requeteCourante = useRef(0);

  const messagePeriode = erreurPeriode(dateDebut, dateFin);

  const charger = useCallback(async () => {
    const numero = ++requeteCourante.current;
    if (erreurPeriode(dateDebut, dateFin)) {
      setRapport(null);
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const params = new URLSearchParams({ date_debut: dateDebut, date_fin: dateFin });
      const res = await apiClient(`/api/paiements/rapport?${params.toString()}`);
      const data = await res.json();
      if (numero !== requeteCourante.current) return;
      if (!res.ok) throw new Error(data.error || "Erreur lors du chargement du rapport");
      setRapport(data);
    } catch (err) {
      if (numero !== requeteCourante.current) return;
      setRapport(null);
      toast.error(err instanceof Error ? err.message : "Erreur lors du chargement du rapport");
    } finally {
      if (numero === requeteCourante.current) setLoading(false);
    }
  }, [apiClient, dateDebut, dateFin]);

  useEffect(() => {
    charger();
  }, [charger]);

  const handleExport = async () => {
    if (messagePeriode) return;
    setIsExporting(true);
    try {
      const params = new URLSearchParams({ date_debut: dateDebut, date_fin: dateFin });
      const res = await apiClient(`/api/paiements/rapport/export?${params.toString()}`);
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.error || "Erreur lors de l'export");
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `rapport_paiements_${dateDebut}_${dateFin}.xlsx`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Erreur lors de l'export");
    } finally {
      setIsExporting(false);
    }
  };

  return (
    <div className="min-h-screen bg-gray-50 dark:bg-gray-900 p-4 sm:p-6 space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-[#d61353]/10 flex items-center justify-center shrink-0">
            <ClipboardList className="w-5 h-5 text-[#d61353]" />
          </div>
          <div>
            <h1 className="text-lg font-bold text-gray-900 dark:text-white">Rapport d&apos;état des paiements</h1>
            <p className="text-xs text-gray-400 dark:text-gray-500">
              Toutes les campagnes actives sur la période, regroupées par campagne mère
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={handleExport}
            disabled={isExporting || loading || !rapport || !!messagePeriode}
            className="flex items-center gap-2 px-4 h-9 border border-gray-200 dark:border-gray-700 rounded-lg hover:bg-gray-50 dark:hover:bg-gray-800 transition text-sm text-gray-600 dark:text-gray-300 font-medium disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {isExporting ? (
              <>
                <span className="w-4 h-4 border-2 border-gray-300 border-t-[#d61353] rounded-full animate-spin" />
                Export en cours...
              </>
            ) : (
              <>
                <Download className="w-4 h-4" />
                Exporter (.xlsx)
              </>
            )}
          </button>
        </div>
      </div>

      <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-100 dark:border-gray-700 shadow-sm p-4">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs font-medium text-gray-500 dark:text-gray-400 whitespace-nowrap">Période :</span>
          <div className="flex items-center gap-1.5">
            <span className="text-xs text-gray-400">Du</span>
            <input
              type="date"
              value={dateDebut}
              max={dateFin || undefined}
              onChange={(e) => setDateDebut(e.target.value)}
              className="h-8 text-sm border border-gray-200 dark:border-gray-600 rounded-lg px-2 bg-white dark:bg-gray-700 text-gray-900 dark:text-white focus:border-[#d61353] focus:outline-none"
            />
          </div>
          <div className="flex items-center gap-1.5">
            <span className="text-xs text-gray-400">au</span>
            <input
              type="date"
              value={dateFin}
              min={dateDebut || undefined}
              onChange={(e) => setDateFin(e.target.value)}
              className="h-8 text-sm border border-gray-200 dark:border-gray-600 rounded-lg px-2 bg-white dark:bg-gray-700 text-gray-900 dark:text-white focus:border-[#d61353] focus:outline-none"
            />
          </div>
          <button
            onClick={charger}
            disabled={loading || !!messagePeriode}
            className="flex items-center gap-1.5 px-3 h-8 text-xs font-medium border border-gray-200 dark:border-gray-600 rounded-lg hover:bg-gray-50 dark:hover:bg-gray-700 transition disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
            Actualiser
          </button>
        </div>
        {messagePeriode && (
          <p className="mt-2 text-xs font-medium text-amber-600 dark:text-amber-400">{messagePeriode}</p>
        )}
      </div>

      {messagePeriode ? (
        <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-100 dark:border-gray-700 shadow-sm p-10 text-center text-sm text-gray-400">
          Corrigez la période pour afficher le rapport.
        </div>
      ) : loading ? (
        <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-100 dark:border-gray-700 shadow-sm p-10 text-center text-sm text-gray-400">
          Chargement...
        </div>
      ) : !rapport || rapport.groupes.length === 0 ? (
        <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-100 dark:border-gray-700 shadow-sm p-10 text-center text-sm text-gray-400">
          Aucune campagne active sur cette période.
        </div>
      ) : (
        <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-100 dark:border-gray-700 shadow-sm overflow-x-auto">
          <table className="w-full text-sm tableau-cartes">
            <thead className="bg-gray-50 dark:bg-gray-900/40 border-b border-gray-100 dark:border-gray-700">
              <tr>
                {[
                  { label: "Campagne / Motif", align: "text-left" },
                  { label: "Prestataires", align: "text-center" },
                  { label: "Payés", align: "text-center" },
                  { label: "Restants", align: "text-center" },
                  { label: "Superviseur", align: "text-left" },
                  { label: "À payer sup.", align: "text-right" },
                  { label: "Payé sup.", align: "text-right" },
                  { label: "Payé prestataires", align: "text-right" },
                  { label: "Total", align: "text-right" },
                  { label: "Statut", align: "text-center" },
                ].map(({ label, align }) => (
                  <th key={label} className={`px-4 py-3 text-xs font-semibold text-gray-500 dark:text-gray-400 uppercase tracking-wider ${align}`}>
                    {label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-50 dark:divide-gray-700/50">
              {rapport.groupes.map((groupe) => (
                <GroupeLignes key={groupe.id_campagne_racine} groupe={groupe} />
              ))}
            </tbody>
            <tfoot>
              <tr data-total className="bg-gray-100 dark:bg-gray-900/60 font-bold text-gray-900 dark:text-white">
                <td data-titre className="px-4 py-3" colSpan={1}>TOTAL GÉNÉRAL</td>
                <td data-label="Prestataires" className="px-4 py-3 text-center">{rapport.total_general.nb_prestataires}</td>
                <td data-label="Payés" className="px-4 py-3 text-center">{rapport.total_general.nb_payes}</td>
                <td data-label="Restants" className="px-4 py-3 text-center">{rapport.total_general.nb_restants}</td>
                <td data-label="Superviseur" className="px-4 py-3" />
                <td data-label="À payer sup." className="px-4 py-3 text-right">{formatMoney(rapport.total_general.montant_a_payer_superviseur)}</td>
                <td data-label="Payé sup." className="px-4 py-3 text-right">{formatMoney(rapport.total_general.montant_paye_superviseur)}</td>
                <td data-label="Payé prestataires" className="px-4 py-3 text-right">{formatMoney(rapport.total_general.montant_paye_prestataires)}</td>
                <td data-label="Total" className="px-4 py-3 text-right">{formatMoney(rapport.total_general.total)}</td>
                <td data-label="Statut" className="px-4 py-3" />
              </tr>
            </tfoot>
          </table>
        </div>
      )}
    </div>
  );
}

function GroupeLignes({ groupe }: { groupe: GroupeRapport }) {
  return (
    <>
      <tr data-intertitre className="bg-[#d61353]/5 dark:bg-[#d61353]/10">
        <td colSpan={10} className="px-4 py-2 text-sm font-bold text-[#d61353]">
          {groupe.nom_campagne}
        </td>
      </tr>
      {groupe.lignes.map((ligne) => {
        const badge = BADGE_STATUT[ligne.statut];
        return (
          <tr key={ligne.id_campagne} className="hover:bg-gray-50 dark:hover:bg-gray-700/30">
            <td data-titre className="px-4 py-2.5 pl-8 text-gray-700 dark:text-gray-300">{ligne.nom_campagne}</td>
            <td data-label="Prestataires" className="px-4 py-2.5 text-center text-gray-700 dark:text-gray-300">{ligne.nb_prestataires}</td>
            <td data-label="Payés" className="px-4 py-2.5 text-center text-gray-700 dark:text-gray-300">{ligne.nb_payes}</td>
            <td data-label="Restants" className="px-4 py-2.5 text-center">
              <span className={ligne.nb_restants > 0 ? "text-amber-600 dark:text-amber-400 font-medium" : "text-gray-400"}>
                {ligne.nb_restants}
              </span>
            </td>
            <td data-label="Superviseur" className="px-4 py-2.5 text-gray-700 dark:text-gray-300">
              {ligne.superviseur ? `${ligne.superviseur.nom} ${ligne.superviseur.prenom}` : "—"}
            </td>
            <td data-label="À payer sup." className="px-4 py-2.5 text-right text-gray-700 dark:text-gray-300">{formatMoney(ligne.montant_a_payer_superviseur)}</td>
            <td data-label="Payé sup." className="px-4 py-2.5 text-right text-gray-700 dark:text-gray-300">{formatMoney(ligne.montant_paye_superviseur)}</td>
            <td data-label="Payé prestataires" className="px-4 py-2.5 text-right text-gray-700 dark:text-gray-300">{formatMoney(ligne.montant_paye_prestataires)}</td>
            <td data-label="Total" className="px-4 py-2.5 text-right font-semibold text-gray-900 dark:text-white">{formatMoney(ligne.total)}</td>
            <td data-label="Statut" className="px-4 py-2.5 text-center">
              <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium whitespace-nowrap ${badge.classe}`}>
                {badge.libelle}
              </span>
            </td>
          </tr>
        );
      })}
      <tr data-total className="bg-gray-50 dark:bg-gray-900/30 font-semibold text-gray-700 dark:text-gray-200 text-xs">
        <td data-titre className="px-4 py-2 pl-8">Sous-total ({groupe.lignes.length} campagne{groupe.lignes.length > 1 ? "s" : ""})</td>
        <td data-label="Prestataires" className="px-4 py-2 text-center">{groupe.sous_total.nb_prestataires}</td>
        <td data-label="Payés" className="px-4 py-2 text-center">{groupe.sous_total.nb_payes}</td>
        <td data-label="Restants" className="px-4 py-2 text-center">{groupe.sous_total.nb_restants}</td>
        <td data-label="Superviseur" className="px-4 py-2" />
        <td data-label="À payer sup." className="px-4 py-2 text-right">{formatMoney(groupe.sous_total.montant_a_payer_superviseur)}</td>
        <td data-label="Payé sup." className="px-4 py-2 text-right">{formatMoney(groupe.sous_total.montant_paye_superviseur)}</td>
        <td data-label="Payé prestataires" className="px-4 py-2 text-right">{formatMoney(groupe.sous_total.montant_paye_prestataires)}</td>
        <td data-label="Total" className="px-4 py-2 text-right">{formatMoney(groupe.sous_total.total)}</td>
        <td data-label="Statut" className="px-4 py-2" />
      </tr>
    </>
  );
}
