"use client";

import React, { useState, useMemo, useEffect } from "react";
import {
  ShieldCheck,
  Search,
  Lock,
  Save,
  RotateCcw,
  Info,
  ChevronDown,
  ChevronsDownUp,
  ChevronsUpDown,
  ArrowLeft,
  AlertTriangle,
  LayoutList,
  Settings2,
} from "lucide-react";
import { toast } from "react-toastify";
import { useConfirm } from "@/components/providers/ConfirmProvider";
import { PROFILS_ATTRIBUABLES } from "@/lib/rbac/catalog";

interface PermissionItem {
  id_permission: string;
  code: string;
  nom: string;
  description?: string | null;
  module: string;
  type: string;
  is_sensitive: boolean;
}

interface RoleData {
  id_role: string;
  code: string;
  nom: string;
  description?: string | null;
  is_system: boolean;
  is_active: boolean;
  restreindre_campagnes: boolean;
  profil: string;
  permissions: string[];
}

interface ModuleInfo {
  id: string;
  label: string;
}

interface RoleMatrixEditorProps {
  role: RoleData;
  modules: ModuleInfo[];
  allPermissions: PermissionItem[];
  onSave: (updatedData: {
    nom: string;
    description?: string;
    is_active: boolean;
    restreindre_campagnes: boolean;
    profil?: string;
    permissions: string[];
  }) => Promise<void>;
  onCancel: () => void;
}

// Les pages (module "navigation" du catalogue) sont rangées avec les actions de leur domaine :
// "page.clients" va dans la section Clients. Par défaut page.x → module x.
const SECTION_DES_PAGES: Record<string, string> = {
  "page.dashboard": "statistiques",
  "page.configurations_paiement": "paiements",
  "page.capture": "captures",
  "page.photos_a_traiter": "captures",
  "page.users": "administration",
  "page.roles": "administration",
  "page.api_keys": "administration",
  "page.parametres": "administration",
};

const LIBELLES_SECTIONS: Record<string, string> = {
  statistiques: "Tableau de bord & Statistiques",
};

type Filtre = "toutes" | "accordees" | "refusees";

interface Section {
  id: string;
  label: string;
  pages: PermissionItem[];
  actions: PermissionItem[];
}

