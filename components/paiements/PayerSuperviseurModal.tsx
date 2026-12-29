"use client";

import { useEffect, useRef, useState } from "react";
import { toast } from "react-toastify";
import { X, CheckCircle } from "lucide-react";
import { useAuth } from "@/app/context/AuthContext";
import { Input } from "@/components/ui/input";
import { formatMoney } from "./lots/outils";
import { etatLigneBudget, type InfosBudget } from "@/lib/business/budgetPaiement";

interface Props {
  paiement: {
    id_paiement_superviseur: string;
    nb_jours: number;
    nb_jours_prevus?: number;
    tarif_journalier: number;
    montant_total: number;
    montant_prestation?: number;
    sanction_montant?: number;
    type?: "JOURNALIER" | "TIERS";
    description?: string | null;
    superviseur: { nom: string; prenom: string };
    campagne: { nom_campagne: string };
  };
  onClose: () => void;
  onSuccess: () => void;
}

/** Règlement d'un paiement superviseur via Proforma : choix de la caisse (+ ligne de budget si la
 * proforma de la campagne mère en a un), comme pour un paiement prestataire ou un lot. */
export default function PayerSuperviseurModal({ paiement, onClose, onSuccess }: Props) {
  const { apiClient } = useAuth();
  const [caisses, setCaisses] = useState<{ id: number; name: string }[]>([]);
  const [chargementCaisses, setChargementCaisses] = useState(true);
  const [cashRegisterId, setCashRegisterId] = useState("");
  const [budget, setBudget] = useState<InfosBudget | null>(null);
  const [erreurBudget, setErreurBudget] = useState<string | null>(null);
  const [ligneBudgetId, setLigneBudgetId] = useState("");
  const [moyenPaiement, setMoyenPaiement] = useState("MOBILE_MONEY");
  const [reference, setReference] = useState("");
  const [envoi, setEnvoi] = useState(false);
  const envoiEnCours = useRef(false);

  useEffect(() => {
    (async () => {
      try {
        const res = await apiClient("/api/paiements/cash-registers");
        const data = await res.json();
        if (!res.ok) throw new Error(data.error);
        setCaisses(data.cashRegisters || []);
      } catch {
        toast.error("Impossible de charger la liste des caisses");
      } finally {
        setChargementCaisses(false);
      }
    })();
  }, [apiClient]);

  useEffect(() => {
    (async () => {
      try {
        const res = await apiClient(`/api/paiements-superviseur/${paiement.id_paiement_superviseur}/budget`);
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || "Impossible de charger le budget de la campagne");
        setBudget(data);
      } catch (err) {
        setErreurBudget(err instanceof Error ? err.message : "Impossible de charger le budget de la campagne");
      }
    })();
  }, [apiClient, paiement.id_paiement_superviseur]);

  const { ligneObligatoire, blocage } = etatLigneBudget(budget);
  const pret = !erreurBudget && !blocage && (!ligneObligatoire || !!ligneBudgetId);

  const payer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (envoiEnCours.current) return;
    envoiEnCours.current = true;
    setEnvoi(true);
    try {
      const res = await apiClient(`/api/paiements-superviseur/${paiement.id_paiement_superviseur}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          statut: "PAYE",
          cashRegisterId: parseInt(cashRegisterId, 10),
          ligneBudgetId: ligneObligatoire ? ligneBudgetId : undefined,
          moyenPaiement: moyenPaiement || undefined,
          reference: reference.trim() || undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || data.message || "Validation impossible");
      toast.success(data.message || "Paiement superviseur marqué comme payé");
      onSuccess();
      onClose();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Validation impossible");
    } finally {
      envoiEnCours.current = false;
      setEnvoi(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-[60] p-4 max-sm:items-end max-sm:p-0">
      <div className="bg-white dark:bg-gray-900 rounded-2xl shadow-2xl max-w-md w-full max-h-[90vh] overflow-y-auto max-sm:w-full max-sm:mx-0 max-sm:rounded-b-none max-sm:max-h-[92dvh] max-sm:border-b-[length:env(safe-area-inset-bottom)] max-sm:border-b-transparent max-sm:animate-in max-sm:slide-in-from-bottom max-sm:duration-200">
        <div className="flex justify-between items-center p-6 border-b border-gray-100 dark:border-gray-800">
          <h3 className="text-lg font-bold text-gray-900 dark:text-white flex items-center gap-2">
            <CheckCircle className="w-5 h-5 text-emerald-600" />
            Marquer le paiement superviseur comme payé
          </h3>
          <button onClick={onClose} className="text-gray-500 hover:text-gray-700 dark:text-gray-400 dark:hover:text-gray-200 max-sm:min-w-11 max-sm:min-h-11 max-sm:inline-flex max-sm:items-center max-sm:justify-center">
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={payer} className="p-6 space-y-4">
          <div className="rounded-xl bg-gray-50 dark:bg-gray-800 p-4 text-sm text-gray-700 dark:text-gray-300 space-y-1">
            <Resume libelle="Superviseur" valeur={`${paiement.superviseur.prenom} ${paiement.superviseur.nom}`} />
            <Resume libelle="Campagne" valeur={paiement.campagne.nom_campagne} />
            <Resume
              libelle="Proforma"
              valeur={!budget ? "Chargement…" : budget.proforma ? budget.proforma.numero ?? budget.proforma.id : "Aucune"}
            />
            {paiement.type === "TIERS" ? (
              <>
                <Resume libelle="Type" valeur="Paiement tiers (montant fixe)" />
                {paiement.description && <Resume libelle="Motif" valeur={paiement.description} />}
              </>
            ) : (
              <Resume
                libelle="Jours acquis"
                valeur={`${paiement.nb_jours} × ${formatMoney(paiement.tarif_journalier)}`}
              />
            )}
            {(paiement.montant_prestation ?? 0) > 0 && (
              <Resume libelle="Prestation" valeur={`+ ${formatMoney(paiement.montant_prestation ?? 0)}`} />
            )}
            {(paiement.sanction_montant ?? 0) > 0 && (
              <Resume libelle="Pénalités matériel" valeur={`− ${formatMoney(paiement.sanction_montant ?? 0)}`} />
            )}
            <Resume libelle="Montant" valeur={<strong className="text-[#d61353]">{formatMoney(paiement.montant_total)}</strong>} />
            {paiement.type !== "TIERS" && (paiement.nb_jours_prevus ?? paiement.nb_jours) > paiement.nb_jours && (
              <p className="pt-1 text-xs text-gray-500 dark:text-gray-400">
                Les jours restants de la période passeront sur un nouveau paiement, qui se remplira jour après jour.
              </p>
            )}
          </div>

          {blocage && (
            <div className="rounded-xl border border-amber-200 bg-amber-50 dark:border-amber-900/50 dark:bg-amber-900/20 p-3 text-sm text-amber-800 dark:text-amber-300">
              {blocage}
            </div>
          )}
          {erreurBudget && (
            <div className="rounded-xl border border-red-200 bg-red-50 dark:border-red-900/50 dark:bg-red-900/20 p-3 text-sm text-red-800 dark:text-red-300">
              {erreurBudget}
            </div>
          )}

          {!blocage && !erreurBudget && ligneObligatoire && (
            <div>
              <label htmlFor="ligne-budget-sup" className="block text-sm font-medium mb-1">Ligne de budget</label>
              <select
                id="ligne-budget-sup"
                value={ligneBudgetId}
                onChange={(e) => setLigneBudgetId(e.target.value)}
                required
                className="w-full px-3 py-2 border rounded-lg bg-white dark:bg-gray-800 border-gray-300 dark:border-gray-700 focus:ring-[#d61353]"
              >
                <option value="">Sélectionner une ligne...</option>
                {budget!.lignes.map((l) => (
                  <option key={l.id} value={l.id} disabled={l.reste < paiement.montant_total}>
                    {l.designation} ({l.budgetNumero}) — reste {formatMoney(l.reste)}
                  </option>
                ))}
              </select>
            </div>
          )}

          <div>
            <label htmlFor="caisse-sup" className="block text-sm font-medium mb-1">Caisse</label>
            <select
              id="caisse-sup"
              value={cashRegisterId}
              onChange={(e) => setCashRegisterId(e.target.value)}
              required
              disabled={chargementCaisses}
              className="w-full px-3 py-2 border rounded-lg bg-white dark:bg-gray-800 border-gray-300 dark:border-gray-700 focus:ring-[#d61353]"
            >
              <option value="">{chargementCaisses ? "Chargement..." : "Sélectionner une caisse..."}</option>
              {caisses.map((c) => (
                <option key={c.id} value={c.id}>{c.name}</option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="moyen-sup" className="block text-sm font-medium mb-1">Moyen de paiement</label>
            <select
              id="moyen-sup"
              value={moyenPaiement}
              onChange={(e) => setMoyenPaiement(e.target.value)}
              className="w-full px-3 py-2 border rounded-lg bg-white dark:bg-gray-800 border-gray-300 dark:border-gray-700 focus:ring-[#d61353]"
            >
              <option value="ESPECE">Espèces</option>
              <option value="MOBILE_MONEY">Mobile Money</option>
              <option value="VIREMENT">Virement</option>
              <option value="CHEQUE">Chèque</option>
              <option value="AUTRE">Autre</option>
            </select>
          </div>

          <div>
            <label htmlFor="ref-sup" className="block text-sm font-medium mb-1">Référence de l&apos;opération (optionnel)</label>
            <Input
              id="ref-sup"
              value={reference}
              onChange={(e) => setReference(e.target.value)}
              placeholder="Ex : code Mobile Money"
            />
          </div>

          <div className="sticky bottom-0 z-10 -mx-6 -mb-6 px-6 py-4 flex justify-end gap-3 bg-white dark:bg-gray-900 border-t border-gray-100 dark:border-gray-800">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-sm rounded-lg bg-gray-100 hover:bg-gray-200 dark:bg-gray-800 dark:hover:bg-gray-700 text-gray-700 dark:text-gray-300 transition max-sm:h-11 max-sm:flex-1"
            >
              Annuler
            </button>
            <button
              type="submit"
              disabled={envoi || !cashRegisterId || !pret}
              className="px-4 py-2 text-sm rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-medium disabled:opacity-50 disabled:cursor-not-allowed transition max-sm:h-11 max-sm:flex-1"
            >
              {envoi ? "Validation…" : "Marquer payé"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

function Resume({ libelle, valeur }: { libelle: string; valeur: React.ReactNode }) {
  return (
    <p className="flex justify-between gap-4">
      <span className="text-gray-500 dark:text-gray-400">{libelle}</span>
      <span className="text-right text-gray-900 dark:text-white">{valeur}</span>
    </p>
  );
}
