"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { X, FileText, ExternalLink, User as UserIcon, UserCheck, AlertCircle } from "lucide-react";
import { useAuth } from "@/app/context/AuthContext";
import { formatMoney, LIBELLES_TYPES } from "../lots/outils";
import { ouvrirJustificatif } from "./ouvrirJustificatif";

interface PaiementPrestataireLie {
  id_paiement: string;
  paiement_final: number;
  statut: string;
  type?: string | null;
  affectation: {
    campagne: {
      id_campagne: string;
      nom_campagne: string;
      numero_campagne?: string | null;
      service?: { nom: string } | null;
      client?: { nom?: string | null; entreprise?: string | null } | null;
    };
    prestataire: { id_prestataire: string; nom: string; prenom: string; contact?: string | null; plaque?: string | null };
  };
}

interface PaiementSuperviseurLie {
  id_paiement_superviseur: string;
  montant_total: number;
  statut: string;
  campagne: { id_campagne: string; nom_campagne: string };
  superviseur: { id_user: string; nom: string; prenom: string };
}

interface FactureDetail {
  id_facture: string;
  numero_facture: string;
  date_facture: string;
  montant_total: number;
  fournisseur_nom: string | null;
  fichier_url: string | null;
  description: string | null;
  created_by: string | null;
  created_at: string;
  paiements_prestataire: PaiementPrestataireLie[];
  paiements_superviseur: PaiementSuperviseurLie[];
}

const STATUTS: Record<string, { libelle: string; classe: string }> = {
  PAYE: { libelle: "Payé", classe: "bg-emerald-50 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-400" },
  PARTIEL: { libelle: "Partiel", classe: "bg-blue-50 text-blue-700 dark:bg-blue-900/30 dark:text-blue-400" },
  ANNULE: { libelle: "Annulé", classe: "bg-gray-100 text-gray-600 dark:bg-gray-700 dark:text-gray-400" },
  EN_ATTENTE: { libelle: "En attente", classe: "bg-amber-50 text-amber-700 dark:bg-amber-900/30 dark:text-amber-400" },
};

function BadgeStatut({ statut }: { statut: string }) {
  const s = STATUTS[statut] ?? STATUTS.EN_ATTENTE;
  return <span className={`inline-flex px-2 py-0.5 rounded-full text-[11px] font-medium whitespace-nowrap ${s.classe}`}>{s.libelle}</span>;
}

interface Props {
  idFacture: string;
  onClose: () => void;
}

