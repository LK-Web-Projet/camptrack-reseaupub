"use client";

import { useCallback, useEffect, useState } from "react";
import { AlertTriangle, Loader2, Merge, X } from "lucide-react";
import { toast } from "react-toastify";
import { useAuth } from "@/app/context/AuthContext";
import { formatMoney } from "@/components/paiements/lots/outils";
import type { Regroupements } from "@/lib/business/regroupementPrestataire";

interface Props {
  idPrestataire: string;
  onClose: () => void;
  /** Ouverte d'elle-même après un nouveau lien : ne s'affiche que s'il y a quelque chose à montrer. */
  apresLien?: boolean;
}

/** Regroupe en une fois la prestation et la supervision d'une personne, sur toutes ses campagnes possibles. */
export default function ToutRegrouperModal({ idPrestataire, onClose, apresLien = false }: Props) {
  const { apiClient } = useAuth();
  const [liste, setListe] = useState<Regroupements | null>(null);
  const [fait, setFait] = useState<number | null>(null);
  const [echecs, setEchecs] = useState<{ campagne: string; raison: string }[]>([]);

  const charger = useCallback(async (): Promise<Regroupements> => {
    const res = await apiClient(`/api/prestataires/${idPrestataire}/regroupements`);
    const corps = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(corps?.error || "Impossible de chercher les paiements à regrouper");
    return corps;
  }, [apiClient, idPrestataire]);

  useEffect(() => {
    let annule = false;
    charger()
      .then((l) => { if (!annule) setListe(l); })
      .catch((err) => {
        if (annule) return;
        toast.error(err instanceof Error ? err.message : "Erreur de chargement");
        onClose();
      });
    return () => { annule = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- onClose change à chaque rendu du parent
  }, [charger]);

  const rien = !!liste && liste.regroupables.length === 0 && liste.impossibles.length === 0;
  useEffect(() => {
    if (apresLien && rien) onClose();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- idem
  }, [apresLien, rien]);

  const regrouper = async () => {
    if (!liste) return;
    const rates: { campagne: string; raison: string }[] = [];
    // Une campagne après l'autre : un échec n'arrête pas les suivantes
    for (const [i, r] of liste.regroupables.entries()) {
      setFait(i);
      try {
        const res = await apiClient(`/api/paiements/detail/${r.id_paiement}/regrouper`, { method: "POST" });
        const corps = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(corps?.error || "Erreur lors du regroupement");
      } catch (err) {
        rates.push({ campagne: r.campagne, raison: err instanceof Error ? err.message : "Erreur lors du regroupement" });
      }
    }
    setFait(null);
    const reussis = liste.regroupables.length - rates.length;
    if (reussis > 0) toast.success(`${reussis} campagne(s) regroupée(s) : à payer dans Paiements, onglet Superviseurs`);
    if (rates.length === 0) { onClose(); return; }
    toast.error(`${rates.length} campagne(s) non regroupée(s)`);
    setEchecs(rates);
    setListe({ ...liste, regroupables: [] });
  };

  if (apresLien && (!liste || rien)) return null;

  const enCours = fait !== null;
  const fermer = () => { if (!enCours) onClose(); };
  const total = liste?.regroupables.reduce((s, r) => s + r.total, 0) ?? 0;
  const impossibles = [...echecs, ...(liste?.impossibles ?? [])];

  return (
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-[60] p-4 max-sm:items-end max-sm:p-0">
      <div role="dialog" aria-modal="true" aria-label="Tout regrouper" className="bg-white dark:bg-gray-900 rounded-2xl shadow-2xl max-w-lg w-full max-h-[90dvh] flex flex-col max-sm:rounded-b-none">
        <div className="flex justify-between items-start gap-3 p-5 pb-3">
          <div>
            <h3 className="text-lg font-bold text-gray-900 dark:text-white">Regrouper prestation et supervision</h3>
            {!!liste?.regroupables.length && (
              <p className="text-sm text-gray-600 dark:text-gray-300 mt-1">
                {liste.regroupables.length} campagne(s) à regrouper, total <strong>{formatMoney(total)}</strong>. Chaque campagne aura un seul
                paiement, dans l&apos;onglet Superviseurs.
              </p>
            )}
          </div>
          <button type="button" aria-label="Fermer" onClick={fermer} disabled={enCours} className="p-2 text-gray-500 hover:text-gray-700 dark:text-gray-400 disabled:opacity-50">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="px-5 overflow-y-auto space-y-4">
          {!liste && <p className="flex items-center gap-2 text-sm text-gray-500 py-4"><Loader2 className="w-4 h-4 animate-spin" /> Recherche des paiements…</p>}
          {rien && <p className="text-sm text-gray-500 dark:text-gray-400 py-4">Rien à regrouper : cette personne n&apos;a pas deux paiements séparés pour une même campagne.</p>}
          {!!liste?.regroupables.length && (
            <ul className="divide-y divide-gray-100 dark:divide-gray-800">
              {liste.regroupables.map((r) => (
                <li key={r.id_paiement} className="py-2.5 flex justify-between gap-3 text-sm">
                  <div className="min-w-0">
                    <p className="font-medium text-gray-800 dark:text-gray-100 break-words">{r.campagne}</p>
                    <p className="text-xs text-gray-500 dark:text-gray-400">
                      Supervision {formatMoney(r.supervision)} + Prestation {formatMoney(r.prestation)}
                      {r.penalite > 0 && <> − Pénalités {formatMoney(r.penalite)}</>}
                    </p>
                  </div>
                  <span className="font-semibold text-gray-900 dark:text-white whitespace-nowrap">{formatMoney(r.total)}</span>
                </li>
              ))}
            </ul>
          )}
          {impossibles.length > 0 && (
            <div className="rounded-lg bg-amber-50 dark:bg-amber-900/20 p-3 text-sm text-amber-800 dark:text-amber-300">
              <p className="flex items-center gap-1.5 font-semibold mb-1"><AlertTriangle className="w-4 h-4" /> Pas de regroupement possible</p>
              <ul className="space-y-1">
                {impossibles.map((i, n) => <li key={n}><strong>{i.campagne}</strong> : {i.raison}</li>)}
              </ul>
            </div>
          )}
        </div>

        <div className="flex justify-end gap-3 p-5">
          <button type="button" onClick={fermer} disabled={enCours} className="min-h-11 px-4 text-sm rounded-lg bg-gray-100 hover:bg-gray-200 dark:bg-gray-800 dark:hover:bg-gray-700 text-gray-700 dark:text-gray-300 transition disabled:opacity-50">
            {liste?.regroupables.length ? "Plus tard" : "Fermer"}
          </button>
          {!!liste?.regroupables.length && (
            <button type="button" onClick={regrouper} disabled={enCours} className="min-h-11 px-4 inline-flex items-center gap-2 text-sm rounded-lg bg-[#d61353] hover:bg-[#b01044] text-white font-medium transition disabled:opacity-60">
              {enCours ? <Loader2 className="w-4 h-4 animate-spin" /> : <Merge className="w-4 h-4" />}
              {enCours ? `Regroupement ${fait + 1} / ${liste.regroupables.length}` : "Tout regrouper"}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
