"use client"

import Link from "next/link"
import {
  Video as VideoIcon,
  Megaphone,
  MapPin,
  Sparkles,
  BarChart3,
  Archive,
  ArchiveRestore,
  Trash2,
  XCircle,
  CheckCircle2,
  AlertTriangle,
} from "lucide-react"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { useAnalyseProgress } from "@/hooks/useAnalyseProgress"

export type StatutAnalyse = "EN_ATTENTE" | "EN_COURS" | "TERMINEE" | "ECHEC" | "ANNULEE"

export interface VideoItem {
  id_video: string
  nom_fichier: string | null
  contexte: "ARRET" | "JOURNEE" | "ITINERAIRE"
  statut_analyse: StatutAnalyse
  archivee: boolean
  date_capture: string | null
  created_at: string
  url_lecture: string | null
  campagne: { id_campagne: string; nom_campagne: string } | null
  lieu: { id_lieu: string; nom: string; ville: string } | null
  arret: { id_arret: string; lieu_nom: string } | null
}

export const STATUT_BADGE: Record<StatutAnalyse, { label: string; variant: "secondary" | "warning" | "success" | "destructive" }> = {
  EN_ATTENTE: { label: "Non analysée", variant: "secondary" },
  EN_COURS: { label: "Analyse en cours", variant: "warning" },
  TERMINEE: { label: "Analysée", variant: "success" },
  ECHEC: { label: "Échec de l'analyse", variant: "destructive" },
  ANNULEE: { label: "Analyse annulée", variant: "secondary" },
}

interface Props {
  video: VideoItem
  busy: boolean
  onAnalyser: (id: string) => void
  onAnnuler: (id: string) => void
  onArchiver: (id: string, archiver: boolean) => void
  onSupprimer: (id: string) => void
}