export default function FactureDetailModal({ idFacture, onClose }: Props) {
  const { apiClient } = useAuth();
  const [facture, setFacture] = useState<FactureDetail | null>(null);
  const [erreur, setErreur] = useState<string | null>(null);

  useEffect(() => {
    let annule = false;
    (async () => {
      try {
        const res = await apiClient(`/api/factures/${idFacture}`);
        const data = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(data.error || "Impossible de charger la facture");
        if (!annule) setFacture(data.facture);
      } catch (err) {
        if (!annule) setErreur(err instanceof Error ? err.message : "Erreur inconnue");
      }
    })();
    return () => { annule = true; };
  }, [apiClient, idFacture]);

  const totalPrestataires = facture?.paiements_prestataire.reduce((s, p) => s + p.paiement_final, 0) ?? 0;
  const totalSuperviseurs = facture?.paiements_superviseur.reduce((s, p) => s + p.montant_total, 0) ?? 0;
  const totalLie = totalPrestataires + totalSuperviseurs;
  const ecart = facture ? facture.montant_total - totalLie : 0;
  const nbPrestataires = facture ? new Set(facture.paiements_prestataire.map((p) => p.affectation.prestataire.id_prestataire)).size : 0;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 max-sm:items-end max-sm:p-0">
      <div className="fixed inset-0 bg-black/50 backdrop-blur-sm" onClick={onClose} />
      <div className="relative z-10 w-full max-w-3xl bg-white dark:bg-gray-800 rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[90vh] max-sm:w-full max-sm:rounded-b-none max-sm:max-h-[92dvh] max-sm:border-b-[length:env(safe-area-inset-bottom)] max-sm:border-b-transparent max-sm:animate-in max-sm:slide-in-from-bottom max-sm:duration-200">
        <div className="flex items-center justify-between px-6 py-4 border-b border-gray-100 dark:border-gray-700">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-[#d61353]/10 flex items-center justify-center shrink-0">
              <FileText className="w-5 h-5 text-[#d61353]" />
            </div>
            <div className="min-w-0">
              <h2 className="text-base font-bold text-gray-900 dark:text-white truncate">
                Facture {facture?.numero_facture ?? "…"}
              </h2>
              {facture && (
                <p className="text-xs text-gray-400">
                  {new Date(facture.date_facture).toLocaleDateString("fr-FR")}
                  {facture.fournisseur_nom ? ` · ${facture.fournisseur_nom}` : ""}
                  {facture.created_by ? ` · ajoutée par ${facture.created_by}` : ""}
                </p>
              )}
            </div>
          </div>
          <button onClick={onClose} className="w-8 h-8 flex items-center justify-center rounded-lg text-gray-400 hover:bg-gray-100 dark:hover:bg-gray-700 transition max-sm:min-w-11 max-sm:min-h-11 max-sm:inline-flex max-sm:items-center max-sm:justify-center" aria-label="Fermer">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-6 space-y-5">
          {erreur ? (
            <p className="text-sm text-red-500 text-center py-8">{erreur}</p>
          ) : !facture ? (
            <div className="flex justify-center py-12">
              <div className="w-8 h-8 border-4 border-[#d61353]/20 border-t-[#d61353] rounded-full animate-spin" />
            </div>
          ) : (
            <>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                {[
                  { libelle: "Montant facture", valeur: formatMoney(facture.montant_total) },
                  { libelle: "Paiements liés", valeur: formatMoney(totalLie) },
                  { libelle: "Prestataires", valeur: String(nbPrestataires) },
                  { libelle: "Superviseurs", valeur: String(facture.paiements_superviseur.length) },
                ].map(({ libelle, valeur }) => (
                  <div key={libelle} className="rounded-xl border border-gray-100 dark:border-gray-700 p-3">
                    <p className="text-[11px] uppercase tracking-wide text-gray-400 font-medium">{libelle}</p>
                    <p className="text-sm font-bold text-gray-900 dark:text-white mt-0.5">{valeur}</p>
                  </div>
                ))}
              </div>

              {ecart !== 0 && (
                <div className="flex items-start gap-2 p-3 bg-amber-50 dark:bg-amber-900/20 border border-amber-200 dark:border-amber-800 rounded-xl text-xs text-amber-800 dark:text-amber-300">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>Écart de {formatMoney(Math.abs(ecart))} entre le montant de la facture et les paiements liés.</span>
                </div>
              )}

              {(facture.fichier_url || facture.description) && (
                <div className="flex flex-wrap items-center gap-3 text-sm">
                  {facture.fichier_url && (
                    <button type="button" onClick={() => ouvrirJustificatif(apiClient, facture.id_facture)} className="inline-flex items-center gap-1.5 text-[#d61353] hover:underline font-medium">
                      <ExternalLink className="w-4 h-4" /> Ouvrir le justificatif
                    </button>
                  )}
                  {facture.description && <p className="text-gray-500 dark:text-gray-400 italic">{facture.description}</p>}
                </div>
              )}

              <section>
                <h3 className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-gray-500 dark:text-gray-400 mb-2">
                  <UserIcon className="w-4 h-4" /> Prestataires ({facture.paiements_prestataire.length} paiement{facture.paiements_prestataire.length > 1 ? "s" : ""})
                </h3>
                {facture.paiements_prestataire.length === 0 ? (
                  <p className="text-sm text-gray-400">Aucun paiement prestataire lié.</p>
                ) : (
                  <div className="overflow-x-auto rounded-xl border border-gray-100 dark:border-gray-700">
                    <table className="min-w-full text-sm tableau-cartes">
                      <thead className="bg-gray-50/70 dark:bg-gray-700/30">
                        <tr className="text-[11px] uppercase tracking-wider text-gray-500 dark:text-gray-400">
                          <th className="px-3 py-2 text-left">Prestataire</th>
                          <th className="px-3 py-2 text-left">Campagne</th>
                          <th className="px-3 py-2 text-center">Type</th>
                          <th className="px-3 py-2 text-right">Montant</th>
                          <th className="px-3 py-2 text-center">Statut</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-gray-50 dark:divide-gray-700/50">
                        {facture.paiements_prestataire.map((p) => {
                          const { prestataire, campagne } = p.affectation;
                          return (
                            <tr key={p.id_paiement}>
                              <td data-titre className="px-3 py-2">
                                <Link href={`/prestataires/${prestataire.id_prestataire}`} className="font-medium text-gray-900 dark:text-white hover:underline">
                                  {prestataire.nom} {prestataire.prenom}
                                </Link>
                                <p className="text-xs text-gray-400">{[prestataire.contact, prestataire.plaque].filter(Boolean).join(" · ")}</p>
                              </td>
                              <td data-label="Campagne" className="px-3 py-2"><div>
                                <div className="flex items-center gap-1.5">
                                  {campagne.service?.nom && (
                                    <span className="px-1.5 py-0.5 rounded text-[10px] font-semibold uppercase bg-[#d61353]/10 text-[#d61353]">{campagne.service.nom}</span>
                                  )}
                                  <span className="text-gray-800 dark:text-gray-200">{campagne.nom_campagne}</span>
                                </div>
                                <p className="text-xs text-gray-400">{campagne.client?.entreprise || campagne.client?.nom}</p>
                              </div></td>
                              <td data-label="Type" className="px-3 py-2 text-center text-xs text-gray-600 dark:text-gray-300">{LIBELLES_TYPES[p.type ?? "INSTALLATION"] ?? p.type}</td>
                              <td data-label="Montant" className="px-3 py-2 text-right font-semibold text-gray-900 dark:text-white whitespace-nowrap">{formatMoney(p.paiement_final)}</td>
                              <td data-label="Statut" className="px-3 py-2 text-center"><BadgeStatut statut={p.statut} /></td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </section>

              {facture.paiements_superviseur.length > 0 && (
                <section>
                  <h3 className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-gray-500 dark:text-gray-400 mb-2">
                    <UserCheck className="w-4 h-4" /> Superviseurs ({facture.paiements_superviseur.length})
                  </h3>
                  <div className="overflow-x-auto rounded-xl border border-gray-100 dark:border-gray-700">
                    <table className="min-w-full text-sm tableau-cartes">
                      <tbody className="divide-y divide-gray-50 dark:divide-gray-700/50">
                        {facture.paiements_superviseur.map((p) => (
                          <tr key={p.id_paiement_superviseur}>
                            <td data-titre className="px-3 py-2 font-medium text-gray-900 dark:text-white">{p.superviseur.prenom} {p.superviseur.nom}</td>
                            <td data-label="Campagne" className="px-3 py-2 text-gray-700 dark:text-gray-300">{p.campagne.nom_campagne}</td>
                            <td data-label="Montant" className="px-3 py-2 text-right font-semibold whitespace-nowrap text-gray-900 dark:text-white">{formatMoney(p.montant_total)}</td>
                            <td data-label="Statut" className="px-3 py-2 text-center"><BadgeStatut statut={p.statut} /></td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </section>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
