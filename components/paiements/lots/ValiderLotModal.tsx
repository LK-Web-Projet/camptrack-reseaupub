"use client";

import { useEffect, useRef, useState } from "react";
import { toast } from "react-toastify";
import { X, CheckCircle } from "lucide-react";
import { useAuth } from "@/app/context/AuthContext";
import { formatMoney } from "./outils";

interface Props {
  lot: { id_lot: string; reference: string; montant_total: number; nb_lignes: number };
  onClose: () => void;
  onSuccess: () => void;
}

export default function ValiderLotModal({ lot, onClose, onSuccess }: Props) {
  const { apiClient } = useAuth();
  const [caisses, setCaisses] = useState<{ id: number; name: string }[]>([]);
  const [chargementCaisses, setChargementCaisses] = useState(true);
  const [cashRegisterId, setCashRegisterId] = useState("");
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

  const valider = async (e: React.FormEvent) => {
    e.preventDefault();
    if (envoiEnCours.current) return;
    envoiEnCours.current = true;
    setEnvoi(true);
    try {
      const res = await apiClient(`/api/paiements/lots/${lot.id_lot}/valider`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          cashRegisterId: parseInt(cashRegisterId, 10),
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
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-[60] p-4">
      <div className="bg-white dark:bg-gray-900 rounded-2xl shadow-2xl max-w-md w-full">
        <div className="flex justify-between items-center p-6 border-b border-gray-100 dark:border-gray-800">
          <h3 className="text-lg font-bold text-gray-900 dark:text-white flex items-center gap-2">
            <CheckCircle className="w-5 h-5 text-emerald-600" />
            Marquer le lot comme payé
          </h3>
          <button onClick={onClose} className="text-gray-500 hover:text-gray-700 dark:text-gray-400 dark:hover:text-gray-200">
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={valider} className="p-6 space-y-4">
          <div className="rounded-xl bg-gray-50 dark:bg-gray-800 p-4 text-sm text-gray-700 dark:text-gray-300 space-y-1">
            <p>
              <strong className="text-gray-900 dark:text-white">{lot.nb_lignes}</strong> paiement{lot.nb_lignes > 1 ? "s" : ""} du lot{" "}
              <span className="font-mono">{lot.reference}</span> passeront à <strong>Payé</strong>.
            </p>
            <p>
              Une dépense de <strong className="text-[#d61353]">{formatMoney(lot.montant_total)}</strong> sera enregistrée dans la caisse choisie,
              avec le détail de chaque prestataire.
            </p>
          </div>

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
              placeholder="Ex : identifiant du paiement groupé chez l'opérateur"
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

          <div className="flex justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-sm rounded-lg bg-gray-100 hover:bg-gray-200 dark:bg-gray-800 dark:hover:bg-gray-700 text-gray-700 dark:text-gray-300 transition"
            >
              Annuler
            </button>
            <button
              type="submit"
              disabled={envoi || !confirme || !cashRegisterId}
              className="px-4 py-2 text-sm rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-medium disabled:opacity-50 disabled:cursor-not-allowed transition"
            >
              {envoi ? "Validation…" : "Marquer payé"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
