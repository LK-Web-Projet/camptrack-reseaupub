"use client"

import { useEffect, useState } from "react"
import { AlertTriangle, X } from "lucide-react"
import { useAuth } from "@/app/context/AuthContext"
import { confirmationAnnulationValide, type ApercuAnnulation } from "@/lib/business/annulationCampagneRegles"

const fmt = (v: number) => `${Math.round(v).toLocaleString("fr-FR")} FCFA`

interface Props {
  idCampagne: string
  /** Appelé avec le nom retapé, une fois toutes les confirmations données. */
  onConfirmer: (confirmationNom: string) => void
  onFermer: () => void
  enCours: boolean
}

/**
 * Confirmation stricte avant de passer une campagne en « Annulée » : récapitulatif de ce qui va
 * changer (calculé par le serveur), case « je comprends » et nom de la campagne à retaper. Le
 * serveur revérifie le nom (lib/business/annulationCampagne.ts).
 */
export default function ConfirmerAnnulationCampagne({ idCampagne, onConfirmer, onFermer, enCours }: Props) {
  const { apiClient } = useAuth()
  const [apercu, setApercu] = useState<ApercuAnnulation | null>(null)
  const [erreur, setErreur] = useState<string | null>(null)
  const [compris, setCompris] = useState(false)
  const [nomSaisi, setNomSaisi] = useState("")

  useEffect(() => {
    let actif = true
    apiClient(`/api/campagnes/${idCampagne}/annulation`)
      .then(async (res) => {
        const data = await res.json()
        if (!actif) return
        if (!res.ok) throw new Error(data.error || "Impossible de préparer l'annulation")
        setApercu(data)
      })
      .catch((e) => { if (actif) setErreur(e instanceof Error ? e.message : "Impossible de préparer l'annulation") })
    return () => { actif = false }
  }, [apiClient, idCampagne])

  const nomValide = !!apercu && confirmationAnnulationValide(apercu.nom_campagne, nomSaisi)
  const peutConfirmer = !!apercu && apercu.bloquants.length === 0 && compris && nomValide && !enCours

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center p-4 max-sm:items-end max-sm:p-0">
      <div className="fixed inset-0 bg-black/60 backdrop-blur-sm" onClick={enCours ? undefined : onFermer} />
      <div className="relative z-10 w-full max-w-lg bg-white dark:bg-gray-800 rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[90vh] max-sm:w-full max-sm:rounded-b-none max-sm:max-h-[92dvh] max-sm:border-b-[length:env(safe-area-inset-bottom)] max-sm:border-b-transparent max-sm:animate-in max-sm:slide-in-from-bottom max-sm:duration-200">
        <div className="flex items-center justify-between px-5 py-4 border-b border-red-100 dark:border-red-900/40 bg-red-50 dark:bg-red-900/20">
          <div className="flex items-center gap-3">
            <AlertTriangle className="w-5 h-5 text-red-600" />
            <h2 className="text-base font-bold text-red-700 dark:text-red-400">Annuler la campagne</h2>
          </div>
          <button onClick={onFermer} disabled={enCours} className="w-8 h-8 flex items-center justify-center rounded-lg text-gray-400 hover:text-gray-600 hover:bg-white/60 transition disabled:opacity-50 max-sm:min-w-11 max-sm:min-h-11 max-sm:inline-flex max-sm:items-center max-sm:justify-center">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-5 py-4 space-y-4 text-sm text-gray-700 dark:text-gray-300">
          {erreur ? (
            <p className="text-red-600">{erreur}</p>
          ) : !apercu ? (
            <p className="text-gray-400">Calcul des conséquences…</p>
          ) : (
            <>
              <p>
                Vous allez annuler <strong className="text-gray-900 dark:text-white">{apercu.nom_campagne}</strong>.
                {" "}<strong className="text-red-600">Cette action est définitive</strong> : une campagne annulée ne peut plus changer de statut.
              </p>

              {apercu.bloquants.length > 0 && (
                <div className="rounded-lg border border-red-200 dark:border-red-800 bg-red-50 dark:bg-red-900/20 px-3 py-2 space-y-1">
                  <p className="font-semibold text-red-700 dark:text-red-400">Annulation impossible pour l&apos;instant :</p>
                  {apercu.bloquants.map((b) => <p key={b} className="text-red-700 dark:text-red-400">• {b}</p>)}
                </div>
              )}

              <div>
                <p className="font-semibold text-gray-900 dark:text-white mb-1">Ce qui va se passer :</p>
                <ul className="space-y-1 list-disc pl-5">
                  <li>{apercu.affectations_annulees} affectation(s) de prestataire passeront en « Annulé ».</li>
                  <li>{apercu.prestataires_liberes} prestataire(s) redeviendront disponibles pour une autre campagne.</li>
                  <li>
                    {apercu.paiements_prestataires_annules.nombre} paiement(s) prestataire en attente seront annulés
                    {apercu.paiements_prestataires_annules.nombre > 0 && ` (${fmt(apercu.paiements_prestataires_annules.montant)})`}.
                  </li>
                  <li>
                    {apercu.paiements_superviseur_annules.nombre} paiement(s) superviseur en attente seront annulés
                    {apercu.paiements_superviseur_annules.nombre > 0 && ` (${fmt(apercu.paiements_superviseur_annules.montant)})`}.
                  </li>
                </ul>
              </div>

              {apercu.paiements_prestataires_conserves.nombre > 0 && (
                <p className="rounded-lg bg-amber-50 dark:bg-amber-900/20 border border-amber-200 dark:border-amber-800 px-3 py-2 text-amber-800 dark:text-amber-300">
                  {apercu.paiements_prestataires_conserves.nombre} paiement(s) prestataire déjà versés ou en cours d&apos;envoi
                  {apercu.paiements_prestataires_conserves.montant_verse > 0 && ` (${fmt(apercu.paiements_prestataires_conserves.montant_verse)} versés)`}
                  {" "}ne seront <strong>pas</strong> annulés. Régularisez-les à part si nécessaire.
                </p>
              )}

              {apercu.renouvellements.length > 0 && (
                <p className="rounded-lg bg-amber-50 dark:bg-amber-900/20 border border-amber-200 dark:border-amber-800 px-3 py-2 text-amber-800 dark:text-amber-300">
                  Cette campagne a {apercu.renouvellements.length} renouvellement(s) ({apercu.renouvellements.map((r) => r.nom_campagne).join(", ")}).
                  Ils ne seront <strong>pas</strong> annulés : faites-le séparément si besoin.
                </p>
              )}

              {apercu.bloquants.length === 0 && (
                <>
                  <label className="flex items-start gap-2 cursor-pointer">
                    <input type="checkbox" checked={compris} onChange={(e) => setCompris(e.target.checked)} className="mt-0.5" />
                    <span>J&apos;ai lu ce qui va se passer et je confirme que cette campagne n&apos;a pas eu lieu (ou n&apos;aura pas lieu).</span>
                  </label>

                  <div>
                    <label className="block text-xs font-medium text-gray-500 dark:text-gray-400 mb-1">
                      Pour confirmer, retapez le nom de la campagne : <span className="font-semibold text-gray-800 dark:text-gray-200 select-none">{apercu.nom_campagne}</span>
                    </label>
                    <input
                      value={nomSaisi}
                      onChange={(e) => setNomSaisi(e.target.value)}
                      onPaste={(e) => e.preventDefault()}
                      autoComplete="off"
                      className="w-full px-3 h-9 text-sm border border-gray-200 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-700 text-gray-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-red-300 focus:border-red-500"
                    />
                    {nomSaisi && !nomValide && <p className="text-xs text-red-500 mt-1">Le nom ne correspond pas.</p>}
                  </div>
                </>
              )}
            </>
          )}
        </div>

        <div className="flex justify-end gap-2 px-5 py-3 border-t border-gray-100 dark:border-gray-700">
          <button type="button" onClick={onFermer} disabled={enCours} className="px-4 h-9 text-sm rounded-lg border border-gray-200 dark:border-gray-600 hover:bg-gray-50 dark:hover:bg-gray-700 disabled:opacity-50 max-sm:h-11 max-sm:flex-1">
            Ne pas annuler
          </button>
          <button
            type="button"
            onClick={() => onConfirmer(nomSaisi)}
            disabled={!peutConfirmer}
            className="px-4 h-9 text-sm font-semibold rounded-lg bg-red-600 text-white hover:bg-red-700 disabled:opacity-40 disabled:cursor-not-allowed max-sm:h-11 max-sm:flex-1"
          >
            {enCours ? "Annulation…" : "Annuler définitivement la campagne"}
          </button>
        </div>
      </div>
    </div>
  )
}
