"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "react-toastify";
import { X, Layers, AlertTriangle, Download, Info, Search } from "lucide-react";
import { useAuth } from "@/app/context/AuthContext";
import { formatMoney, LIBELLES_TYPES, telechargerFichierLot } from "./outils";
import CampagneLotPicker, { type CampagneOption } from "./CampagneLotPicker";

const normaliser = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

interface Candidat {
  id_paiement: string;
  type: string;
  description: string | null;
  statut: string;
  paiement_final: number;
  deja_paye: number;
  reste: number;
  prestataire: {
    id_prestataire: string;
    nom: string;
    prenom: string;
    contact: string;
    numero_momo: string | null;
    nom_compte_momo: string | null;
  };
  numero_momo_normalise: string | null;
  lot_ouvert: { id_lot: string; reference: string } | null;
  anomalies: string[];
}

interface Preparation {
  campagne: { id_campagne: string; nom_campagne: string; client: { nom: string } | null };
  candidats: Candidat[];
  formats: { code: string; libelle: string }[];
  format_par_defaut: string;
  libelles_anomalies: Record<string, string>;
}

interface Props {
  isOpen: boolean;
  onClose: () => void;
  idCampagneInitial?: string;
}

export default function LotPreparationModal({ isOpen, onClose, idCampagneInitial }: Props) {
  const { apiClient } = useAuth();
  const router = useRouter();
  const [campagnes, setCampagnes] = useState<CampagneOption[]>([]);
  const [chargementCampagnes, setChargementCampagnes] = useState(false);
  const [idCampagne, setIdCampagne] = useState(idCampagneInitial || "");
  const [preparation, setPreparation] = useState<Preparation | null>(null);
  const [chargement, setChargement] = useState(false);
  const [selection, setSelection] = useState<Set<string>>(new Set());
  const [filtreType, setFiltreType] = useState("TOUS");
  const [recherche, setRecherche] = useState("");
  const [format, setFormat] = useState("");
  const [note, setNote] = useState("");
  const [envoi, setEnvoi] = useState(false);
  // Garde synchrone contre le double-clic (même principe que TransactionModal)
  const envoiEnCours = useRef(false);

  useEffect(() => {
    if (!isOpen) return;
    let annule = false;
    // L'API plafonne `limit` à 200 : on parcourt toutes les pages, sinon les campagnes au-delà
    // des 200 plus récentes n'apparaîtraient jamais dans la liste.
    (async () => {
      setChargementCampagnes(true);
      try {
        const toutes: CampagneOption[] = [];
        for (let page = 1, totalPages = 1; page <= totalPages; page++) {
          const r = await apiClient(`/api/campagnes?limit=200&page=${page}`);
          if (!r.ok) break;
          const d = await r.json();
          toutes.push(...((d?.campagnes || []) as CampagneOption[]));
          totalPages = d?.pagination?.totalPages ?? 1;
        }
        if (!annule) setCampagnes(toutes);
      } catch {
        // liste vide : l'utilisateur verra "Aucune campagne trouvée"
      } finally {
        if (!annule) setChargementCampagnes(false);
      }
    })();
    return () => {
      annule = true;
    };
  }, [isOpen, apiClient]);

  useEffect(() => {
    if (!isOpen || !idCampagne) return;
    let annule = false;
    (async () => {
      setChargement(true);
      try {
        const res = await apiClient(`/api/paiements/lots/preparation?id_campagne=${encodeURIComponent(idCampagne)}`);
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || "Chargement impossible");
        if (annule) return;
        setPreparation(data);
        setFormat((f) => f || data.format_par_defaut);
        // Tous les paiements exportables sont cochés par défaut
        setSelection(new Set((data.candidats as Candidat[]).filter((c) => c.anomalies.length === 0).map((c) => c.id_paiement)));
        setFiltreType("TOUS");
        setRecherche("");
      } catch (err) {
        if (!annule) toast.error(err instanceof Error ? err.message : "Chargement impossible");
      } finally {
        if (!annule) setChargement(false);
      }
    })();
    return () => {
      annule = true;
    };
  }, [isOpen, idCampagne, apiClient]);

  const candidats = useMemo(() => preparation?.candidats ?? [], [preparation]);
  const types = useMemo(() => [...new Set(candidats.map((c) => c.type))], [candidats]);
  // Le filtre par type délimite le lot : seuls les paiements de ce type et cochés partent dans le lot.
  const duType = candidats.filter((c) => filtreType === "TOUS" || c.type === filtreType);
  // La recherche, elle, ne sert qu'à naviguer : elle masque des lignes sans les retirer du lot.
  const q = normaliser(recherche.trim());
  const visibles = q
    ? duType.filter((c) =>
        normaliser(
          [c.prestataire.nom, c.prestataire.prenom, c.prestataire.contact, c.prestataire.numero_momo,
            c.numero_momo_normalise, c.prestataire.nom_compte_momo].filter(Boolean).join(" ")
        ).includes(q)
      )
    : duType;
  const exportablesVisibles = visibles.filter((c) => c.anomalies.length === 0);
  const toutCoche = exportablesVisibles.length > 0 && exportablesVisibles.every((c) => selection.has(c.id_paiement));

  const choisis = duType.filter((c) => selection.has(c.id_paiement) && c.anomalies.length === 0);
  const nbChoisisMasques = choisis.filter((c) => !visibles.includes(c)).length;
  const total = choisis.reduce((acc, c) => acc + c.reste, 0);
  const nbExclus = candidats.filter((c) => c.anomalies.length > 0).length;

  if (!isOpen) return null;

  const basculer = (id: string) =>
    setSelection((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  const basculerTout = () =>
    setSelection((prev) => {
      const next = new Set(prev);
      exportablesVisibles.forEach((c) => (toutCoche ? next.delete(c.id_paiement) : next.add(c.id_paiement)));
      return next;
    });

  const creer = async () => {
    if (envoiEnCours.current || choisis.length === 0) return;
    envoiEnCours.current = true;
    setEnvoi(true);
    try {
      const res = await apiClient("/api/paiements/lots", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id_campagne: idCampagne,
          ids_paiement: choisis.map((c) => c.id_paiement),
          format,
          note: note.trim() || undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || data.message || "Création du lot impossible");

      toast.success(`Paiement groupé ${data.lot.reference} créé`);
      try {
        await telechargerFichierLot(apiClient, data.lot.id_lot, data.lot.reference);
      } catch (err) {
        // Le lot existe : le fichier reste téléchargeable depuis sa fiche
        toast.warning(err instanceof Error ? `${err.message}. Retéléchargez-le depuis la fiche du lot.` : "Fichier non téléchargé");
      }
      onClose();
      router.push(`/paiements/lots/${data.lot.id_lot}`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Création du lot impossible");
    } finally {
      envoiEnCours.current = false;
      setEnvoi(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-[60] p-4 max-sm:items-end max-sm:p-0">
      <div className="bg-white dark:bg-gray-900 rounded-2xl shadow-2xl w-full max-w-5xl max-h-[92vh] flex flex-col max-sm:w-full max-sm:rounded-b-none max-sm:max-h-[92dvh] max-sm:border-b-[length:env(safe-area-inset-bottom)] max-sm:border-b-transparent max-sm:animate-in max-sm:slide-in-from-bottom max-sm:duration-200">
        {/* En-tête */}
        <div className="flex justify-between items-start gap-4 p-5 border-b border-gray-100 dark:border-gray-800">
          <div>
            <h3 className="text-lg font-bold text-gray-900 dark:text-white flex items-center gap-2">
              <Layers className="w-5 h-5 text-[#d61353]" />
              Nouveau paiement groupé
            </h3>
            <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">
              Exportez les paiements d&apos;une campagne vers l&apos;application de paiement, puis revenez marquer le lot comme payé.
            </p>
          </div>
          <button onClick={onClose} className="text-gray-500 hover:text-gray-700 dark:text-gray-400 dark:hover:text-gray-200 max-sm:min-w-11 max-sm:min-h-11 max-sm:inline-flex max-sm:items-center max-sm:justify-center">
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Choix campagne et filtre */}
        <div className="p-5 pb-3 flex flex-col sm:flex-row gap-3">
          <CampagneLotPicker
            campagnes={campagnes}
            value={idCampagne}
            loading={chargementCampagnes}
            onChange={(id) => {
              if (id === idCampagne) return;
              setIdCampagne(id);
              setPreparation(null);
            }}
          />
          {types.length > 1 && (
            <select
              value={filtreType}
              onChange={(e) => setFiltreType(e.target.value)}
              className="h-9 text-sm border border-gray-200 dark:border-gray-600 rounded-lg px-2.5 bg-white dark:bg-gray-800 text-gray-900 dark:text-white focus:border-[#d61353] focus:outline-none sm:w-56"
            >
              <option value="TOUS">Tous les types</option>
              {types.map((t) => (
                <option key={t} value={t}>
                  {LIBELLES_TYPES[t] ?? t}
                </option>
              ))}
            </select>
          )}
        </div>

        {/* Liste */}
        <div className="flex-1 overflow-auto px-5">
          {!idCampagne ? (
            <p className="py-16 text-center text-sm text-gray-400">Choisissez une campagne pour voir ses paiements à régler.</p>
          ) : chargement || !preparation ? (
            <div className="flex justify-center py-16">
              <div className="w-8 h-8 border-4 border-[#d61353]/20 border-t-[#d61353] rounded-full animate-spin" />
            </div>
          ) : candidats.length === 0 ? (
            <p className="py-16 text-center text-sm text-gray-400">Aucun paiement en attente pour cette campagne.</p>
          ) : (
            <>
              <div className="mb-3 flex items-center gap-2 h-9 px-3 border border-gray-200 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-800 focus-within:border-[#d61353] focus-within:ring-2 focus-within:ring-[#d61353]/20">
                <Search className="w-4 h-4 text-gray-400 shrink-0" />
                <input
                  value={recherche}
                  onChange={(e) => setRecherche(e.target.value)}
                  placeholder="Rechercher un prestataire : nom, contact, numéro MoMo…"
                  className="flex-1 text-sm bg-transparent outline-none text-gray-900 dark:text-white placeholder-gray-400"
                />
                {recherche && (
                  <>
                    <span className="text-xs text-gray-400 whitespace-nowrap">
                      {visibles.length} / {duType.length}
                    </span>
                    <button type="button" onClick={() => setRecherche("")} aria-label="Effacer la recherche">
                      <X className="w-4 h-4 text-gray-400 hover:text-gray-600" />
                    </button>
                  </>
                )}
              </div>
              {nbExclus > 0 && (
                <p className="mb-3 flex items-start gap-2 text-xs text-amber-700 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900/50 rounded-xl px-3 py-2">
                  <AlertTriangle className="w-4 h-4 shrink-0" />
                  {nbExclus} paiement{nbExclus > 1 ? "s ne peuvent" : " ne peut"} pas être exporté{nbExclus > 1 ? "s" : ""} (en rouge). Corrigez la fiche du prestataire puis rouvrez cette fenêtre.
                </p>
              )}
              <label className="md:hidden flex items-center gap-3 mb-3 px-4 min-h-11 rounded-xl border border-gray-100 dark:border-gray-700 bg-gray-50 dark:bg-gray-900/40 text-sm font-medium text-gray-700 dark:text-gray-300 cursor-pointer">
                <input type="checkbox" checked={toutCoche} onChange={basculerTout} disabled={exportablesVisibles.length === 0} className="accent-[#d61353] w-5 h-5" />
                Tout sélectionner
              </label>
              <table className="min-w-full text-sm tableau-cartes">
                <thead className="sticky top-0 bg-white dark:bg-gray-900">
                  <tr className="border-b border-gray-100 dark:border-gray-700 text-xs uppercase tracking-wider text-gray-500 dark:text-gray-400">
                    <th className="py-2 pr-2 w-8">
                      <input
                        type="checkbox"
                        checked={toutCoche}
                        onChange={basculerTout}
                        disabled={exportablesVisibles.length === 0}
                        aria-label="Tout sélectionner"
                        className="accent-[#d61353] w-4 h-4"
                      />
                    </th>
                    <th className="py-2 px-2 text-left font-semibold">Prestataire</th>
                    <th className="py-2 px-2 text-left font-semibold">Type</th>
                    <th className="py-2 px-2 text-left font-semibold">Numéro MoMo</th>
                    <th className="py-2 px-2 text-left font-semibold">Nom du compte</th>
                    <th className="py-2 pl-2 text-right font-semibold">À payer</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-50 dark:divide-gray-800">
                  {visibles.map((c) => {
                    const bloque = c.anomalies.length > 0;
                    return (
                      <tr
                        key={c.id_paiement}
                        onClick={() => !bloque && basculer(c.id_paiement)}
                        className={bloque ? "bg-red-50/50 dark:bg-red-950/10" : "cursor-pointer hover:bg-gray-50 dark:hover:bg-gray-800/50"}
                      >
                        <td data-selection className="py-2.5 pr-2">
                          <input
                            type="checkbox"
                            checked={!bloque && selection.has(c.id_paiement)}
                            disabled={bloque}
                            onChange={() => basculer(c.id_paiement)}
                            onClick={(e) => e.stopPropagation()}
                            aria-label={`Inclure ${c.prestataire.nom} ${c.prestataire.prenom}`}
                            className="accent-[#d61353] w-4 h-4"
                          />
                        </td>
                        <td data-titre className="py-2.5 px-2">
                          <p className="font-medium text-gray-900 dark:text-white">
                            {c.prestataire.nom} {c.prestataire.prenom}
                          </p>
                          {bloque ? (
                            <p className="text-xs text-red-600 dark:text-red-400">
                              {c.anomalies.map((a) => preparation.libelles_anomalies[a] ?? a).join(" · ")}
                              {c.lot_ouvert && ` (${c.lot_ouvert.reference})`}
                            </p>
                          ) : (
                            <p className="text-xs text-gray-400">{c.prestataire.contact}</p>
                          )}
                        </td>
                        <td data-label="Type" className="py-2.5 px-2 text-xs text-gray-600 dark:text-gray-300 whitespace-nowrap"><div>
                          {LIBELLES_TYPES[c.type] ?? c.type}
                          {c.statut === "PARTIEL" && <span className="block text-blue-600 dark:text-blue-400">Reste d&apos;un partiel</span>}
                        </div></td>
                        <td data-label="Numéro MoMo" className="py-2.5 px-2 font-mono text-xs text-gray-700 dark:text-gray-300">
                          {c.numero_momo_normalise ?? c.prestataire.numero_momo ?? "—"}
                        </td>
                        <td data-label="Nom du compte" className="py-2.5 px-2 text-xs text-gray-600 dark:text-gray-300">
                          {c.prestataire.nom_compte_momo || <span className="text-gray-400">—</span>}
                        </td>
                        <td data-label="À payer" className="py-2.5 pl-2 text-right font-semibold text-gray-900 dark:text-white whitespace-nowrap">
                          {formatMoney(c.reste)}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
              {visibles.length === 0 && (
                <p className="py-10 text-center text-sm text-gray-400">Aucun prestataire ne correspond à « {recherche} ».</p>
              )}
            </>
          )}
        </div>

        {/* Pied : récapitulatif et création */}
        <div className="p-5 border-t border-gray-100 dark:border-gray-800 space-y-3">
          <div className="flex flex-col sm:flex-row gap-3">
            <select
              value={format}
              onChange={(e) => setFormat(e.target.value)}
              disabled={!preparation}
              className="h-9 text-sm border border-gray-200 dark:border-gray-600 rounded-lg px-2.5 bg-white dark:bg-gray-800 text-gray-900 dark:text-white focus:border-[#d61353] focus:outline-none sm:w-60"
              aria-label="Format du fichier"
            >
              {(preparation?.formats ?? []).map((f) => (
                <option key={f.code} value={f.code}>
                  {f.libelle}
                </option>
              ))}
            </select>
            <input
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Note (optionnel) : ex. paiement 1re quinzaine"
              className="flex-1 h-9 text-sm border border-gray-200 dark:border-gray-600 rounded-lg px-3 bg-white dark:bg-gray-800 text-gray-900 dark:text-white focus:border-[#d61353] focus:outline-none"
            />
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <p className="text-sm text-gray-600 dark:text-gray-300 flex items-center gap-2">
              <Info className="w-4 h-4 text-gray-400 shrink-0" />
              <span>
                <strong className="text-gray-900 dark:text-white">{choisis.length}</strong> paiement{choisis.length > 1 ? "s" : ""} ·{" "}
                <strong className="text-[#d61353]">{formatMoney(total)}</strong>
                {nbChoisisMasques > 0 && (
                  <span className="block text-xs text-blue-600 dark:text-blue-400">
                    dont {nbChoisisMasques} masqué{nbChoisisMasques > 1 ? "s" : ""} par la recherche (toujours inclus dans le lot)
                  </span>
                )}
                <span className="block text-xs text-gray-400">Ces paiements seront bloqués jusqu&apos;à la validation ou l&apos;annulation du lot.</span>
              </span>
            </p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 text-sm rounded-lg bg-gray-100 hover:bg-gray-200 dark:bg-gray-800 dark:hover:bg-gray-700 text-gray-700 dark:text-gray-300 transition"
              >
                Annuler
              </button>
              <button
                type="button"
                onClick={creer}
                disabled={envoi || choisis.length === 0 || !format}
                className="flex items-center gap-2 px-4 py-2 text-sm rounded-lg bg-[#d61353] hover:bg-[#b01044] text-white font-medium disabled:opacity-50 disabled:cursor-not-allowed transition"
              >
                <Download className="w-4 h-4" />
                {envoi ? "Création…" : "Créer le lot et télécharger"}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