export default function RoleMatrixEditor({
  role,
  modules,
  allPermissions,
  onSave,
  onCancel,
}: RoleMatrixEditorProps) {
  const confirmer = useConfirm();
  const [nom, setNom] = useState(role.nom);
  const [description, setDescription] = useState(role.description || "");
  const [isActive, setIsActive] = useState(role.is_active);
  const [restreindreCampagnes, setRestreindreCampagnes] = useState(role.restreindre_campagnes);
  const [profil, setProfil] = useState(role.profil);
  const [selectedPermissions, setSelectedPermissions] = useState<Set<string>>(
    new Set(role.permissions)
  );
  const [search, setSearch] = useState("");
  const [filtre, setFiltre] = useState<Filtre>("toutes");
  const [sectionsOuvertes, setSectionsOuvertes] = useState<Set<string>>(new Set());
  const [parametresOuverts, setParametresOuverts] = useState(false);
  const [isSaving, setIsSaving] = useState(false);

  const isRoleAdmin = role.code === "ADMIN";
  const estCochee = (code: string) => isRoleAdmin || selectedPermissions.has(code);

  // Sections : une par domaine, pages d'abord puis actions
  const sections = useMemo<Section[]>(() => {
    const parId = new Map<string, Section>();
    modules.forEach((m) =>
      parId.set(m.id, { id: m.id, label: LIBELLES_SECTIONS[m.id] ?? m.label, pages: [], actions: [] })
    );
    allPermissions.forEach((p) => {
      if (p.type === "PAGE") {
        const cible = SECTION_DES_PAGES[p.code] ?? p.code.replace(/^page\./, "");
        // Page sans domaine correspondant : elle reste dans sa section d'origine
        (parId.get(cible) ?? parId.get(p.module))?.pages.push(p);
      } else {
        parId.get(p.module)?.actions.push(p);
      }
    });
    return Array.from(parId.values()).filter((s) => s.pages.length + s.actions.length > 0);
  }, [allPermissions, modules]);

  // Modifications non enregistrées (permissions ajoutées/retirées + champs du rôle)
  const nbModifications = useMemo(() => {
    const initiales = new Set(role.permissions);
    let n = 0;
    selectedPermissions.forEach((c) => !initiales.has(c) && n++);
    initiales.forEach((c) => !selectedPermissions.has(c) && n++);
    if (nom.trim() !== role.nom) n++;
    if ((description.trim() || "") !== (role.description || "")) n++;
    if (isActive !== role.is_active) n++;
    if (restreindreCampagnes !== role.restreindre_campagnes) n++;
    if (!role.is_system && profil !== role.profil) n++;
    return n;
  }, [role, selectedPermissions, nom, description, isActive, restreindreCampagnes, profil]);

  // Avertir avant de quitter l'onglet avec des changements non enregistrés
  useEffect(() => {
    if (nbModifications === 0) return;
    const avertir = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", avertir);
    return () => window.removeEventListener("beforeunload", avertir);
  }, [nbModifications]);

  const correspond = (p: PermissionItem) => {
    const q = search.toLowerCase().trim();
    const okRecherche =
      !q || p.nom.toLowerCase().includes(q) || p.code.toLowerCase().includes(q);
    const okFiltre =
      filtre === "toutes" || (filtre === "accordees" ? estCochee(p.code) : !estCochee(p.code));
    return okRecherche && okFiltre;
  };

  const rechercheActive = search.trim() !== "" || filtre !== "toutes";

  const basculerSection = (id: string) =>
    setSectionsOuvertes((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  const togglePermission = (p: PermissionItem) => {
    if (isRoleAdmin) {
      toast.info("Le rôle Administrateur possède obligatoirement toutes les permissions.");
      return;
    }
    if (p.is_sensitive) {
      toast.warning("Cette permission est réservée au rôle Administrateur.");
      return;
    }
    setSelectedPermissions((prev) => {
      const next = new Set(prev);
      if (next.has(p.code)) next.delete(p.code);
      else next.add(p.code);
      return next;
    });
  };

  const toggleSection = (section: Section) => {
    if (isRoleAdmin) return;
    const attribuables = [...section.pages, ...section.actions].filter((p) => !p.is_sensitive);
    const toutesCochees = attribuables.every((p) => selectedPermissions.has(p.code));
    setSelectedPermissions((prev) => {
      const next = new Set(prev);
      attribuables.forEach((p) => (toutesCochees ? next.delete(p.code) : next.add(p.code)));
      return next;
    });
  };

  const annulerModifications = () => {
    setNom(role.nom);
    setDescription(role.description || "");
    setIsActive(role.is_active);
    setRestreindreCampagnes(role.restreindre_campagnes);
    setProfil(role.profil);
    setSelectedPermissions(new Set(role.permissions));
  };

  const quitter = async () => {
    if (nbModifications > 0 && !(await confirmer({ titre: "Modifications non enregistrées", message: "Des modifications ne sont pas enregistrées. Quitter quand même ?", libelleConfirmer: "Quitter", libelleAnnuler: "Rester", danger: true }))) {
      return;
    }
    onCancel();
  };

  const handleFormSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!nom.trim()) {
      toast.error("Le nom du rôle est requis");
      setParametresOuverts(true);
      return;
    }

    try {
      setIsSaving(true);
      await onSave({
        nom: nom.trim(),
        description: description.trim() || undefined,
        is_active: isActive,
        restreindre_campagnes: restreindreCampagnes,
        ...(role.is_system ? {} : { profil }),
        permissions: Array.from(selectedPermissions),
      });
      toast.success("Rôle et permissions enregistrés avec succès !");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Erreur d'enregistrement");
    } finally {
      setIsSaving(false);
    }
  };

  const libelleProfil =
    PROFILS_ATTRIBUABLES.find((p) => p.code === profil)?.nom ?? (role.is_system ? role.nom : profil);

  return (
    <form onSubmit={handleFormSubmit} className="space-y-4">
      {/* Barre d'actions collante : toujours visible pendant le défilement */}
      <div className="sticky top-0 z-20 -mx-1 px-1 py-2 bg-gray-50/90 dark:bg-gray-900/90 backdrop-blur">
        <div className="bg-white dark:bg-gray-800 rounded-2xl border border-gray-150 dark:border-gray-700 shadow-sm px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={quitter}
              title="Retour à la liste des rôles"
              className="p-2 rounded-xl text-gray-500 hover:text-gray-900 dark:hover:text-white hover:bg-gray-100 dark:hover:bg-gray-700 transition"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
            <div className="w-9 h-9 rounded-xl bg-[#d61353]/10 flex items-center justify-center text-[#d61353] shrink-0">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="text-base font-bold text-gray-900 dark:text-white truncate">{role.nom}</h2>
                <span className="px-2 py-0.5 rounded-full text-[11px] font-mono font-medium bg-gray-100 dark:bg-gray-700 text-gray-700 dark:text-gray-300">
                  {role.code}
                </span>
                {role.is_system && (
                  <span className="px-2 py-0.5 rounded-full text-[11px] font-medium bg-blue-50 text-blue-700 dark:bg-blue-900/40 dark:text-blue-300">
                    Système
                  </span>
                )}
              </div>
              <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">
                {isRoleAdmin
                  ? "Toutes les permissions, non modifiable"
                  : `${selectedPermissions.size} permission${selectedPermissions.size > 1 ? "s" : ""} accordée${selectedPermissions.size > 1 ? "s" : ""}`}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 self-end sm:self-auto">
            {nbModifications > 0 && (
              <>
                <span className="text-xs font-medium text-amber-600 dark:text-amber-400 flex items-center gap-1">
                  <span className="w-2 h-2 rounded-full bg-amber-500" />
                  {nbModifications} modification{nbModifications > 1 ? "s" : ""} non enregistrée{nbModifications > 1 ? "s" : ""}
                </span>
                <button
                  type="button"
                  onClick={annulerModifications}
                  title="Revenir à l'état enregistré"
                  className="p-2 rounded-xl border border-gray-200 dark:border-gray-600 text-gray-600 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-700 transition"
                >
                  <RotateCcw className="w-4 h-4" />
                </button>
              </>
            )}
            {!isRoleAdmin && (
              <button
                type="submit"
                disabled={isSaving || nbModifications === 0}
                className="px-5 py-2 text-sm font-semibold rounded-xl bg-[#d61353] hover:bg-[#b01044] text-white shadow-sm flex items-center gap-2 transition disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {isSaving ? (
                  <span className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                ) : (
                  <Save className="w-4 h-4" />
                )}
                {isSaving ? "Enregistrement..." : "Enregistrer"}
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Paramètres du rôle (repliable, résumé visible quand fermé) */}
      <div className="bg-white dark:bg-gray-800 rounded-2xl border border-gray-150 dark:border-gray-700 shadow-sm overflow-hidden">
        <button
          type="button"
          onClick={() => setParametresOuverts((o) => !o)}
          aria-expanded={parametresOuverts}
          className="w-full px-5 py-4 flex items-center justify-between gap-3 text-left hover:bg-gray-50/60 dark:hover:bg-gray-750/30 transition"
        >
          <div className="flex items-center gap-3 min-w-0">
            <Settings2 className="w-4 h-4 text-gray-400 shrink-0" />
            <span className="text-sm font-bold text-gray-900 dark:text-white">Paramètres du rôle</span>
            {!parametresOuverts && (
              <div className="hidden sm:flex items-center gap-1.5 flex-wrap">
                <Pastille>{libelleProfil}</Pastille>
                {restreindreCampagnes && <Pastille ton="ambre">Propres campagnes</Pastille>}
                <Pastille ton={isActive ? "vert" : "rouge"}>{isActive ? "Actif" : "Inactif"}</Pastille>
              </div>
            )}
          </div>
          <ChevronDown
            className={`w-4 h-4 text-gray-400 shrink-0 transition-transform ${parametresOuverts ? "rotate-180" : ""}`}
          />
        </button>

        {parametresOuverts && (
          <div className="px-5 pb-5 pt-1 space-y-5 border-t border-gray-100 dark:border-gray-700">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-5 pt-4">
              <div>
                <label className="block text-xs font-semibold uppercase text-gray-500 dark:text-gray-400 mb-1">
                  Nom du rôle
                </label>
                <input
                  type="text"
                  value={nom}
                  onChange={(e) => setNom(e.target.value)}
                  required
                  disabled={isRoleAdmin}
                  className="w-full px-3.5 py-2 text-sm rounded-xl border border-gray-200 dark:border-gray-600 bg-white dark:bg-gray-750 text-gray-900 dark:text-white focus:ring-2 focus:ring-[#d61353]/20 focus:border-[#d61353] outline-none transition disabled:opacity-60"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold uppercase text-gray-500 dark:text-gray-400 mb-1">
                  Description
                </label>
                <input
                  type="text"
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  disabled={isRoleAdmin}
                  placeholder="Description du périmètre métier..."
                  className="w-full px-3.5 py-2 text-sm rounded-xl border border-gray-200 dark:border-gray-600 bg-white dark:bg-gray-750 text-gray-900 dark:text-white focus:ring-2 focus:ring-[#d61353]/20 focus:border-[#d61353] outline-none transition disabled:opacity-60"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {/* Profil métier (fixe pour un rôle système : c'est le rôle lui-même) */}
              <div className="p-4 rounded-xl border border-gray-150 dark:border-gray-700 bg-gray-50/60 dark:bg-gray-750/30">
                <label className="text-sm font-semibold text-gray-900 dark:text-white block">
                  Profil métier
                </label>
                <p className="text-xs text-gray-500 dark:text-gray-400 mt-1 mb-2 leading-relaxed">
                  Règles hors permissions : seul un profil Superviseur peut être nommé superviseur d&apos;une campagne.
                </p>
                <select
                  value={profil}
                  disabled={role.is_system}
                  onChange={(e) => setProfil(e.target.value)}
                  className="w-full px-3 py-2 text-sm rounded-xl border border-gray-200 dark:border-gray-600 bg-white dark:bg-gray-750 text-gray-900 dark:text-white outline-none focus:ring-2 focus:ring-[#d61353]/20 focus:border-[#d61353] transition disabled:opacity-60"
                >
                  {role.is_system && <option value={role.profil}>{role.nom}</option>}
                  {!role.is_system &&
                    PROFILS_ATTRIBUABLES.map((p) => (
                      <option key={p.code} value={p.code}>
                        {p.nom}
                      </option>
                    ))}
                </select>
              </div>

              <Interrupteur
                titre="Restreindre aux propres campagnes"
                texte="L'utilisateur ne consulte et ne modifie que les campagnes dont il est le superviseur."
                actif={restreindreCampagnes}
                desactive={isRoleAdmin}
                onChange={() => setRestreindreCampagnes(!restreindreCampagnes)}
              />

              <Interrupteur
                titre="Rôle actif"
                texte={
                  isActive
                    ? "Les utilisateurs du rôle ont accès selon leurs permissions."
                    : "Les utilisateurs du rôle perdent immédiatement leurs accès."
                }
                actif={isActive}
                couleur="bg-emerald-500"
                desactive={isRoleAdmin}
                onChange={() => setIsActive(!isActive)}
              />
            </div>
          </div>
        )}
      </div>

      {/* Permissions : une section repliable par domaine */}
      <div className="bg-white dark:bg-gray-800 rounded-2xl border border-gray-150 dark:border-gray-700 shadow-sm overflow-hidden">
        <div className="p-4 border-b border-gray-100 dark:border-gray-700 flex flex-col lg:flex-row lg:items-center justify-between gap-3 bg-gray-50/40 dark:bg-gray-800/80">
          <div className="flex items-center gap-2">
            <LayoutList className="w-4 h-4 text-gray-400" />
            <h3 className="text-sm font-bold text-gray-900 dark:text-white">Pages et actions autorisées</h3>
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center gap-2">
            <div className="relative w-full sm:w-60">
              <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Filtrer une permission..."
                className="w-full pl-9 pr-3 py-1.5 text-xs rounded-xl border border-gray-200 dark:border-gray-600 bg-white dark:bg-gray-750 text-gray-900 dark:text-white outline-none focus:ring-2 focus:ring-[#d61353]/20 focus:border-[#d61353] transition"
              />
            </div>

            <div className="inline-flex rounded-xl border border-gray-200 dark:border-gray-600 p-0.5 bg-white dark:bg-gray-750 text-xs">
              {(
                [
                  ["toutes", "Toutes"],
                  ["accordees", "Accordées"],
                  ["refusees", "Non accordées"],
                ] as [Filtre, string][]
              ).map(([valeur, libelle]) => (
                <button
                  key={valeur}
                  type="button"
                  onClick={() => setFiltre(valeur)}
                  className={`px-2.5 py-1 rounded-lg font-medium transition ${
                    filtre === valeur
                      ? "bg-[#d61353] text-white"
                      : "text-gray-600 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-700"
                  }`}
                >
                  {libelle}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => setSectionsOuvertes(new Set(sections.map((s) => s.id)))}
                title="Tout déplier"
                className="p-1.5 rounded-lg text-gray-500 hover:text-gray-900 dark:hover:text-white hover:bg-gray-100 dark:hover:bg-gray-700 transition"
              >
                <ChevronsUpDown className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => setSectionsOuvertes(new Set())}
                title="Tout replier"
                className="p-1.5 rounded-lg text-gray-500 hover:text-gray-900 dark:hover:text-white hover:bg-gray-100 dark:hover:bg-gray-700 transition"
              >
                <ChevronsDownUp className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>

        <div className="divide-y divide-gray-100 dark:divide-gray-700/70">
          {sections.map((section) => {
            const toutes = [...section.pages, ...section.actions];
            const pagesVisibles = section.pages.filter(correspond);
            const actionsVisibles = section.actions.filter(correspond);
            if (rechercheActive && pagesVisibles.length + actionsVisibles.length === 0) return null;

            const verrouillee = toutes.every((p) => p.is_sensitive);
            const attribuables = toutes.filter((p) => !p.is_sensitive);
            const nbCochees = toutes.filter((p) => estCochee(p.code)).length;
            const toutesCochees = attribuables.length > 0 && attribuables.every((p) => estCochee(p.code));
            const ouverte = rechercheActive || sectionsOuvertes.has(section.id);

            // Page visible dans le menu ?
            const pageAccordee = section.pages.some((p) => estCochee(p.code));
            // Incohérences fréquentes : page sans droit de consultation, ou droits sans la page
            const lectures = section.actions.filter((p) => /\.lecture$/.test(p.code));
            const alerte =
              isRoleAdmin || verrouillee
                ? null
                : pageAccordee && lectures.length > 0 && !lectures.some((p) => estCochee(p.code))
                  ? `La page s'affichera sans données : accordez aussi « ${lectures[0].nom} ».`
                  : section.pages.length > 0 && !pageAccordee && section.actions.some((p) => estCochee(p.code))
                    ? "Absente du menu : ces droits ne servent que par lien direct (ex. depuis une fiche campagne)."
                    : null;

            return (
              <div key={section.id}>
                <div
                  role="button"
                  tabIndex={0}
                  aria-expanded={ouverte}
                  onClick={() => basculerSection(section.id)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      basculerSection(section.id);
                    }
                  }}
                  className="px-5 py-3.5 flex items-center justify-between gap-3 cursor-pointer select-none hover:bg-gray-50/70 dark:hover:bg-gray-750/30 transition"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <ChevronDown
                      className={`w-4 h-4 text-gray-400 shrink-0 transition-transform ${ouverte ? "" : "-rotate-90"}`}
                    />
                    <span className="text-sm font-semibold text-gray-900 dark:text-white truncate">
                      {section.label}
                    </span>
                    {verrouillee ? (
                      <Pastille ton="rouge">
                        <Lock className="w-3 h-3" /> Réservé admin
                      </Pastille>
                    ) : (
                      section.pages.length > 0 && (
                        <Pastille ton={pageAccordee ? "vert" : "gris"}>
                          {pageAccordee ? "Dans le menu" : "Hors menu"}
                        </Pastille>
                      )
                    )}
                    {alerte && (
                      <span title={alerte}>
                        <AlertTriangle className="w-4 h-4 text-amber-500 shrink-0" />
                      </span>
                    )}
                  </div>

                  <div className="flex items-center gap-3 shrink-0">
                    <div className="hidden sm:flex items-center gap-2">
                      <div className="w-20 h-1.5 rounded-full bg-gray-100 dark:bg-gray-700 overflow-hidden">
                        <div
                          className="h-full bg-[#d61353] transition-all"
                          style={{ width: `${(nbCochees / toutes.length) * 100}%` }}
                        />
                      </div>
                      <span className="text-xs text-gray-400 font-medium tabular-nums w-10 text-right">
                        {nbCochees}/{toutes.length}
                      </span>
                    </div>
                    {!isRoleAdmin && !verrouillee && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          toggleSection(section);
                        }}
                        className="text-xs font-medium text-[#d61353] hover:text-[#b01044] hover:underline transition w-24 text-right"
                      >
                        {toutesCochees ? "Tout retirer" : "Tout accorder"}
                      </button>
                    )}
                  </div>
                </div>

                {ouverte && (
                  <div className="px-5 pb-5 space-y-4">
                    {alerte && (
                      <p className="flex items-start gap-2 text-xs text-amber-700 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900/50 rounded-xl px-3 py-2">
                        <Info className="w-3.5 h-3.5 mt-0.5 shrink-0" />
                        {alerte}
                      </p>
                    )}

                    {pagesVisibles.length > 0 && (
                      <GroupePermissions
                        titre="Accès aux pages (menu)"
                        permissions={pagesVisibles}
                        estCochee={estCochee}
                        desactive={(p) => isRoleAdmin || p.is_sensitive}
                        onToggle={togglePermission}
                      />
                    )}
                    {actionsVisibles.length > 0 && (
                      <GroupePermissions
                        titre="Actions"
                        permissions={actionsVisibles}
                        estCochee={estCochee}
                        desactive={(p) => isRoleAdmin || p.is_sensitive}
                        onToggle={togglePermission}
                      />
                    )}
                  </div>
                )}
              </div>
            );
          })}

          {rechercheActive &&
            sections.every((s) => [...s.pages, ...s.actions].filter(correspond).length === 0) && (
              <p className="px-5 py-10 text-center text-sm text-gray-400">
                Aucune permission ne correspond à ce filtre.
              </p>
            )}
        </div>
      </div>
    </form>
  );
}

