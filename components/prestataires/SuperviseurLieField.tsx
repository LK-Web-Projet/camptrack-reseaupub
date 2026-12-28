"use client";

import { useEffect, useState } from "react";
import { useAuth } from "@/app/context/AuthContext";

export interface UtilisateurLie {
  id_user: string;
  nom: string;
  prenom: string;
}

interface SuperviseurOption extends UtilisateurLie {
  fiche_prestataire?: { id_prestataire: string; nom: string; prenom: string } | null;
}

interface SuperviseurLieFieldProps {
  value: string;
  onChange: (idUtilisateur: string) => void;
  /** Superviseur déjà relié : reste affiché même si son compte est désactivé. */
  actuel?: UtilisateurLie | null;
  idPrestataire?: string;
}

// Relie la fiche au compte superviseur de la même personne. Un superviseur déjà relié à une autre fiche
// est affiché mais pas sélectionnable (la même règle est revérifiée côté API).
export default function SuperviseurLieField({ value, onChange, actuel, idPrestataire }: SuperviseurLieFieldProps) {
  const { apiClient } = useAuth();
  const [superviseurs, setSuperviseurs] = useState<SuperviseurOption[]>([]);
  const [erreur, setErreur] = useState(false);

  useEffect(() => {
    let annule = false;
    (async () => {
      try {
        const res = await apiClient("/api/campagnes/superviseurs");
        if (!res.ok) throw new Error();
        const data = await res.json();
        if (!annule) setSuperviseurs(data.superviseurs ?? []);
      } catch {
        if (!annule) setErreur(true);
      }
    })();
    return () => { annule = true; };
  }, [apiClient]);

  const options: SuperviseurOption[] =
    actuel && !superviseurs.some((s) => s.id_user === actuel.id_user) ? [actuel, ...superviseurs] : superviseurs;

  return (
    <div>
      <label htmlFor="id_utilisateur" className="block text-sm font-medium mb-1">Cette personne est aussi le superviseur</label>
      <select
        id="id_utilisateur"
        name="id_utilisateur"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="w-full px-3 py-2 border rounded-lg dark:bg-gray-800 dark:border-gray-700 border-gray-300 dark:border-gray-600"
      >
        <option value="">Non, prestataire seulement</option>
        {options.map((s) => {
          const autreFiche = s.fiche_prestataire && s.fiche_prestataire.id_prestataire !== idPrestataire ? s.fiche_prestataire : null;
          return (
            <option key={s.id_user} value={s.id_user} disabled={!!autreFiche}>
              {s.nom} {s.prenom}{autreFiche ? ` (déjà relié à ${autreFiche.nom} ${autreFiche.prenom})` : ""}
            </option>
          );
        })}
      </select>
      <p className={`text-xs mt-1 ${erreur ? "text-red-500" : "text-gray-400"}`}>
        {erreur
          ? "Impossible de charger la liste des superviseurs."
          : "À remplir seulement si cette personne a aussi un compte superviseur."}
      </p>
    </div>
  );
}
