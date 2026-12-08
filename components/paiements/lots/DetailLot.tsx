"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { toast } from "react-toastify";
import { ArrowLeft, Download, CheckCircle, Ban, Layers, X } from "lucide-react";
import { useAuth } from "@/app/context/AuthContext";
import ValiderLotModal from "./ValiderLotModal";
import { BadgeStatutLot, formatDate, formatMoney, LIBELLES_TYPES, telechargerFichierLot } from "./outils";

interface Ligne {
  id_ligne: string;
  numero: number;
  montant: number;
  beneficiaire: string;
  numero_momo: string;
  nom_compte_momo: string | null;
  type_paiement: string;
  paiement: {
    id_paiement: string;
    statut: string;
    affectation: { prestataire: { id_prestataire: string } };
  } | null;
}

interface Lot {
  id_lot: string;
  reference: string;
  statut: string;
  format: string;
  montant_total: number;
  nb_lignes: number;
  note: string | null;
  created_at: string;
  valide_le: string | null;
  annule_le: string | null;
  reference_operateur: string | null;
  cash_journal_entry_id: string | null;
  motif_annulation: string | null;
  cree_par_nom: string | null;
  valide_par_nom: string | null;
  annule_par_nom: string | null;
  campagne: { id_campagne: string; nom_campagne: string; client: { nom: string } | null };
  lignes: Ligne[];
}

const STATUTS_PAIEMENT: Record<string, string> = {
  EN_ATTENTE: "En attente",
  PARTIEL: "Partiel",
  PAYE: "Payé",
  ANNULE: "Annulé",
};

