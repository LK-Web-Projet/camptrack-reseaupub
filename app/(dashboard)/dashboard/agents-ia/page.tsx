"use client";

import { Fragment, useEffect, useState } from "react";
import ProtectedRoute from "@/components/ProtectedRoute";
import { useAuth } from "@/app/context/AuthContext";
import { Bot, ChevronDown, ChevronRight, ShieldAlert, CheckCircle2 } from "lucide-react";

interface Agent {
  id_user: string;
  nom: string;
  prenom: string;
  email: string;
  is_active: boolean;
}

interface Ligne {
  id: string;
  date: string;
  id_agent: string;
  agent: string;
  type: "action" | "refus";
  chemin: string;
  details: Record<string, unknown> | null;
  ip: string | null;
}

interface Reponse {
  agents: Agent[];
  activite: Ligne[];
  pagination: { page: number; totalPages: number; total: number };
}

const MOTIFS: Record<string, string> = {
  SUPPRESSION: "Suppression interdite",
  ZONE_PROTEGEE: "Zone protégée",
  EXPORT: "Export interdit",
  ROLE_ADMIN: "Rôle admin interdit",
  LIMITE_MINUTE: "Trop de requêtes / minute",
  LIMITE_JOUR: "Plafond journalier atteint",
};

const champCls =
  "px-3 h-9 text-sm border border-gray-200 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-700 text-gray-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#d61353]/30 focus:border-[#d61353]";

