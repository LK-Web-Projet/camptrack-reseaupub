"use client"

// Encadré affiché dans les formulaires prestataire quand l'API refuse l'enregistrement parce qu'une fiche
// ressemble à celle saisie (réponse 409, details.code = "DOUBLON_PRESTATAIRE", voir verifierAbsenceDoublon).
// - bloquant (même téléphone) : on ne peut qu'ouvrir la fiche existante ou corriger la saisie ;
// - non bloquant (même nom) : l'utilisateur peut confirmer qu'il s'agit d'un homonyme.

import Link from "next/link"
import { AlertTriangle, ExternalLink, X } from "lucide-react"

export interface DoublonPotentiel {
  id_prestataire: string
  nom: string
  prenom: string
  contact: string
  id_verification: string | null
  service: { id_service: string; nom: string }
  motifs: ("telephone" | "nom")[]
}

export interface AlerteDoublon {
  message: string
  bloquant: boolean
  doublons: DoublonPotentiel[]
}

/** Lit la réponse d'erreur de l'API : renvoie l'alerte si c'est un refus pour doublon, sinon null. */
export function lireAlerteDoublon(status: number, corps: unknown): AlerteDoublon | null {
  if (status !== 409 || !corps || typeof corps !== "object") return null
  const { error, details } = corps as { error?: unknown; details?: { code?: unknown; bloquant?: unknown; doublons?: unknown } }
  if (details?.code !== "DOUBLON_PRESTATAIRE" || !Array.isArray(details.doublons)) return null
  return {
    message: typeof error === "string" ? error : "Un prestataire similaire existe déjà",
    bloquant: details.bloquant !== false,
    doublons: details.doublons as DoublonPotentiel[],
  }
}

const LIBELLES_MOTIF = { telephone: "même téléphone", nom: "même nom" }

interface Props {
  alerte: AlerteDoublon
  onFermer: () => void
  /** Homonyme : enregistrer quand même. Absent ou alerte bloquante → bouton non affiché. */
  onConfirmer?: () => void
  confirmationEnCours?: boolean
}

export default function AlerteDoublonPrestataire({ alerte, onFermer, onConfirmer, confirmationEnCours }: Props) {
  const couleur = alerte.bloquant
    ? "border-red-200 bg-red-50 dark:border-red-900/50 dark:bg-red-950/30"
    : "border-amber-200 bg-amber-50 dark:border-amber-900/50 dark:bg-amber-950/30"
  return (
    <div role="alert" className={`rounded-xl border p-3 my-3 text-sm ${couleur}`}>
      <div className="flex items-start gap-2">
        <AlertTriangle className={`w-4 h-4 mt-0.5 shrink-0 ${alerte.bloquant ? "text-red-600" : "text-amber-600"}`} />
        <div className="flex-1 min-w-0">
          <p className="font-semibold text-gray-900 dark:text-white">
            {alerte.bloquant ? "Ce prestataire existe déjà" : "Doublon possible"}
          </p>
          <p className="text-xs text-gray-700 dark:text-gray-300 mt-0.5">{alerte.message}</p>
          <ul className="mt-2 space-y-1">
            {alerte.doublons.map((d) => (
              <li key={d.id_prestataire} className="flex items-center justify-between gap-2 rounded-lg bg-white/70 dark:bg-gray-900/40 px-2 py-1.5">
                <span className="min-w-0 text-xs">
                  <span className="font-medium text-gray-900 dark:text-white">{d.nom} {d.prenom}</span>
                  <span className="text-gray-500"> · {d.contact} · {d.service.nom}{d.id_verification ? ` · #${d.id_verification}` : ""}</span>
                  <span className="ml-1 text-[10px] uppercase tracking-wide text-gray-400">
                    ({d.motifs.map((m) => LIBELLES_MOTIF[m]).join(", ")})
                  </span>
                </span>
                <Link
                  href={`/prestataires/${d.id_prestataire}`}
                  target="_blank"
                  className="flex items-center gap-1 text-xs font-medium text-[#d61353] hover:underline shrink-0"
                >
                  Voir la fiche <ExternalLink className="w-3 h-3" />
                </Link>
              </li>
            ))}
          </ul>
          {!alerte.bloquant && onConfirmer && (
            <div className="flex justify-end mt-2">
              <button
                type="button"
                onClick={onConfirmer}
                disabled={confirmationEnCours}
                className="px-3 h-8 rounded-lg text-xs font-semibold bg-amber-600 hover:bg-amber-700 text-white disabled:opacity-50"
              >
                C&apos;est une autre personne, enregistrer quand même
              </button>
            </div>
          )}
        </div>
        <button type="button" onClick={onFermer} className="p-1 text-gray-400 hover:text-gray-600 shrink-0" aria-label="Fermer l'alerte">
          <X className="w-4 h-4" />
        </button>
      </div>
    </div>
  )
}
