"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { ChevronDown, ChevronRight, RefreshCw, Search, X } from "lucide-react";
import AlerteSansProforma from "@/components/campagnes/AlerteSansProforma";

export interface CampagneOption {
  id_campagne: string;
  nom_campagne: string;
  numero_campagne?: string | null;
  date_debut?: string | null;
  id_campagne_parent?: string | null;
  id_proforma?: string | null;
  service?: { nom: string } | null;
  client?: { nom?: string | null; prenom?: string | null; entreprise?: string | null } | null;
}

interface Groupe {
  racine: CampagneOption;
  /** Tous les renouvellements de la chaîne (renouvellements de renouvellements inclus), du plus ancien au plus récent. */
  renouvellements: CampagneOption[];
}

interface Props {
  campagnes: CampagneOption[];
  value: string;
  onChange: (idCampagne: string) => void;
  loading?: boolean;
  /** Utilisé comme filtre : ajoute une entrée "Toutes les campagnes" (valeur "") et un bouton d'effacement. */
  allowClear?: boolean;
  placeholder?: string;
  className?: string;
}

const normaliser = (s: string) =>
  s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

const texteRecherche = (c: CampagneOption) =>
  normaliser(
    [c.nom_campagne, c.service?.nom, c.numero_campagne, c.client?.nom, c.client?.prenom, c.client?.entreprise]
      .filter(Boolean)
      .join(" ")
  );

const fmtDate = (d?: string | null) => (d ? new Date(d).toLocaleDateString("fr-FR") : "");

/**
 * Regroupe chaque renouvellement sous sa campagne d'origine. Un renouvellement pointe vers la
 * campagne qu'il renouvelle, qui peut elle-même être un renouvellement : on remonte donc la
 * chaîne jusqu'à la racine. Si un parent n'est pas dans la liste (droits restreints), la
 * campagne la plus haute disponible sert de racine.
 */
export function grouper(campagnes: CampagneOption[]): Groupe[] {
  const parId = new Map(campagnes.map((c) => [c.id_campagne, c]));
  const racineDe = (c: CampagneOption): CampagneOption => {
    let courante = c;
    const vues = new Set<string>();
    while (courante.id_campagne_parent && parId.has(courante.id_campagne_parent) && !vues.has(courante.id_campagne)) {
      vues.add(courante.id_campagne);
      courante = parId.get(courante.id_campagne_parent)!;
    }
    return courante;
  };

  const groupes = new Map<string, Groupe>();
  for (const c of campagnes) {
    const racine = racineDe(c);
    if (!groupes.has(racine.id_campagne)) groupes.set(racine.id_campagne, { racine, renouvellements: [] });
    if (racine.id_campagne !== c.id_campagne) groupes.get(racine.id_campagne)!.renouvellements.push(c);
  }
  const parDate = (a: CampagneOption, b: CampagneOption) =>
    new Date(a.date_debut ?? 0).getTime() - new Date(b.date_debut ?? 0).getTime();
  for (const g of groupes.values()) g.renouvellements.sort(parDate);

  return [...groupes.values()].sort((a, b) =>
    a.racine.nom_campagne.localeCompare(b.racine.nom_campagne, "fr", { sensitivity: "base" })
  );
}

function BadgeService({ nom }: { nom?: string | null }) {
  return (
    <span className="shrink-0 inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-semibold uppercase tracking-wide bg-[#d61353]/10 text-[#d61353]">
      {nom || "Sans service"}
    </span>
  );
}