function Pastille({
  children,
  ton = "gris",
}: {
  children: React.ReactNode;
  ton?: "gris" | "vert" | "rouge" | "ambre";
}) {
  const couleurs = {
    gris: "bg-gray-100 text-gray-600 dark:bg-gray-700 dark:text-gray-300",
    vert: "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300",
    rouge: "bg-red-50 text-red-700 dark:bg-red-950/40 dark:text-red-300",
    ambre: "bg-amber-50 text-amber-700 dark:bg-amber-950/40 dark:text-amber-300",
  };
  return (
    <span className={`px-2 py-0.5 rounded-full text-[11px] font-medium inline-flex items-center gap-1 shrink-0 ${couleurs[ton]}`}>
      {children}
    </span>
  );
}

function Interrupteur({
  titre,
  texte,
  actif,
  desactive,
  couleur = "bg-[#d61353]",
  onChange,
}: {
  titre: string;
  texte: string;
  actif: boolean;
  desactive?: boolean;
  couleur?: string;
  onChange: () => void;
}) {
  return (
    <div className="flex items-start justify-between gap-3 p-4 rounded-xl border border-gray-150 dark:border-gray-700 bg-gray-50/60 dark:bg-gray-750/30">
      <div>
        <span className="text-sm font-semibold text-gray-900 dark:text-white">{titre}</span>
        <p className="text-xs text-gray-500 dark:text-gray-400 mt-1 leading-relaxed">{texte}</p>
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={actif}
        disabled={desactive}
        onClick={onChange}
        className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none disabled:opacity-50 disabled:cursor-not-allowed ${
          actif ? couleur : "bg-gray-300 dark:bg-gray-600"
        }`}
      >
        <span
          className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow-md ring-0 transition duration-200 ease-in-out ${
            actif ? "translate-x-5" : "translate-x-0"
          }`}
        />
      </button>
    </div>
  );
}