export default function ActiviteAgentsIaPage() {
  const { apiClient } = useAuth();
  const [agent, setAgent] = useState("");
  const [type, setType] = useState("");
  const [du, setDu] = useState("");
  const [au, setAu] = useState("");
  const [page, setPage] = useState(1);
  const [ouvert, setOuvert] = useState<string | null>(null);

  const params = new URLSearchParams({ page: String(page), limit: "50" });
  if (agent) params.set("agent", agent);
  if (type) params.set("type", type);
  if (du) params.set("du", du);
  if (au) params.set("au", au);
  const cle = params.toString();

  // Résultat associé à la requête qui l'a produit : une réponse ancienne ne remplace pas la courante,
  // et le chargement se déduit de l'écart entre la clé affichée et la clé demandée.
  const [resultat, setResultat] = useState<{ cle: string; donnees?: Reponse; erreur?: string } | null>(null);

  useEffect(() => {
    let annule = false;
    (async () => {
      try {
        const res = await apiClient(`/api/admin/agents-ia/activite?${cle}`);
        const json = await res.json().catch(() => ({}));
        if (annule) return;
        if (!res.ok) setResultat({ cle, erreur: json.error || "Impossible de charger l'activité" });
        else setResultat({ cle, donnees: json as Reponse });
      } catch {
        if (!annule) setResultat({ cle, erreur: "Impossible de charger l'activité" });
      }
    })();
    return () => {
      annule = true;
    };
  }, [apiClient, cle]);

  const chargement = resultat?.cle !== cle;
  const donnees = resultat?.donnees;
  const changerFiltre = (maj: () => void) => {
    maj();
    setPage(1);
  };

  return (
    <ProtectedRoute allowedRoles={["ADMIN"]}>
      <div className="min-h-screen bg-gray-50 dark:bg-gray-900 p-4 sm:p-6 space-y-5">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-amber-100 dark:bg-amber-900/30 flex items-center justify-center shrink-0">
            <Bot className="w-5 h-5 text-amber-700 dark:text-amber-300" />
          </div>
          <div>
            <h1 className="text-lg font-bold text-gray-900 dark:text-white">Activité des agents IA</h1>
            <p className="text-xs text-gray-500 dark:text-gray-400">
              Modifications faites et actions refusées par les comptes marqués « agent IA ». Les lectures ne sont pas
              notées.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-end gap-3 bg-white dark:bg-gray-800 rounded-xl border border-gray-100 dark:border-gray-700 p-4">
          <label className="flex flex-col gap-1 text-xs text-gray-500">
            Agent
            <select className={champCls} value={agent} onChange={(e) => changerFiltre(() => setAgent(e.target.value))}>
              <option value="">Tous les agents</option>
              {donnees?.agents.map((a) => (
                <option key={a.id_user} value={a.id_user}>
                  {a.prenom} {a.nom}
                  {a.is_active ? "" : " (désactivé)"}
                </option>
              ))}
            </select>
          </label>
          <label className="flex flex-col gap-1 text-xs text-gray-500">
            Type
            <select className={champCls} value={type} onChange={(e) => changerFiltre(() => setType(e.target.value))}>
              <option value="">Tout</option>
              <option value="action">Modifications</option>
              <option value="refus">Refus seulement</option>
            </select>
          </label>
          <label className="flex flex-col gap-1 text-xs text-gray-500">
            Du
            <input type="date" className={champCls} value={du} max={au || undefined} onChange={(e) => changerFiltre(() => setDu(e.target.value))} />
          </label>
          <label className="flex flex-col gap-1 text-xs text-gray-500">
            Au
            <input type="date" className={champCls} value={au} min={du || undefined} onChange={(e) => changerFiltre(() => setAu(e.target.value))} />
          </label>
          {donnees && (
            <p className="ml-auto text-xs text-gray-400">
              {donnees.pagination.total} entrée{donnees.pagination.total > 1 ? "s" : ""}
            </p>
          )}
        </div>

        <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-100 dark:border-gray-700 shadow-sm overflow-hidden">
          {chargement ? (
            <div className="flex justify-center py-16">
              <div className="w-8 h-8 border-4 border-[#d61353]/20 border-t-[#d61353] rounded-full animate-spin" />
            </div>
          ) : resultat?.erreur ? (
            <p className="py-16 text-center text-sm text-red-500">{resultat.erreur}</p>
          ) : donnees && donnees.agents.length === 0 ? (
            <p className="py-16 text-center text-sm text-gray-500">
              Aucun compte n&apos;est marqué « agent IA ». Cochez « Compte agent IA » sur l&apos;utilisateur concerné.
            </p>
          ) : !donnees || donnees.activite.length === 0 ? (
            <p className="py-16 text-center text-sm text-gray-500">Aucune activité pour ces filtres.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="min-w-full text-sm tableau-cartes">
                <thead>
                  <tr className="border-b border-gray-100 dark:border-gray-700 bg-gray-50/70 dark:bg-gray-700/30">
                    {["", "Date", "Agent", "Résultat", "Méthode", "Adresse", "Motif"].map((h) => (
                      <th key={h} className="px-4 py-3 text-left text-xs font-semibold text-gray-500 uppercase tracking-wider">
                        {h}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-50 dark:divide-gray-700/50">
                  {donnees.activite.map((l) => {
                    const d = l.details ?? {};
                    const estOuvert = ouvert === l.id;
                    return (
                      <Fragment key={l.id}>
                        <tr
                          className="hover:bg-gray-50/70 dark:hover:bg-gray-700/20 cursor-pointer"
                          onClick={() => setOuvert(estOuvert ? null : l.id)}
                        >
                          <td data-masque-mobile className="pl-4 py-3 text-gray-400">
                            {estOuvert ? <ChevronDown className="w-4 h-4" /> : <ChevronRight className="w-4 h-4" />}
                          </td>
                          <td data-label="Date" className="px-4 py-3 whitespace-nowrap text-gray-600 dark:text-gray-300">
                            {new Date(l.date).toLocaleString("fr-FR", { timeZone: "Africa/Porto-Novo" })}
                          </td>
                          <td data-titre className="px-4 py-3 text-gray-900 dark:text-white">{l.agent}</td>
                          <td data-label="Résultat" className="px-4 py-3">
                            {l.type === "refus" ? (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium bg-red-50 text-red-700 dark:bg-red-900/30 dark:text-red-300">
                                <ShieldAlert className="w-3 h-3" /> Refusé
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium bg-emerald-50 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-300">
                                <CheckCircle2 className="w-3 h-3" /> Autorisé
                              </span>
                            )}
                          </td>
                          <td data-label="Méthode" className="px-4 py-3 font-mono text-xs">{String(d.methode ?? "")}</td>
                          <td data-label="Adresse" className="px-4 py-3 font-mono text-xs text-gray-600 dark:text-gray-300">{l.chemin}</td>
                          <td data-label="Motif" className="px-4 py-3 text-xs text-gray-500">
                            {l.type === "refus" ? MOTIFS[String(d.motif)] ?? String(d.motif ?? "") : ""}
                          </td>
                        </tr>
                        {estOuvert && (
                          <tr className="bg-gray-50 dark:bg-gray-900/40">
                            <td colSpan={7} className="px-6 py-3">
                              <p className="text-xs text-gray-500 mb-1">IP : {l.ip ?? "inconnue"}</p>
                              <pre className="text-xs whitespace-pre-wrap break-all bg-white dark:bg-gray-800 border border-gray-100 dark:border-gray-700 rounded-lg p-3 max-h-80 overflow-auto">
                                {JSON.stringify(d, null, 2)}
                              </pre>
                            </td>
                          </tr>
                        )}
                      </Fragment>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
          {donnees && donnees.pagination.totalPages > 1 && (
            <div className="flex items-center justify-end gap-2 px-4 py-3 border-t border-gray-100 dark:border-gray-700 text-sm">
              <button
                className="px-3 h-8 rounded-lg border border-gray-200 dark:border-gray-600 disabled:opacity-40"
                disabled={page <= 1}
                onClick={() => setPage((p) => p - 1)}
              >
                Précédent
              </button>
              <span className="text-gray-500">
                Page {page} / {donnees.pagination.totalPages}
              </span>
              <button
                className="px-3 h-8 rounded-lg border border-gray-200 dark:border-gray-600 disabled:opacity-40"
                disabled={page >= donnees.pagination.totalPages}
                onClick={() => setPage((p) => p + 1)}
              >
                Suivant
              </button>
            </div>
          )}
        </div>
      </div>
    </ProtectedRoute>
  );
}