export default function VideoCard({ video: v, busy, onAnalyser, onAnnuler, onArchiver, onSupprimer }: Props) {
  const enCours = v.statut_analyse === "EN_ATTENTE" || v.statut_analyse === "EN_COURS"
  const { progress, revelation } = useAnalyseProgress(enCours)
  const overlayVisible = enCours || revelation
  const badge = STATUT_BADGE[v.statut_analyse]

  return (
    <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-100 dark:border-gray-700 shadow-sm overflow-hidden flex flex-col">
      <div className="aspect-video bg-gradient-to-br from-slate-900 via-slate-800 to-slate-950 flex items-center justify-center relative overflow-hidden">
        {v.url_lecture ? (
          <video src={v.url_lecture} className="w-full h-full object-cover" controls preload="metadata" />
        ) : (
          <div className="flex flex-col items-center gap-2 text-gray-400">
            <VideoIcon className="w-10 h-10 text-gray-500" />
            <span className="text-xs uppercase tracking-[0.2em]">Aucune lecture</span>
          </div>
        )}

        {overlayVisible && (
          <div
            className={`absolute inset-0 flex flex-col items-center justify-center bg-[radial-gradient(circle_at_center,_rgba(214,19,83,0.18),_rgba(15,23,42,0.95)_60%)] text-white transition-opacity duration-500 ${
              enCours ? "opacity-100" : "opacity-0"
            }`}
          >
            <div className="relative flex items-center justify-center drop-shadow-[0_0_18px_rgba(214,19,83,0.35)]">
              {revelation ? (
                v.statut_analyse === "TERMINEE" ? (
                  <CheckCircle2 className="h-16 w-16 text-emerald-400" />
                ) : v.statut_analyse === "ECHEC" ? (
                  <AlertTriangle className="h-16 w-16 text-amber-400" />
                ) : (
                  <XCircle className="h-16 w-16 text-gray-400" />
                )
              ) : (
                <>
                  <svg className="h-16 w-16 -rotate-90" viewBox="0 0 120 120" aria-label="Progression de l'analyse">
                    <circle cx="60" cy="60" r="46" stroke="rgba(255,255,255,0.12)" strokeWidth="8" fill="none" />
                    <circle
                      cx="60"
                      cy="60"
                      r="46"
                      stroke="#f43f5e"
                      strokeWidth="8"
                      strokeLinecap="round"
                      fill="none"
                      strokeDasharray={2 * Math.PI * 46}
                      strokeDashoffset={2 * Math.PI * 46 * (1 - progress)}
                      style={{ transition: "stroke-dashoffset 150ms linear" }}
                    />
                  </svg>
                  <span className="absolute text-sm font-bold">{Math.round(progress * 100)}%</span>
                </>
              )}
            </div>
            <div className="mt-3 flex flex-col items-center gap-1">
              <p className="text-[10px] uppercase tracking-[0.24em] text-pink-200/90">
                {revelation
                  ? v.statut_analyse === "TERMINEE" ? "Analyse terminée" : v.statut_analyse === "ECHEC" ? "Échec" : "Annulée"
                  : "Traitement"}
              </p>
              {!revelation && <p className="text-[11px] text-gray-300">Lecture IA en cours...</p>}
            </div>
          </div>
        )}
      </div>

      <div className="p-3 flex-1 flex flex-col gap-2">
        <div className="flex items-start justify-between gap-2">
          <p className="text-sm font-medium text-gray-900 dark:text-white truncate" title={v.nom_fichier ?? undefined}>
            {v.nom_fichier || "Vidéo sans nom"}
          </p>
          <Badge variant={badge.variant}>{badge.label}</Badge>
        </div>
        <div className="flex flex-col gap-1 text-xs text-gray-500 dark:text-gray-400">
          {v.campagne && (
            <span className="flex items-center gap-1 truncate"><Megaphone className="w-3 h-3 shrink-0" /> {v.campagne.nom_campagne}</span>
          )}
          {(v.arret || v.lieu) && (
            <span className="flex items-center gap-1 truncate"><MapPin className="w-3 h-3 shrink-0" /> {v.arret?.lieu_nom || `${v.lieu?.nom} (${v.lieu?.ville})`}</span>
          )}
        </div>
        <div className="flex items-center gap-2 mt-auto pt-2">
          {enCours ? (
            <Button size="sm" variant="outline" className="flex-1 gap-1.5 text-gray-500" disabled={busy} onClick={() => onAnnuler(v.id_video)}>
              <XCircle className="w-3.5 h-3.5" /> Annuler
            </Button>
          ) : (
            <Button
              size="sm"
              variant="outline"
              className="flex-1 gap-1.5 border-[#d61353]/30 text-[#d61353] hover:bg-[#d61353]/5"
              disabled={busy}
              onClick={() => onAnalyser(v.id_video)}
            >
              <Sparkles className="w-3.5 h-3.5" /> {v.statut_analyse === "EN_ATTENTE" ? "Analyser" : "Relancer"}
            </Button>
          )}
          <Link href={`/dashboard/videos/${v.id_video}`} className="flex-1">
            <Button size="sm" variant="outline" className="w-full gap-1.5">
              <BarChart3 className="w-3.5 h-3.5" /> Résultat
            </Button>
          </Link>
        </div>
        <div className="flex items-center gap-2">
          <Button size="sm" variant="ghost" className="flex-1 gap-1.5 text-gray-500" disabled={busy} onClick={() => onArchiver(v.id_video, !v.archivee)}>
            {v.archivee ? <ArchiveRestore className="w-3.5 h-3.5" /> : <Archive className="w-3.5 h-3.5" />}
            {v.archivee ? "Désarchiver" : "Archiver"}
          </Button>
          <Button size="sm" variant="ghost" className="flex-1 gap-1.5 text-red-500 hover:text-red-600 hover:bg-red-50" disabled={busy} onClick={() => onSupprimer(v.id_video)}>
            <Trash2 className="w-3.5 h-3.5" /> Supprimer
          </Button>
        </div>
      </div>
    </div>
  )
}