export default function CampagneLotPicker({
  campagnes,
  value,
  onChange,
  loading = false,
  allowClear = false,
  placeholder,
  className = "sm:w-[26rem]",
}: Props) {
  const [ouvert, setOuvert] = useState(false);
  const [recherche, setRecherche] = useState("");
  const [deplies, setDeplies] = useState<Set<string>>(new Set());
  const conteneur = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function clicExterieur(e: MouseEvent) {
      if (conteneur.current && !conteneur.current.contains(e.target as Node)) setOuvert(false);
    }
    document.addEventListener("mousedown", clicExterieur);
    return () => document.removeEventListener("mousedown", clicExterieur);
  }, []);

  const groupes = useMemo(() => grouper(campagnes), [campagnes]);
  const selection = campagnes.find((c) => c.id_campagne === value);

  // Recherche : un groupe reste affiché si sa campagne d'origine OU l'un de ses renouvellements
  // correspond ; les renouvellements qui correspondent sont alors dépliés automatiquement.
  const q = normaliser(recherche.trim());
  const groupesVisibles = useMemo(() => {
    if (!q) return groupes.map((g) => ({ ...g, renouvellementsVisibles: g.renouvellements, forceDeplie: false }));
    return groupes
      .map((g) => {
        const racineOk = texteRecherche(g.racine).includes(q);
        const renouvOk = g.renouvellements.filter((r) => texteRecherche(r).includes(q));
        if (!racineOk && renouvOk.length === 0) return null;
        return {
          ...g,
          // Si la campagne d'origine correspond, on garde toute sa chaîne
          renouvellementsVisibles: racineOk ? g.renouvellements : renouvOk,
          forceDeplie: renouvOk.length > 0,
        };
      })
      .filter((g): g is NonNullable<typeof g> => g !== null);
  }, [groupes, q]);

  const choisir = (id: string) => {
    onChange(id);
    setOuvert(false);
    setRecherche("");
  };

  const basculerGroupe = (id: string) =>
    setDeplies((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  const ligne = (c: CampagneOption, estRenouvellement: boolean) => (
    <button
      type="button"
      onClick={() => choisir(c.id_campagne)}
      className={`flex-1 min-w-0 flex items-center gap-2 py-2 pr-3 text-left text-sm transition ${
        c.id_campagne === value ? "text-[#d61353] font-semibold" : "text-gray-800 dark:text-gray-200"
      }`}
    >
      {estRenouvellement && <RefreshCw className="w-3 h-3 text-amber-500 shrink-0" />}
      <BadgeService nom={c.service?.nom} />
      <span className="truncate">{c.nom_campagne}</span>
      {!c.id_proforma && <AlerteSansProforma compact />}
      <span className="ml-auto shrink-0 text-[11px] text-gray-400 font-normal">
        {c.numero_campagne || fmtDate(c.date_debut)}
      </span>
    </button>
  );

  return (
    <div ref={conteneur} className={`relative ${className}`}>
      <button
        type="button"
        onClick={() => setOuvert((o) => !o)}
        className="w-full h-9 flex items-center gap-2 px-2.5 text-sm text-left border border-gray-200 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-800 focus:border-[#d61353] focus:outline-none focus:ring-2 focus:ring-[#d61353]/20"
      >
        {loading ? (
          <span className="text-gray-400">Chargement des campagnes…</span>
        ) : selection ? (
          <>
            <BadgeService nom={selection.service?.nom} />
            {selection.id_campagne_parent && <RefreshCw className="w-3 h-3 text-amber-500 shrink-0" />}
            <span className="truncate text-gray-900 dark:text-white">{selection.nom_campagne}</span>
            {!selection.id_proforma && <AlerteSansProforma compact />}
          </>
        ) : (
          <span className={allowClear ? "text-gray-700 dark:text-gray-200" : "text-gray-400"}>
            {placeholder ?? (allowClear ? "Toutes les campagnes" : "Choisir une campagne…")}
          </span>
        )}
        {allowClear && selection ? (
          <span
            role="button"
            tabIndex={0}
            aria-label="Effacer le filtre campagne"
            onClick={(e) => { e.stopPropagation(); choisir(""); }}
            onKeyDown={(e) => { if (e.key === "Enter") { e.stopPropagation(); choisir(""); } }}
            className="ml-auto shrink-0 text-gray-400 hover:text-[#d61353]"
          >
            <X className="w-4 h-4" />
          </span>
        ) : (
          <ChevronDown className="w-4 h-4 text-gray-400 ml-auto shrink-0" />
        )}
      </button>

      {ouvert && (
        <div className="absolute z-30 mt-1 w-full sm:w-[34rem] bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-lg shadow-xl flex flex-col overflow-hidden">
          <div className="flex items-center gap-2 p-2 border-b border-gray-100 dark:border-gray-700">
            <Search className="w-4 h-4 text-gray-400 shrink-0" />
            <input
              autoFocus
              value={recherche}
              onChange={(e) => setRecherche(e.target.value)}
              placeholder="Rechercher : nom, service, client, numéro…"
              className="w-full text-sm bg-transparent outline-none text-gray-900 dark:text-white placeholder-gray-400"
            />
            {recherche && (
              <button type="button" onClick={() => setRecherche("")} aria-label="Effacer la recherche">
                <X className="w-4 h-4 text-gray-400 hover:text-gray-600" />
              </button>
            )}
          </div>

          <div className="max-h-80 overflow-y-auto py-1">
            {allowClear && !q && (
              <button
                type="button"
                onClick={() => choisir("")}
                className={`w-full flex items-center gap-2 px-3 py-2 text-left text-sm border-b border-gray-100 dark:border-gray-700 hover:bg-gray-50 dark:hover:bg-gray-700/50 ${
                  !value ? "text-[#d61353] font-semibold" : "text-gray-700 dark:text-gray-200"
                }`}
              >
                Toutes les campagnes
              </button>
            )}
            {groupesVisibles.length === 0 ? (
              <p className="px-3 py-6 text-center text-sm text-gray-400">Aucune campagne trouvée</p>
            ) : (
              groupesVisibles.map((g) => {
                const nb = g.renouvellementsVisibles.length;
                const deplie = nb > 0 && (g.forceDeplie || deplies.has(g.racine.id_campagne));
                return (
                  <div key={g.racine.id_campagne}>
                    <div className="flex items-center hover:bg-gray-50 dark:hover:bg-gray-700/50">
                      {nb > 0 ? (
                        <button
                          type="button"
                          onClick={() => basculerGroupe(g.racine.id_campagne)}
                          className="w-8 h-9 flex items-center justify-center text-gray-400 hover:text-gray-700 dark:hover:text-gray-200 shrink-0"
                          aria-label={deplie ? "Masquer les renouvellements" : "Afficher les renouvellements"}
                          title={`${g.renouvellements.length} renouvellement(s)`}
                        >
                          {deplie ? <ChevronDown className="w-4 h-4" /> : <ChevronRight className="w-4 h-4" />}
                        </button>
                      ) : (
                        <span className="w-8 shrink-0" />
                      )}
                      {ligne(g.racine, false)}
                      {g.renouvellements.length > 0 && !deplie && (
                        <span className="mr-3 shrink-0 text-[10px] font-medium text-amber-600 dark:text-amber-400">
                          +{g.renouvellements.length} renouv.
                        </span>
                      )}
                    </div>
                    {deplie &&
                      g.renouvellementsVisibles.map((r) => (
                        <div
                          key={r.id_campagne}
                          className="flex items-center pl-8 border-l-2 border-amber-200 dark:border-amber-900/60 ml-4 hover:bg-gray-50 dark:hover:bg-gray-700/50"
                        >
                          <span className="w-2 shrink-0" />
                          {ligne(r, true)}
                        </div>
                      ))}
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
}
