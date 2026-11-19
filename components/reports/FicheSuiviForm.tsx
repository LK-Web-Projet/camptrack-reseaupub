"use client"

import { FLUX_LIBELLES, FLUX_VALEURS, type ChampTexteFiche, type FicheSaisie } from "@/lib/fiche-suivi"

/**
 * Champs de la « Fiche de suivi terrain » à remplir avant de générer le rapport client
 * (services sans véhicule). Ce qui est saisi va dans le PDF et est enregistré sur la campagne.
 */

interface ChampDef {
  champ: ChampTexteFiche
  label: string
  multiligne?: boolean
  placeholder?: string
  max: number
}

const COURT = 200
const LONG = 1000

const GROUPES: { titre: string; champs: ChampDef[] }[] = [
  {
    titre: "Horaires & matériel",
    champs: [
      { champ: "heure_debut", label: "Heure de début", placeholder: "ex. 08h00", max: 20 },
      { champ: "heure_fin", label: "Heure de fin", placeholder: "ex. 17h30", max: 20 },
      { champ: "materiel", label: "Matériel utilisé", multiligne: true, max: COURT },
      { champ: "etat_avant", label: "État du matériel avant déploiement", multiligne: true, max: COURT },
      { champ: "etat_apres", label: "État du matériel après déploiement", multiligne: true, max: COURT },
    ],
  },
  {
    titre: "Déploiement",
    champs: [{ champ: "itineraire", label: "Itinéraire / axes couverts", multiligne: true, max: 300 }],
  },
  {
    titre: "Observations terrain",
    champs: [
      { champ: "visibilite", label: "Visibilité du message", multiligne: true, max: LONG },
      { champ: "reaction_public", label: "Réaction du public", multiligne: true, max: LONG },
      { champ: "incidents", label: "Incidents ou difficultés", multiligne: true, max: LONG },
      { champ: "recommandations", label: "Recommandations", multiligne: true, max: LONG },
      { champ: "retards", label: "Retards éventuels", multiligne: true, max: LONG },
      { champ: "commentaire", label: "Commentaire", multiligne: true, max: LONG },
    ],
  },
]

const inputCls =
  "w-full px-3 py-2 border border-gray-200 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-700 text-sm text-gray-900 dark:text-white placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-[#d61353]/30"
const labelCls = "block text-xs font-semibold text-gray-500 dark:text-gray-400 uppercase tracking-wide mb-1"

export default function FicheSuiviForm({
  valeur,
  onChange,
  infoEnregistrement,
}: {
  valeur: FicheSaisie
  onChange: (v: FicheSaisie) => void
  /** Ex. « Enregistrée le 18/11/2026 par Awa K. » */
  infoEnregistrement?: string | null
}) {
  const maj = (champ: keyof FicheSaisie, v: string | null) => onChange({ ...valeur, [champ]: v })

  return (
    <div className="space-y-4">
      <div>
        <h4 className="font-semibold text-gray-900 dark:text-white text-sm">Fiche de suivi terrain</h4>
        <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">
          Ces informations sont imprimées dans la fiche du rapport et enregistrées sur la campagne. Un champ
          laissé vide reste une ligne à compléter à la main.
          {infoEnregistrement && <span className="block mt-0.5 text-gray-400">{infoEnregistrement}</span>}
        </p>
      </div>

      {GROUPES.map((g) => (
        <fieldset key={g.titre} className="border border-gray-100 dark:border-gray-700 rounded-lg p-3 space-y-3">
          <legend className="px-1 text-[11px] font-bold uppercase tracking-wide text-[#d61353]">{g.titre}</legend>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {g.champs.map((c) => (
              <div key={c.champ} className={c.multiligne && c.max > COURT ? "sm:col-span-2" : ""}>
                <label className={labelCls} htmlFor={`fiche-${c.champ}`}>{c.label}</label>
                {c.multiligne ? (
                  <textarea
                    id={`fiche-${c.champ}`}
                    rows={c.max > COURT ? 3 : 2}
                    maxLength={c.max}
                    value={valeur[c.champ] ?? ""}
                    onChange={(e) => maj(c.champ, e.target.value)}
                    placeholder={c.placeholder}
                    className={`${inputCls} resize-y`}
                  />
                ) : (
                  <input
                    id={`fiche-${c.champ}`}
                    maxLength={c.max}
                    value={valeur[c.champ] ?? ""}
                    onChange={(e) => maj(c.champ, e.target.value)}
                    placeholder={c.placeholder}
                    className={inputCls}
                  />
                )}
              </div>
            ))}
            {g.titre === "Déploiement" && (
              <div>
                <span className={labelCls}>Flux observé</span>
                <div className="flex gap-2">
                  {FLUX_VALEURS.map((f) => {
                    const actif = valeur.flux === f
                    return (
                      <button
                        key={f}
                        type="button"
                        // Un second clic désélectionne (la case redevient à cocher à la main)
                        onClick={() => onChange({ ...valeur, flux: actif ? null : f })}
                        className={`flex-1 h-9 rounded-lg text-sm font-medium border transition ${
                          actif
                            ? "bg-[#d61353] border-[#d61353] text-white"
                            : "bg-white dark:bg-gray-700 border-gray-200 dark:border-gray-600 text-gray-700 dark:text-gray-200 hover:border-[#d61353]/50"
                        }`}
                      >
                        {FLUX_LIBELLES[f]}
                      </button>
                    )
                  })}
                </div>
              </div>
            )}
          </div>
        </fieldset>
      ))}
    </div>
  )
}