export default function DetailLot({ id }: { id: string }) {
  const { apiClient, hasPermission } = useAuth();
  const [lot, setLot] = useState<Lot | null>(null);
  const [loading, setLoading] = useState(true);
  const [validationOuverte, setValidationOuverte] = useState(false);
  const [annulationOuverte, setAnnulationOuverte] = useState(false);
  const [motif, setMotif] = useState("");
  const [enCours, setEnCours] = useState(false);

  const fetchLot = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiClient(`/api/paiements/lots/${id}`);
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Lot introuvable");
      setLot(data.lot);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Erreur inconnue");
    } finally {
      setLoading(false);
    }
  }, [apiClient, id]);

  useEffect(() => {
    fetchLot();
  }, [fetchLot]);

  const telecharger = async () => {
    if (!lot) return;
    try {
      await telechargerFichierLot(apiClient, lot.id_lot, lot.reference);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Téléchargement impossible");
    }
  };

  const annuler = async () => {
    if (!lot || enCours) return;
    setEnCours(true);
    try {
      const res = await apiClient(`/api/paiements/lots/${lot.id_lot}/annuler`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ motif: motif.trim() || undefined }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Annulation impossible");
      toast.success(data.message || "Lot annulé");
      setAnnulationOuverte(false);
      setMotif("");
      fetchLot();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Annulation impossible");
    } finally {
      setEnCours(false);
    }
  };

  if (loading && !lot) {
    return (
      <div className="flex justify-center py-24">
        <div className="w-8 h-8 border-4 border-[#d61353]/20 border-t-[#d61353] rounded-full animate-spin" />
      </div>
    );
  }
  if (!lot) {
    return (
      <div className="p-6 text-center text-sm text-gray-500">
        Lot introuvable.{" "}
        <Link href="/paiements/lots" className="text-[#d61353] hover:underline">
          Retour aux paiements groupés
        </Link>
      </div>
    );
  }

  const enAttente = lot.statut === "EN_ATTENTE";
  const peutExporter = hasPermission("paiements.lots_export");
  const peutValider = hasPermission("paiements.lots_validation");

  const historique = [
    { quand: lot.created_at, quoi: "Exporté", qui: lot.cree_par_nom },
    lot.valide_le && { quand: lot.valide_le, quoi: "Marqué payé", qui: lot.valide_par_nom },
    lot.annule_le && { quand: lot.annule_le, quoi: "Annulé", qui: lot.annule_par_nom },
  ].filter(Boolean) as { quand: string; quoi: string; qui: string | null }[];

  return (
    <div className="min-h-screen bg-gray-50 dark:bg-gray-900 p-4 sm:p-6 space-y-5">
      <Link
        href="/paiements/lots"
        className="inline-flex items-center gap-1.5 text-xs font-semibold text-gray-500 hover:text-gray-900 dark:hover:text-white transition"
      >
        <ArrowLeft className="w-3.5 h-3.5" /> Paiements groupés
      </Link>

      {/* En-tête du lot */}
      <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-100 dark:border-gray-700 shadow-sm p-5 space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-xl bg-[#d61353]/10 flex items-center justify-center shrink-0">
              <Layers className="w-5 h-5 text-[#d61353]" />
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h1 className="text-lg font-bold font-mono text-gray-900 dark:text-white">{lot.reference}</h1>
                <BadgeStatutLot statut={lot.statut} />
              </div>
              <p className="text-sm text-gray-600 dark:text-gray-300 mt-0.5">
                {lot.campagne.nom_campagne}
                {lot.campagne.client && <span className="text-gray-400"> · {lot.campagne.client.nom}</span>}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            {peutExporter && (
              <button
                onClick={telecharger}
                className="flex items-center gap-2 px-4 h-9 border border-gray-200 dark:border-gray-700 rounded-lg hover:bg-gray-50 dark:hover:bg-gray-700 transition text-sm text-gray-700 dark:text-gray-200 font-medium"
              >
                <Download className="w-4 h-4" />
                Télécharger le fichier
              </button>
            )}
            {enAttente && peutValider && (
              <>
                <button
                  onClick={() => setAnnulationOuverte(true)}
                  className="flex items-center gap-2 px-4 h-9 border border-red-200 dark:border-red-900/50 rounded-lg hover:bg-red-50 dark:hover:bg-red-900/20 transition text-sm text-red-600 dark:text-red-400 font-medium"
                >
                  <Ban className="w-4 h-4" />
                  Annuler le lot
                </button>
                <button
                  onClick={() => setValidationOuverte(true)}
                  className="flex items-center gap-2 px-4 h-9 bg-emerald-600 hover:bg-emerald-700 rounded-lg transition text-sm text-white font-medium"
                >
                  <CheckCircle className="w-4 h-4" />
                  Marquer comme payé
                </button>
              </>
            )}
          </div>
        </div>

        {/* Chiffres et historique */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 border-t border-gray-100 dark:border-gray-700 pt-4">
          <Info libelle="Montant total" valeur={<span className="text-[#d61353]">{formatMoney(lot.montant_total)}</span>} />
          <Info libelle="Prestataires" valeur={lot.nb_lignes} />
          <Info libelle="Réf. opérateur" valeur={lot.reference_operateur || "—"} />
          <Info libelle="Écriture de caisse" valeur={lot.cash_journal_entry_id ? `n°${lot.cash_journal_entry_id}` : "—"} />
        </div>

        <div className="flex flex-col md:flex-row gap-4 text-sm">
          <ol className="flex-1 space-y-1.5">
            {historique.map((h) => (
              <li key={h.quoi} className="flex flex-wrap gap-x-2 text-gray-600 dark:text-gray-300">
                <span className="font-medium text-gray-900 dark:text-white">{h.quoi}</span>
                <span>le {formatDate(h.quand)}</span>
                {h.qui && <span className="text-gray-400">par {h.qui}</span>}
              </li>
            ))}
          </ol>
          {(lot.note || lot.motif_annulation) && (
            <div className="flex-1 space-y-1 text-gray-600 dark:text-gray-300">
              {lot.note && <p className="whitespace-pre-line"><span className="font-medium text-gray-900 dark:text-white">Note : </span>{lot.note}</p>}
              {lot.motif_annulation && <p><span className="font-medium text-gray-900 dark:text-white">Motif d&apos;annulation : </span>{lot.motif_annulation}</p>}
            </div>
          )}
        </div>

        {enAttente && (
          <p className="text-xs text-amber-700 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900/50 rounded-xl px-3 py-2">
            Ces paiements sont bloqués : ils ne peuvent être ni payés à l&apos;unité ni ajoutés à un autre lot tant que ce lot n&apos;est pas payé ou annulé.
          </p>
        )}
      </div>

      {/* Lignes */}
      <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-100 dark:border-gray-700 shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="min-w-full tableau-cartes">
            <thead>
              <tr className="border-b border-gray-100 dark:border-gray-700 bg-gray-50/70 dark:bg-gray-700/30 text-xs font-semibold text-gray-500 dark:text-gray-400 uppercase tracking-wider">
                <th className="px-4 py-3 text-right w-12">N°</th>
                <th className="px-4 py-3 text-left">Bénéficiaire</th>
                <th className="px-4 py-3 text-left">Numéro MoMo</th>
                <th className="px-4 py-3 text-left">Nom du compte</th>
                <th className="px-4 py-3 text-left">Type</th>
                <th className="px-4 py-3 text-right">Montant</th>
                <th className="px-4 py-3 text-center">Paiement</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-50 dark:divide-gray-700/50 text-sm">
              {lot.lignes.map((l) => (
                <tr key={l.id_ligne}>
                  <td data-label="N°" className="px-4 py-3 text-right tabular-nums text-gray-400">{l.numero}</td>
                  <td data-titre className="px-4 py-3">
                    {l.paiement ? (
                      <Link
                        href={`/prestataires/${l.paiement.affectation.prestataire.id_prestataire}`}
                        className="font-medium text-gray-900 dark:text-white hover:underline"
                      >
                        {l.beneficiaire}
                      </Link>
                    ) : (
                      <span className="font-medium text-gray-900 dark:text-white">{l.beneficiaire}</span>
                    )}
                  </td>
                  <td data-label="Numéro MoMo" className="px-4 py-3 font-mono text-xs text-gray-700 dark:text-gray-300">{l.numero_momo}</td>
                  <td data-label="Nom du compte" className="px-4 py-3 text-xs text-gray-600 dark:text-gray-300">{l.nom_compte_momo || "—"}</td>
                  <td data-label="Type" className="px-4 py-3 text-xs text-gray-600 dark:text-gray-300">{LIBELLES_TYPES[l.type_paiement] ?? l.type_paiement}</td>
                  <td data-label="Montant" className="px-4 py-3 text-right font-semibold tabular-nums text-gray-900 dark:text-white whitespace-nowrap">
                    {formatMoney(l.montant)}
                  </td>
                  <td data-label="Paiement" className="px-4 py-3 text-center text-xs text-gray-500 dark:text-gray-400">
                    {l.paiement ? STATUTS_PAIEMENT[l.paiement.statut] ?? l.paiement.statut : "Supprimé"}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {validationOuverte && (
        <ValiderLotModal lot={lot} onClose={() => setValidationOuverte(false)} onSuccess={fetchLot} />
      )}

      {annulationOuverte && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-[60] p-4 max-sm:items-end max-sm:p-0">
          <div className="bg-white dark:bg-gray-900 rounded-2xl shadow-2xl max-w-md w-full p-6 space-y-4 max-sm:w-full max-sm:rounded-b-none max-sm:max-h-[92dvh] max-sm:overflow-y-auto max-sm:border-b-[length:env(safe-area-inset-bottom)] max-sm:border-b-transparent max-sm:animate-in max-sm:slide-in-from-bottom max-sm:duration-200">
            <div className="flex justify-between items-start">
              <h3 className="text-lg font-bold text-gray-900 dark:text-white">Annuler le lot {lot.reference} ?</h3>
              <button onClick={() => setAnnulationOuverte(false)} className="text-gray-500 hover:text-gray-700 dark:text-gray-400 max-sm:min-w-11 max-sm:min-h-11 max-sm:inline-flex max-sm:items-center max-sm:justify-center">
                <X className="w-5 h-5" />
              </button>
            </div>
            <p className="text-sm text-gray-600 dark:text-gray-300">
              À faire seulement si le paiement n&apos;a <strong>pas</strong> été effectué dans l&apos;application de paiement. Les{" "}
              {lot.nb_lignes} paiements redeviendront disponibles ; le lot reste dans l&apos;historique.
            </p>
            <div>
              <label htmlFor="motif-annulation" className="block text-sm font-medium mb-1">Motif (optionnel)</label>
              <input
                id="motif-annulation"
                value={motif}
                onChange={(e) => setMotif(e.target.value)}
                placeholder="Ex : fichier refusé par l'opérateur"
                className="w-full px-3 py-2 text-sm border rounded-lg bg-white dark:bg-gray-800 border-gray-300 dark:border-gray-700 focus:outline-none focus:border-[#d61353]"
              />
            </div>
            <div className="flex justify-end gap-3">
              <button
                onClick={() => setAnnulationOuverte(false)}
                className="px-4 py-2 text-sm rounded-lg bg-gray-100 hover:bg-gray-200 dark:bg-gray-800 dark:hover:bg-gray-700 text-gray-700 dark:text-gray-300 transition"
              >
                Garder le lot
              </button>
              <button
                onClick={annuler}
                disabled={enCours}
                className="px-4 py-2 text-sm rounded-lg bg-red-600 hover:bg-red-700 text-white font-medium disabled:opacity-50 transition"
              >
                {enCours ? "Annulation…" : "Annuler le lot"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function Info({ libelle, valeur }: { libelle: string; valeur: React.ReactNode }) {
  return (
    <div className="min-w-0">
      <p className="text-xs text-gray-400 dark:text-gray-500 uppercase tracking-wide font-medium">{libelle}</p>
      <p className="text-base font-bold text-gray-900 dark:text-white truncate">{valeur}</p>
    </div>
  );
}
