"use client";

import { useState } from "react";
import { useAuth } from "@/app/context/AuthContext";
import { toast } from "react-toastify";
import { X, AlertTriangle, Save } from "lucide-react";
import { Input } from "@/components/ui/input";
import { useConfirm } from "@/components/providers/ConfirmProvider";
import { formatMoney } from "./lots/outils";

interface Props {
  paiement: {
    id_paiement_superviseur: string;
    montant_total: number;
    superviseur: { nom: string; prenom: string };
    campagne: { nom_campagne: string };
  };
  onClose: () => void;
  onSuccess: () => void;
}

/**
 * Signaler un trop-perçu sur un paiement superviseur déjà payé : une note est ajoutée au paiement,
 * le montant payé ne change pas (il reste ce qui a été versé et enregistré dans Proforma).
 */
export default function TropPercuSuperviseurModal({ paiement, onClose, onSuccess }: Props) {
  const { apiClient } = useAuth();
  const confirmer = useConfirm();
  const [montant, setMontant] = useState("");
  const [motif, setMotif] = useState("");
  const [loading, setLoading] = useState(false);

  const montantNombre = parseFloat(montant);
  const trop = montantNombre > paiement.montant_total;
  const valide = montantNombre > 0 && !trop;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!valide) return;

    const ok = await confirmer({
      titre: "Confirmer le trop-perçu",
      message: [
        `Superviseur : ${paiement.superviseur.prenom} ${paiement.superviseur.nom}`,
        `Campagne : ${paiement.campagne.nom_campagne}`,
        `Montant payé : ${formatMoney(paiement.montant_total)} (inchangé)`,
        `Trop-perçu à régulariser : ${formatMoney(montantNombre)}`,
        motif.trim() ? `Motif : ${motif.trim()}` : null,
      ].filter((l) => l !== null).join("\n"),
      libelleConfirmer: "Signaler",
      libelleAnnuler: "Retour",
    });
    if (!ok) return;

    setLoading(true);
    try {
      const res = await apiClient(`/api/paiements-superviseur/${paiement.id_paiement_superviseur}/trop-percu`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ montant: montantNombre, motif: motif.trim() || undefined }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Erreur lors du signalement du trop-perçu");
      toast.success("Trop-perçu signalé");
      onSuccess();
      onClose();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Erreur inconnue");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-[60] p-4 max-sm:items-end max-sm:p-0">
      <div className="bg-white dark:bg-gray-900 rounded-2xl shadow-2xl max-w-md w-full max-sm:rounded-b-none max-sm:max-h-[92dvh] max-sm:overflow-y-auto">
        <div className="flex justify-between items-center p-6 border-b border-gray-100 dark:border-gray-800">
          <h3 className="text-lg font-bold text-gray-900 dark:text-white flex items-center gap-2">
            <AlertTriangle className="w-5 h-5 text-amber-500" />
            Signaler un trop-perçu
          </h3>
          <button onClick={onClose} className="text-gray-500 hover:text-gray-700 dark:text-gray-400 dark:hover:text-gray-200 max-sm:min-w-11 max-sm:min-h-11 max-sm:inline-flex max-sm:items-center max-sm:justify-center">
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          <div className="rounded-lg bg-gray-50 dark:bg-gray-800 p-3 text-sm text-gray-700 dark:text-gray-300 space-y-0.5">
            <p><span className="text-gray-500">Superviseur :</span> {paiement.superviseur.prenom} {paiement.superviseur.nom}</p>
            <p><span className="text-gray-500">Campagne :</span> {paiement.campagne.nom_campagne}</p>
            <p><span className="text-gray-500">Montant payé :</span> <b>{formatMoney(paiement.montant_total)}</b></p>
          </div>

          <div>
            <label className="block text-sm font-medium mb-1 text-gray-700 dark:text-gray-300">Montant reçu en trop (FCFA)</label>
            <Input
              type="number"
              inputMode="numeric"
              value={montant}
              onChange={(e) => setMontant(e.target.value)}
              placeholder="Ex : 200"
              min={1}
              max={paiement.montant_total}
              required
              autoFocus
              className="w-full"
            />
            {trop && (
              <p className="mt-1 text-xs text-red-600 dark:text-red-400">
                Le trop-perçu ne peut pas dépasser le montant payé ({formatMoney(paiement.montant_total)}).
              </p>
            )}
          </div>

          <div>
            <label className="block text-sm font-medium mb-1 text-gray-700 dark:text-gray-300">Motif (facultatif)</label>
            <textarea
              value={motif}
              onChange={(e) => setMotif(e.target.value)}
              placeholder="Ex : tarif 3300 au lieu de 3500"
              maxLength={200}
              rows={2}
              className="w-full px-3 py-2 border rounded-lg bg-white dark:bg-gray-800 border-gray-300 dark:border-gray-700 text-sm focus:ring-[#d61353]"
            />
          </div>

          <p className="text-xs text-gray-500 dark:text-gray-400">
            Le montant payé ne change pas. Une note « Trop-perçu à régulariser » est ajoutée au paiement :
            la somme reste à récupérer (remboursement ou retenue sur un prochain paiement).
          </p>

          <div className="flex justify-end gap-3 pt-4 border-t border-gray-100 dark:border-gray-800">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-sm rounded-lg bg-gray-100 hover:bg-gray-200 dark:bg-gray-800 dark:hover:bg-gray-700 text-gray-700 dark:text-gray-300 transition font-medium max-sm:h-11 max-sm:flex-1"
            >
              Annuler
            </button>
            <button
              type="submit"
              disabled={loading || !valide}
              className="flex items-center gap-2 px-4 py-2 text-sm rounded-lg bg-amber-500 hover:bg-amber-600 text-white disabled:opacity-50 transition font-medium max-sm:h-11 max-sm:flex-1"
            >
              {loading ? "Enregistrement..." : (<><Save className="w-4 h-4" /> Signaler</>)}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