function GroupePermissions({
  titre,
  permissions,
  estCochee,
  desactive,
  onToggle,
}: {
  titre: string;
  permissions: PermissionItem[];
  estCochee: (code: string) => boolean;
  desactive: (p: PermissionItem) => boolean;
  onToggle: (p: PermissionItem) => void;
}) {
  return (
    <div>
      <p className="text-[11px] font-semibold uppercase tracking-wide text-gray-400 mb-2">{titre}</p>
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2.5">
        {permissions.map((p) => {
          const coche = estCochee(p.code);
          const bloque = desactive(p);
          return (
            <button
              key={p.code}
              type="button"
              role="switch"
              aria-checked={coche}
              disabled={bloque}
              onClick={() => onToggle(p)}
              className={`flex items-start justify-between gap-3 p-3 rounded-xl border text-left transition ${
                coche
                  ? "bg-pink-50/40 dark:bg-pink-950/20 border-pink-200 dark:border-pink-900/50"
                  : "bg-white dark:bg-gray-750/30 border-gray-150 dark:border-gray-700/80 hover:border-gray-300 dark:hover:border-gray-600"
              } ${bloque ? "cursor-not-allowed opacity-70" : "cursor-pointer"}`}
            >
              <span className="flex-1 min-w-0">
                <span className="flex items-center gap-1.5 flex-wrap">
                  <span className="text-xs font-semibold text-gray-900 dark:text-white">{p.nom}</span>
                  {p.is_sensitive && (
                    <span className="px-1.5 rounded text-[10px] font-medium bg-red-100 dark:bg-red-950 text-red-700 dark:text-red-300 inline-flex items-center gap-0.5">
                      <Lock className="w-2.5 h-2.5" />
                      Admin
                    </span>
                  )}
                </span>
                <span className="font-mono text-[10.5px] text-gray-400 block mt-0.5 break-all">{p.code}</span>
              </span>
              <span
                className={`relative inline-flex h-5 w-9 shrink-0 rounded-full border-2 border-transparent transition-colors ${
                  coche ? "bg-[#d61353]" : "bg-gray-300 dark:bg-gray-600"
                }`}
              >
                <span
                  className={`pointer-events-none inline-block h-4 w-4 transform rounded-full bg-white shadow transition ${
                    coche ? "translate-x-4" : "translate-x-0"
                  }`}
                />
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
