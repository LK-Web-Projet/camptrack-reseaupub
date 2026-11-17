"use client"

import React from "react"
import { Document } from "@react-pdf/renderer"
import { format } from "date-fns"
import { fr } from "date-fns/locale"
import { Cover, JourPage, type RapportFinalJour, type RapportFinalChamp } from "@/components/rapports-journaliers/RapportFinalPDF"
import { fmtPlageHoraire } from "@/lib/utils/plageHoraire"
import { toItinerairePdfSafe } from "@/lib/utils/itineraireFormat"

// ── Rapport journalier individuel ────────────────────────────────────────────
// Contrairement au rapport global (RapportFinalPDF : couverture + synthèse/indicateurs
// clés agrégés + un JourPage par jour + conclusion), ce document ne contient que la
// couverture (mêmes réglages : image téléversée + couleur d'accent, exactement comme le
// rapport global) suivie des pages du jour sélectionné (stats du jour + photos des
// arrêts) — pas de page "Indicateurs clés" (celle-ci agrège plusieurs jours, elle n'a de
// sens que pour le rapport global) et pas de conclusion. Réutilise les mêmes blocs
// `Cover`/`JourPage` pour rester visuellement identique aux pages correspondantes du
// rapport global.

const fmtShort = (d: string) => { try { return format(new Date(d), "dd/MM/yyyy") } catch { return d } }

export interface RapportJournalierPDFProps {
  jour: RapportFinalJour
  /** Position du jour dans la campagne (1-based), pour le titre "Jour N". */
  jourIndex: number
  champs: RapportFinalChamp[]
  nomCampagne: string
  nomService: string
  /** Image de couverture téléversée pour cette génération uniquement (non persistée). */
  coverImageOverride?: string
  /** Image de garde enregistrée sur la campagne (ou héritée du service), déjà préchargée. */
  customCoverImage?: string | null
  /** Couleur d'accent choisie pour cette génération uniquement (non persistée). */
  accentColor?: string
}

export default function RapportJournalierPDF({
  jour, jourIndex, champs, nomCampagne, nomService, coverImageOverride, customCoverImage, accentColor,
}: RapportJournalierPDFProps) {
  return (
    <Document title={`RAPPORT_JOURNALIER_J${jourIndex}_${nomCampagne}`} author="RESEAUPUB">
      <Cover
        titleLines={["RAPPORT JOURNALIER", `JOUR ${jourIndex}`]}
        nomCampagne={nomCampagne}
        nomService={nomService}
        descText={`Rapport du ${format(new Date(jour.date_rapport), "dd MMMM yyyy", { locale: fr })} — ${nomService}${jour.itineraire ? `, ${toItinerairePdfSafe(jour.itineraire)}` : ""}.`}
        periodText={fmtShort(jour.date_rapport)}
        activityLabel="HORAIRES"
        activityValue={fmtPlageHoraire(jour)}
        coverImageOverride={coverImageOverride}
        customCoverImage={customCoverImage}
        accentColor={accentColor}
      />
      <JourPage jour={jour} jourIndex={jourIndex} champs={champs} accentColor={accentColor} footerLabel="Rapport Journalier" />
    </Document>
  )
}
