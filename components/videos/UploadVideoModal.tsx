"use client"

import { chargerToutesLesPages } from "@/lib/utils/toutesLesPages"
import { useEffect, useState } from "react"
import { useAuth } from "@/app/context/AuthContext"
import { toast } from "react-toastify"
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Upload, X, Video as VideoIcon, MapPin, Megaphone } from "lucide-react"
import { useVideoUpload } from "@/hooks/useVideoUpload"

interface CampagneOption { id_campagne: string; nom_campagne: string }
interface LieuOption { id_lieu: string; nom: string; ville: string }
interface ArretOption { id_arret: string; lieu_nom: string; id_lieu: string | null }

interface Props {
  isOpen: boolean
  onClose: () => void
  onUploaded: () => void
}

// Pas d'effet de réinitialisation nécessaire : le composant n'est monté par le parent que pendant
// l'ouverture (même convention que les autres modales du projet), donc chaque ouverture est un montage
// frais — ces valeurs initiales servent déjà de reset.
export default function UploadVideoModal({ isOpen, onClose, onUploaded }: Props) {
  const { apiClient } = useAuth()
  const upload = useVideoUpload(apiClient)

  const [rechercheCampagne, setRechercheCampagne] = useState("")
  const [campagnes, setCampagnes] = useState<CampagneOption[]>([])
  const [campagneChoisie, setCampagneChoisie] = useState<CampagneOption | null>(null)

  const [mode, setMode] = useState<"lieu" | "arret">("lieu")
  const [tousLesLieux, setTousLesLieux] = useState<LieuOption[]>([])
  const [rechercheLieu, setRechercheLieu] = useState("")
  const [lieuChoisi, setLieuChoisi] = useState<LieuOption | null>(null)
  const [arrets, setArrets] = useState<ArretOption[]>([])
  const [arretChoisi, setArretChoisi] = useState<ArretOption | null>(null)

  const [file, setFile] = useState<File | null>(null)

  useEffect(() => {
    let annule = false
    chargerToutesLesPages<any>(apiClient, "/api/lieux", "lieux")
      .then((tous) => { if (!annule && tous) setTousLesLieux(tous) })
      .catch(() => {})
    return () => { annule = true }
  }, [apiClient])

  useEffect(() => {
    // Pas besoin de vider campagnes ici : le rendu ne s'en sert déjà que si rechercheCampagne.trim()
    // est vrai (voir plus bas), un tableau résiduel quand le champ est vide n'est jamais affiché.
    if (!rechercheCampagne.trim()) return
    let annule = false
    const t = setTimeout(() => {
      apiClient(`/api/campagnes?search=${encodeURIComponent(rechercheCampagne)}&limit=10`)
        .then((r) => r.json())
        .then((d) => { if (!annule) setCampagnes(d.campagnes || []) })
        .catch(() => {})
    }, 300)
    return () => { annule = true; clearTimeout(t) }
  }, [rechercheCampagne, apiClient])

  useEffect(() => {
    // Pas besoin de réinitialiser arrets ici : le bouton de désélection de la campagne le fait déjà
    // explicitement, et l'état initial est déjà [].
    if (!campagneChoisie) return
    let annule = false
    apiClient(`/api/campagnes/${campagneChoisie.id_campagne}/arrets`)
      .then((r) => r.json())
      .then((d) => { if (!annule) setArrets(d.arrets || []) })
      .catch(() => {})
    return () => { annule = true }
  }, [campagneChoisie, apiClient])

  function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0]
    e.target.value = ""
    if (!f) return
    if (!f.type.startsWith("video/")) {
      toast.error("Le fichier doit être une vidéo")
      return
    }
    setFile(f)
  }

  async function handleSubmit() {
    if (!campagneChoisie) { toast.error("Sélectionnez une campagne"); return }
    if (mode === "lieu" && !lieuChoisi) { toast.error("Sélectionnez un lieu"); return }
    if (mode === "arret" && !arretChoisi) { toast.error("Sélectionnez un arrêt"); return }
    if (!file) { toast.error("Sélectionnez une vidéo"); return }

    try {
      await upload.start(file, {
        id_campagne: campagneChoisie.id_campagne,
        id_lieu: mode === "lieu" ? lieuChoisi!.id_lieu : null,
        id_arret: mode === "arret" ? arretChoisi!.id_arret : null,
      })
      toast.success("Vidéo envoyée avec succès")
      onUploaded()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Erreur lors de l'envoi")
    }
  }

  const enCours = upload.status === "initializing" || upload.status === "uploading" || upload.status === "completing"

  const resultatsLieux = rechercheLieu.trim()
    ? tousLesLieux.filter((l) =>
        l.nom.toLowerCase().includes(rechercheLieu.toLowerCase()) ||
        l.ville?.toLowerCase().includes(rechercheLieu.toLowerCase())
      )
    : []

  const LABEL_STATUT: Record<string, string> = {
    initializing: "Initialisation de l'envoi…",
    uploading: "Envoi en cours…",
    completing: "Finalisation…",
  }

  return (
    <Dialog open={isOpen} onOpenChange={(open) => !open && !enCours && onClose()}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Téléverser une vidéo</DialogTitle>
        </DialogHeader>

        <div className="space-y-4">
          {/* Campagne */}
          <div className="relative">
            <label className="text-xs font-medium text-gray-500 dark:text-gray-400 mb-1 block">Campagne</label>
            {campagneChoisie ? (
              <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-lg border border-gray-200 dark:border-gray-600 bg-gray-50 dark:bg-gray-700/50">
                <span className="flex items-center gap-2 text-sm text-gray-800 dark:text-gray-100">
                  <Megaphone className="w-3.5 h-3.5 text-[#d61353]" /> {campagneChoisie.nom_campagne}
                </span>
                <button type="button" onClick={() => { setCampagneChoisie(null); setArretChoisi(null); setArrets([]) }} disabled={enCours}>
                  <X className="w-3.5 h-3.5 text-gray-400" />
                </button>
              </div>
            ) : (
              <>
                <Input
                  placeholder="Rechercher une campagne…"
                  value={rechercheCampagne}
                  onChange={(e) => setRechercheCampagne(e.target.value)}
                  disabled={enCours}
                />
                {rechercheCampagne.trim() && campagnes.length > 0 && (
                  <div className="absolute z-10 mt-1 w-full max-h-48 overflow-y-auto bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-600 rounded-lg shadow-lg divide-y divide-gray-50 dark:divide-gray-700">
                    {campagnes.map((c) => (
                      <button type="button" key={c.id_campagne}
                        onClick={() => { setCampagneChoisie(c); setRechercheCampagne("") }}
                        className="w-full flex items-center gap-2 px-3 py-2 text-sm text-left hover:bg-gray-50 dark:hover:bg-gray-700/50 transition">
                        <Megaphone className="w-3.5 h-3.5 text-gray-400 shrink-0" />
                        <span className="truncate text-gray-800 dark:text-gray-100">{c.nom_campagne}</span>
                      </button>
                    ))}
                  </div>
                )}
              </>
            )}
          </div>

          {/* Mode : lieu direct ou arrêt précis */}
          <div className="flex gap-2">
            <button type="button" disabled={enCours}
              onClick={() => { setMode("lieu"); setArretChoisi(null) }}
              className={`flex-1 text-xs font-medium py-1.5 rounded-lg border transition ${mode === "lieu" ? "bg-[#d61353] text-white border-[#d61353]" : "bg-white dark:bg-gray-800 text-gray-500 dark:text-gray-400 border-gray-200 dark:border-gray-600"}`}>
              Lieu de la campagne
            </button>
            <button type="button" disabled={enCours}
              onClick={() => { setMode("arret"); setLieuChoisi(null) }}
              className={`flex-1 text-xs font-medium py-1.5 rounded-lg border transition ${mode === "arret" ? "bg-[#d61353] text-white border-[#d61353]" : "bg-white dark:bg-gray-800 text-gray-500 dark:text-gray-400 border-gray-200 dark:border-gray-600"}`}>
              Arrêt précis
            </button>
          </div>

          {mode === "lieu" ? (
            <div className="relative">
              <label className="text-xs font-medium text-gray-500 dark:text-gray-400 mb-1 block">Lieu</label>
              {lieuChoisi ? (
                <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-lg border border-gray-200 dark:border-gray-600 bg-gray-50 dark:bg-gray-700/50">
                  <span className="flex items-center gap-2 text-sm text-gray-800 dark:text-gray-100">
                    <MapPin className="w-3.5 h-3.5 text-emerald-500" /> {lieuChoisi.nom} ({lieuChoisi.ville})
                  </span>
                  <button type="button" onClick={() => setLieuChoisi(null)} disabled={enCours}>
                    <X className="w-3.5 h-3.5 text-gray-400" />
                  </button>
                </div>
              ) : (
                <>
                  <Input placeholder="Rechercher un lieu…" value={rechercheLieu}
                    onChange={(e) => setRechercheLieu(e.target.value)} disabled={enCours} />
                  {resultatsLieux.length > 0 && (
                    <div className="absolute z-10 mt-1 w-full max-h-48 overflow-y-auto bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-600 rounded-lg shadow-lg divide-y divide-gray-50 dark:divide-gray-700">
                      {resultatsLieux.map((l) => (
                        <button type="button" key={l.id_lieu}
                          onClick={() => { setLieuChoisi(l); setRechercheLieu("") }}
                          className="w-full flex items-center gap-2 px-3 py-2 text-sm text-left hover:bg-gray-50 dark:hover:bg-gray-700/50 transition">
                          <MapPin className="w-3.5 h-3.5 text-gray-400 shrink-0" />
                          <span className="truncate text-gray-800 dark:text-gray-100">{l.nom} ({l.ville})</span>
                        </button>
                      ))}
                    </div>
                  )}
                </>
              )}
            </div>
          ) : (
            <div>
              <label className="text-xs font-medium text-gray-500 dark:text-gray-400 mb-1 block">Arrêt</label>
              {!campagneChoisie ? (
                <p className="text-xs text-gray-400">Choisissez d&apos;abord une campagne.</p>
              ) : arrets.length === 0 ? (
                <p className="text-xs text-gray-400">Aucun arrêt trouvé pour cette campagne.</p>
              ) : (
                <select
                  value={arretChoisi?.id_arret ?? ""}
                  disabled={enCours}
                  onChange={(e) => setArretChoisi(arrets.find((a) => a.id_arret === e.target.value) ?? null)}
                  className="w-full h-9 rounded-lg border border-gray-200 dark:border-gray-600 bg-white dark:bg-gray-800 px-3 text-sm text-gray-800 dark:text-gray-100"
                >
                  <option value="">Sélectionner un arrêt…</option>
                  {arrets.map((a) => (
                    <option key={a.id_arret} value={a.id_arret}>{a.lieu_nom}</option>
                  ))}
                </select>
              )}
            </div>
          )}

          {/* Fichier */}
          <div>
            <label className="text-xs font-medium text-gray-500 dark:text-gray-400 mb-1 block">Vidéo</label>
            {file ? (
              <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-lg border border-gray-200 dark:border-gray-600 bg-gray-50 dark:bg-gray-700/50">
                <span className="flex items-center gap-2 text-sm text-gray-800 dark:text-gray-100 truncate">
                  <VideoIcon className="w-3.5 h-3.5 text-[#d61353] shrink-0" /> {file.name}
                </span>
                {!enCours && (
                  <button type="button" onClick={() => setFile(null)}>
                    <X className="w-3.5 h-3.5 text-gray-400" />
                  </button>
                )}
              </div>
            ) : (
              <label className="flex items-center justify-center gap-2 border-2 border-dashed border-gray-200 dark:border-gray-600 rounded-lg py-6 cursor-pointer hover:bg-gray-50 dark:hover:bg-gray-700/30 transition">
                <Upload className="w-4 h-4 text-gray-400" />
                <span className="text-sm text-gray-500 dark:text-gray-400">Choisir un fichier vidéo</span>
                <input type="file" accept="video/*" className="hidden" onChange={handleFileChange} disabled={enCours} />
              </label>
            )}
          </div>

          {enCours && (
            <div>
              <div className="flex items-center justify-between text-xs text-gray-500 dark:text-gray-400 mb-1">
                <span>{LABEL_STATUT[upload.status]}</span>
                <span>{Math.round(upload.progress * 100)}%</span>
              </div>
              <div className="w-full h-2 rounded-full bg-gray-100 dark:bg-gray-700 overflow-hidden">
                <div className="h-full bg-[#d61353] transition-all" style={{ width: `${upload.progress * 100}%` }} />
              </div>
            </div>
          )}
        </div>

        <DialogFooter>
          {enCours ? (
            <Button variant="outline" onClick={() => upload.cancel().then(onClose)}>Annuler l&apos;envoi</Button>
          ) : (
            <>
              <Button variant="outline" onClick={onClose}>Fermer</Button>
              <Button onClick={handleSubmit} className="bg-[#d61353] hover:bg-[#b01044]">
                Envoyer
              </Button>
            </>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
