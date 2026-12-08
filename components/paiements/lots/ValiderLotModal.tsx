"use client";

import { useEffect, useRef, useState } from "react";
import { toast } from "react-toastify";
import { X, CheckCircle } from "lucide-react";
import { useAuth } from "@/app/context/AuthContext";
import { useConfirm } from "@/components/providers/ConfirmProvider";
import { formatMoney } from "./outils";
import { etatLigneBudget, type InfosBudget } from "@/lib/business/budgetPaiement";

interface Props {
  lot: {
    id_lot: string;
    reference: string;
    montant_total: number;
    nb_lignes: number;
    campagne: { nom_campagne: string };
  };
  onClose: () => void;
  onSuccess: () => void;
}

export default function ValiderLotModal({ lot, onClose, onSuccess }: Props) {
  const { apiClient } = useAuth();
  const confirmer = useConfirm();
  const [caisses, setCaisses] = useState<{ id: number; name: string }[]>([]);
  const [chargementCaisses, setChargementCaisses] = useState(true);
  const [cashRegisterId, setCashRegisterId] = useState("");
  const [budget, setBudget] = useState<InfosBudget | null>(null);
  const [erreurBudget, setErreurBudget] = useState<string | null>(null);
  const [ligneBudgetId, setLigneBudgetId] = useState("");
  const [referenceOperateur, setReferenceOperateur] = useState("");
  const [note, setNote] = useState("");
  const [confirme, setConfirme] = useState(false);
  const [envoi, setEnvoi] = useState(false);
  // La dépense de caisse n'est pas annulable : garde synchrone contre le double-clic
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
        const res = await apiClient(`/api/paiements/lots/${lot.id_lot}/budget`);
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || "Impossible de charger le budget de la campagne");
        setBudget(data);
      } catch (err) {
        setErreurBudget(err instanceof Error ? err.message : "Impossible de charger le budget de la campagne");
      }
    })();
  }, [apiClient, lot.id_lot]);

  // Raison pour laquelle le lot ne peut pas partir, affichée à la place du choix de ligne. Une
  // campagne sans proforma (ou sans budget géré) n'est jamais bloquée : le lot défalque directement
  // la caisse, en attendant que la campagne soit liée à une proforma.
  const { ligneObligatoire, blocage: blocageBudget } = etatLigneBudget(budget);
  const blocage = erreurBudget ? erreurBudget : !budget ? null : blocageBudget;
  const pret = !!budget && !blocage && (!ligneObligatoire || !!ligneBudgetId);

  const valider = async (e: React.FormEvent) => {
    e.preventDefault();
    if (envoiEnCours.current) return;
    const ok = await confirmer({
      titre: "Confirmer le paiement groupé",
      message: [
        `Lot ${lot.reference} — ${lot.campagne.nom_campagne}`,
        `${lot.nb_lignes} bénéficiaire${lot.nb_lignes > 1 ? "s" : ""} — total ${formatMoney(lot.montant_total)}`,
        "",
        budget?.proforma
          ? "Tous les paiements du lot passeront à Payé et le lot sera enregistré dans Proforma."
          : "Tous les paiements du lot passeront à Payé et le lot sera défalqué de la caisse (campagne sans proforma liée).",
      ].join("\n"),
      libelleConfirmer: "Confirmer le paiement",
      libelleAnnuler: "Retour",
    });
    if (!ok) return;
    envoiEnCours.current = true;
    setEnvoi(true);
    try {
      const res = await apiClient(`/api/paiements/lots/${lot.id_lot}/valider`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          cashRegisterId: parseInt(cashRegisterId, 10),
          ligneBudgetId: ligneObligatoire ? ligneBudgetId : undefined,
          reference_operateur: referenceOperateur.trim() || undefined,
          note: note.trim() || undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || data.message || "Validation impossible");
      toast.success(data.message || "Lot marqué payé");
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
            Marquer le lot comme payé
          </h3>
          <button onClick={onClose} className="text-gray-500 hover:text-gray-700 dark:text-gray-400 dark:hover:text-gray-200 max-sm:min-w-11 max-sm:min-h-11 max-sm:inline-flex max-sm:items-center max-sm:justify-center">
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={valider} className="p-6 space-y-4">
          <div className="rounded-xl bg-gray-50 dark:bg-gray-800 p-4 text-sm text-gray-700 dark:text-gray-300 space-y-1">
            <Resume libelle="Campagne" valeur={lot.campagne.nom_campagne} />
            <Resume
              libelle="Proforma"
              valeur={!budget ? "Chargement…" : budget.proforma ? budget.proforma.numero ?? budget.proforma.id : "Aucune"}
            />
            <Resume libelle="Bénéficiaires" valeur={String(lot.nb_lignes)} />
            <Resume libelle="Total" valeur={<strong className="text-[#d61353]">{formatMoney(lot.montant_total)}</strong>} />
            <Resume libelle="Moyen de paiement" valeur="Mobile Money" />
            <Resume libelle="Date" valeur={new Date().toLocaleDateString("fr-FR")} />
            <p className="pt-1 text-xs text-gray-500 dark:text-gray-400">
              Les {lot.nb_lignes} paiement{lot.nb_lignes > 1 ? "s" : ""} du lot <span className="font-mono">{lot.reference}</span> passeront à
              Payé, et le lot sera défalqué de la caisse
              {budget?.proforma ? " et enregistré dans Proforma avec le détail de chaque prestataire." : " (campagne sans proforma liée)."}
            </p>
          </div>

          {blocage && (
            <div className="rounded-xl border border-amber-200 bg-amber-50 dark:border-amber-900/50 dark:bg-amber-900/20 p-3 text-sm text-amber-800 dark:text-amber-300">
              {blocage}
            </div>
          )}

          {!blocage && ligneObligatoire && (
            <div>
              <label htmlFor="ligne-budget" className="block text-sm font-medium mb-1">Ligne de budget</label>
              <select
                id="ligne-budget"
                value={ligneBudgetId}
                onChange={(e) => setLigneBudgetId(e.target.value)}
                required
                className="w-full px-3 py-2 border rounded-lg bg-white dark:bg-gray-800 border-gray-300 dark:border-gray-700 focus:ring-[#d61353]"
              >
                <option value="">Sélectionner une ligne...</option>
                {budget!.lignes.map((l) => (
                  // Une ligne qui ne couvre pas le total serait refusée par Proforma (plafond atteint)
                  <option key={l.id} value={l.id} disabled={l.reste < lot.montant_total}>
                    {l.designation} ({l.budgetNumero}) — reste {formatMoney(l.reste)}
                  </option>
                ))}
              </select>
              {budget!.lignes.every((l) => l.reste < lot.montant_total) && (
                <p className="mt-1 text-xs text-amber-700 dark:text-amber-400">
                  Aucune ligne n&apos;a un reste suffisant pour ce lot. Faites augmenter le budget dans Proforma ou réduisez le lot.
                </p>
              )}
            </div>
          )}

          <div>
            <label htmlFor="caisse-lot" className="block text-sm font-medium mb-1">Caisse</label>
            <select
              id="caisse-lot"
              value={cashRegisterId}
              onChange={(e) => setCashRegisterId(e.target.value)}
              required
              disabled={chargementCaisses}
              className="w-full px-3 py-2 border rounded-lg bg-white dark:bg-gray-800 border-gray-300 dark:border-gray-700 focus:ring-[#d61353]"
            >
              <option value="">{chargementCaisses ? "Chargement..." : "Sélectionner une caisse..."}</option>
              {caisses.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="ref-operateur" className="block text-sm font-medium mb-1">Référence de l&apos;opération (optionnel)</label>
            <input
              id="ref-operateur"
              value={referenceOperateur}
              onChange={(e) => setReferenceOperateur(e.target.value)}
              placeholder="Ex : MTN-BULK-883421 ou référence du virement"
              className="w-full px-3 py-2 text-sm border rounded-lg bg-white dark:bg-gray-800 border-gray-300 dark:border-gray-700 focus:outline-none focus:border-[#d61353]"
            />
          </div>

          <div>
            <label htmlFor="note-validation" className="block text-sm font-medium mb-1">Note (optionnel)</label>
            <textarea
              id="note-validation"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              rows={2}
              className="w-full px-3 py-2 text-sm border rounded-lg bg-white dark:bg-gray-800 border-gray-300 dark:border-gray-700 focus:outline-none focus:border-[#d61353]"
            />
          </div>

          <label className="flex items-start gap-2 text-sm text-gray-700 dark:text-gray-300 cursor-pointer">
            <input
              type="checkbox"
              checked={confirme}
              onChange={(e) => setConfirme(e.target.checked)}
              className="accent-[#d61353] w-4 h-4 mt-0.5"
            />
            Je confirme que le paiement a bien été effectué dans l&apos;application de paiement.
          </label>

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
              disabled={envoi || !confirme || !cashRegisterId || !pret}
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
