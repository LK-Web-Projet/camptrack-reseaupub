"use client"

import React from "react"
import { Document, Page, Text, View, StyleSheet, Image, Svg, Path, Rect, Circle, Line } from "@react-pdf/renderer"
import { IMG_LOGO_MIXTE } from "@/lib/pdf-assets"
import { getServiceCoverImage } from "@/lib/pdf-service-map"
import { deriveReportPalette, hexToRgb } from "@/lib/pdf-color"
import { toItinerairePdfSafe } from "@/lib/utils/itineraireFormat"
import { fmtPlageHoraire } from "@/lib/utils/plageHoraire"
import { format } from "date-fns"
import { fr } from "date-fns/locale"

// ── Design system (mirroir de PhotoTerrainRapportPDF) ────────────────────────
const C = {
  white:    "#ffffff",
  offwhite: "#f8f9fa",
  gray100:  "#e9ecef",
  gray200:  "#dee2e6",
  gray400:  "#adb5bd",
  gray600:  "#495057",
  ink:      "#212529",
  red:      "#d61353",
  redDark:  "#b00f45",
}
const F = { bold: "Helvetica-Bold", reg: "Helvetica", obl: "Helvetica-Oblique" }

const S = StyleSheet.create({
  page: { fontFamily: F.reg, backgroundColor: C.white, color: C.ink, padding: 0 },

  header: {
    flexDirection: "row", alignItems: "center", justifyContent: "space-between",
    paddingHorizontal: 40, paddingVertical: 14,
    backgroundColor: C.white, borderBottomWidth: 1, borderBottomColor: C.gray100,
  },
  headerTitle: { fontFamily: F.bold, fontSize: 11, color: C.gray600, textTransform: "uppercase", letterSpacing: 1, flexShrink: 1, maxWidth: "75%", maxLines: 1, textOverflow: "ellipsis" },
  headerLogo:  { width: 80, height: 24, objectFit: "contain", flexShrink: 0 },
  footer: {
    position: "absolute", bottom: 0, left: 0, right: 0, height: 28,
    flexDirection: "row", alignItems: "center", justifyContent: "space-between",
    paddingHorizontal: 40, borderTopWidth: 1, borderTopColor: C.gray100, backgroundColor: C.white,
  },
  footerText:    { fontSize: 8, color: C.gray400 },
  footerPageNum: { fontSize: 8, color: C.gray600, fontFamily: F.bold },

  body: { flex: 1, paddingHorizontal: 40, paddingTop: 20, paddingBottom: 36 },

  cover:        { flex: 1, backgroundColor: C.ink, position: "relative" },
  coverAccent:  { position: "absolute", top: 0, right: 0, bottom: 0, width: "40%", backgroundColor: C.red, opacity: 0.12 },
  coverImg:     { position: "absolute", bottom: 0, right: 0, width: "55%", height: "100%", objectFit: "cover", opacity: 0.15 },
  coverContent: { flex: 1, padding: 55, justifyContent: "space-between" },
  coverLogo:    { width: 110, height: 34, objectFit: "contain", backgroundColor: C.white, padding: 8, borderRadius: 4, marginBottom: 36 },
  coverTitle:   { fontFamily: F.bold, fontSize: 40, color: C.white, lineHeight: 1.15, marginBottom: 12 },
  coverSub:     { fontSize: 18, color: C.gray400, marginBottom: 10 },
  coverDesc:    { fontSize: 11, color: C.gray400, lineHeight: 1.6, maxWidth: "65%", marginBottom: 30, maxLines: 4, textOverflow: "ellipsis" },
  coverMeta:    { borderTopWidth: 1, borderTopColor: C.gray600, paddingTop: 18, flexDirection: "row", gap: 28 },
  coverMetaLbl: { fontSize: 9, color: C.gray400 },
  coverMetaVal: { fontFamily: F.bold, color: C.white, fontSize: 11 },

  statsBody:  { flex: 1, paddingHorizontal: 40, paddingTop: 20, paddingBottom: 36, alignItems: "center", justifyContent: "center" },
  statsRow:   { flexDirection: "row", gap: 16, marginTop: 20, flexWrap: "wrap", justifyContent: "center", width: "100%" },
  statCard:   { width: 130, borderWidth: 1, borderColor: C.gray200, borderRadius: 10, paddingVertical: 18, paddingHorizontal: 10, alignItems: "center" },
  statIconWrap: { width: 32, height: 32, borderRadius: 16, backgroundColor: C.offwhite, alignItems: "center", justifyContent: "center", marginBottom: 10 },
  statLbl:    { fontSize: 8, color: C.gray400, textTransform: "uppercase", marginBottom: 6, textAlign: "center", maxLines: 2, textOverflow: "ellipsis" },
  statVal:    { fontFamily: F.bold, fontSize: 22, color: C.red, textAlign: "center", maxLines: 2, textOverflow: "ellipsis" },
  statValRed: { color: C.red },

  sectionTitle: {
    fontFamily: F.bold, fontSize: 16, color: C.ink, marginBottom: 16,
    borderBottomWidth: 2, borderBottomColor: C.red, paddingBottom: 6, width: "45%",
  },
  sectionTitleCenter: { alignSelf: "center", textAlign: "center" },

  jourStatsBody: { flex: 1, paddingHorizontal: 40, paddingTop: 28, paddingBottom: 36, alignItems: "center", justifyContent: "flex-start" },
  jourCard:      { width: "88%", backgroundColor: C.white, borderRadius: 18, borderWidth: 1, borderColor: C.gray200, overflow: "hidden" },
  jourCardHeader:{ paddingVertical: 22, paddingHorizontal: 36, alignItems: "center" },
  jourBigTitle:  { fontFamily: F.bold, fontSize: 28, color: C.white, textAlign: "center", marginBottom: 4 },
  jourDateSub:   { fontSize: 11, color: "rgba(255,255,255,0.85)", textTransform: "capitalize", textAlign: "center" },
  jourCardBodyTop: { paddingTop: 26, paddingBottom: 32, paddingHorizontal: 36, alignItems: "center" },
  jourItinLbl:   { fontSize: 9, color: C.gray400, textTransform: "uppercase", letterSpacing: 1, textAlign: "center", marginBottom: 6 },
  jourItinVal:   { fontFamily: F.bold, fontSize: 16, color: C.ink, lineHeight: 1.35, textAlign: "center", marginBottom: 26 },
  jourStatsGrid: { flexDirection: "row", flexWrap: "wrap", gap: 16, justifyContent: "center" },
  jourStatCard:  { width: 108, borderWidth: 1, borderColor: C.gray200, borderRadius: 10, paddingVertical: 16, paddingHorizontal: 8, alignItems: "center", backgroundColor: C.offwhite },
  jourStatIconWrap: { width: 30, height: 30, borderRadius: 15, alignItems: "center", justifyContent: "center", marginBottom: 10 },
  jourStatBigVal:{ fontFamily: F.bold, fontSize: 22, color: C.red, textAlign: "center", maxLines: 2, textOverflow: "ellipsis" },
  jourStatLbl:   { fontSize: 8, color: C.gray400, textTransform: "uppercase", marginTop: 6, textAlign: "center", letterSpacing: 0.5, maxLines: 2, textOverflow: "ellipsis" },

  // Page "Résumé de l'activité" dédiée (pas une carte greffée en bas de la page stats) :
  // vraiment centrée horizontalement ET verticalement, comme une page à part entière. Le texte est
  // centré seulement s'il est court (voir `RESUME_MAX_CENTRE`) précisément pour que ce centrage reste sûr —
  // un bloc centré de longueur non bornée est ce qui causait les pages blanches en série
  // (voir HISTORIQUE.md).
  resumeBody:     { flex: 1, paddingHorizontal: 70, paddingVertical: 40, justifyContent: "center", alignItems: "center" },
  resumeIconWrap: { width: 46, height: 46, borderRadius: 23, alignItems: "center", justifyContent: "center", marginBottom: 20 },
  resumeLabel:    { fontFamily: F.bold, fontSize: 11, textTransform: "uppercase", letterSpacing: 1.4, marginBottom: 18, textAlign: "center" },
  resumeText:     { fontSize: 13, color: C.ink, lineHeight: 1.75, textAlign: "center", maxWidth: 480 },
  // Variante "long" : au-delà de RESUME_MAX_CENTRE caractères, le résumé n'est plus centré mais aligné
  // en haut et coule librement sur plusieurs pages (jamais tronqué, jamais de page blanche). Le
  // paddingBottom de la page réserve la place du pied de page (absolu) sur chaque page de continuation.
  resumeLongPage: { paddingBottom: 44 },
  resumeLongHead: { alignItems: "center", paddingHorizontal: 70, paddingTop: 14 },
  resumeLongText: { fontSize: 11, color: C.ink, lineHeight: 1.7, textAlign: "justify", paddingHorizontal: 70, paddingTop: 4 },

  photosPageBody: { flex: 1, paddingHorizontal: 40, paddingTop: 14, paddingBottom: 30, justifyContent: "center" },
  lieuTitle:    { fontFamily: F.bold, fontSize: 12, color: C.ink, textAlign: "center", textTransform: "uppercase", letterSpacing: 0.5, marginBottom: 10, maxLines: 2, textOverflow: "ellipsis" },
  photoGrid:    { flexDirection: "row", flexWrap: "wrap", gap: 8, justifyContent: "center", alignContent: "center" },
  photoCard:    { width: "48.5%", height: 195, borderRadius: 10, borderWidth: 1, borderColor: C.gray200, overflow: "hidden" },
  photoImg:     { width: "100%", height: "100%", objectFit: "cover" },

  concluPage:  { flex: 1, flexDirection: "row" },
  concluLeft:  { flex: 1, backgroundColor: C.ink, padding: 50, justifyContent: "center" },
  concluRight: { width: "35%", backgroundColor: C.red, padding: 36, justifyContent: "center" },
  concluTitle: { fontFamily: F.bold, fontSize: 26, color: C.white, marginBottom: 16, lineHeight: 1.2 },
  concluText:  { fontSize: 11, color: C.gray400, lineHeight: 1.6 },
  contactLbl:  { fontSize: 8, color: "rgba(255,255,255,0.6)", textTransform: "uppercase", marginBottom: 3, marginTop: 16 },
  contactVal:  { fontFamily: F.bold, fontSize: 13, color: C.white },
})

// ── Types ─────────────────────────────────────────────────────────────────
export interface RapportFinalArret { lieu_nom: string; urls: string[] }
export interface RapportFinalJour {
  id_rapport_journalier: string
  date_rapport: string
  heure_debut: string | null
  heure_fin: string | null
  duree_heures: number
  itineraire: string | null
  donnees: Record<string, unknown> | null
  commentaire: string | null
  auteur: string
  arrets: RapportFinalArret[]
}
export interface RapportFinalChamp {
  cle: string
  label: string
  unite: string | null
  type_champ: string
  agregation: string | null
  valeur: unknown
}
export interface RapportFinalData {
  campagne: { id_campagne: string; nom_campagne: string; date_debut: string; date_fin: string }
  service: { id_service: string; nom: string }
  kpis: { totalJours: number; totalRapports: number; dureeTotaleHeures: number; totalArrets: number; totalPhotos: number }
  commentaires: Array<{ date: string; commentaire: string; auteur: string }>
  champs: RapportFinalChamp[]
  rapports: RapportFinalJour[]
}

// ── Helpers ───────────────────────────────────────────────────────────────
const fmt = (d: string) => { try { return format(new Date(d), "dd MMMM yyyy", { locale: fr }) } catch { return d } }
const fmtShort = (d: string) => { try { return format(new Date(d), "dd/MM/yyyy") } catch { return d } }
const tint = (hex: string, alpha: number) => { const [r, g, b] = hexToRgb(hex); return `rgba(${r}, ${g}, ${b}, ${alpha})` }
// Longueur max d'un résumé affiché centré sur les deux axes : un bloc centré doit tenir sur une
// seule page pour rester sûr (voir le commentaire sur `resumeBody`). Au-delà, mise en page "longue".
const RESUME_MAX_CENTRE = 600

function formatValeurChamp(champ: RapportFinalChamp): string {
  const { valeur, type_champ, unite } = champ
  if (valeur === null || valeur === undefined) return "—"
  if (Array.isArray(valeur)) {
    return (valeur as Array<{ date: string; valeur: unknown }>)
      .map((v) => `${fmtShort(v.date)}: ${String(v.valeur)}`)
      .join("  ·  ")
  }
  if (typeof valeur === "object") {
    return Object.entries(valeur as Record<string, number>).map(([k, v]) => `${k} (${v})`).join("  ·  ")
  }
  if (type_champ === "BOOLEEN") return valeur ? "Oui" : "Non"
  return `${valeur}${unite ? ` ${unite}` : ""}`
}

// ── Icônes vectorielles (stats) ──────────────────────────────────────────
const IconCalendar = ({ color }: { color: string }) => (
  <Svg viewBox="0 0 24 24" style={{ width: 16, height: 16 }}>
    <Rect x={3} y={4} width={18} height={17} rx={2} stroke={color} strokeWidth={1.8} fill="none" />
    <Line x1={3} y1={9} x2={21} y2={9} stroke={color} strokeWidth={1.8} />
    <Line x1={8} y1={2} x2={8} y2={6} stroke={color} strokeWidth={1.8} />
    <Line x1={16} y1={2} x2={16} y2={6} stroke={color} strokeWidth={1.8} />
  </Svg>
)
const IconClock = ({ color }: { color: string }) => (
  <Svg viewBox="0 0 24 24" style={{ width: 16, height: 16 }}>
    <Circle cx={12} cy={12} r={9} stroke={color} strokeWidth={1.8} fill="none" />
    <Line x1={12} y1={12} x2={12} y2={7} stroke={color} strokeWidth={1.8} />
    <Line x1={12} y1={12} x2={15.5} y2={13.5} stroke={color} strokeWidth={1.8} />
  </Svg>
)
const IconPin = ({ color }: { color: string }) => (
  <Svg viewBox="0 0 24 24" style={{ width: 16, height: 16 }}>
    <Path d="M12 21c4-4.6 7-8.3 7-12a7 7 0 1 0-14 0c0 3.7 3 7.4 7 12z" stroke={color} strokeWidth={1.6} fill="none" />
    <Circle cx={12} cy={9} r={2.4} stroke={color} strokeWidth={1.6} fill="none" />
  </Svg>
)
const IconCamera = ({ color }: { color: string }) => (
  <Svg viewBox="0 0 24 24" style={{ width: 16, height: 16 }}>
    <Path d="M4 8h3l1.5-2h7L17 8h3a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V9a1 1 0 0 1 1-1z" stroke={color} strokeWidth={1.6} fill="none" />
    <Circle cx={12} cy={14} r={3.4} stroke={color} strokeWidth={1.6} fill="none" />
  </Svg>
)
const IconTag = ({ color }: { color: string }) => (
  <Svg viewBox="0 0 24 24" style={{ width: 16, height: 16 }}>
    <Path d="M3 11V4h7l10 10-7 7z" stroke={color} strokeWidth={1.6} fill="none" />
    <Circle cx={7.5} cy={7.5} r={1.3} fill={color} />
  </Svg>
)
const IconNote = ({ color }: { color: string }) => (
  <Svg viewBox="0 0 24 24" style={{ width: 20, height: 20 }}>
    <Rect x={5} y={3} width={14} height={18} rx={2} stroke={color} strokeWidth={1.6} fill="none" />
    <Line x1={8} y1={8} x2={16} y2={8} stroke={color} strokeWidth={1.6} />
    <Line x1={8} y1={12} x2={16} y2={12} stroke={color} strokeWidth={1.6} />
    <Line x1={8} y1={16} x2={12.5} y2={16} stroke={color} strokeWidth={1.6} />
  </Svg>
)

// ── Shared ────────────────────────────────────────────────────────────────
const Header = ({ title }: { title: string }) => (
  <View style={S.header} fixed>
    <Text style={S.headerTitle}>{title}</Text>
    <Image src={IMG_LOGO_MIXTE} style={S.headerLogo} />
  </View>
)
const Footer = ({ label = "Rapport Global" }: { label?: string }) => (
  <View style={S.footer} fixed>
    <Text style={S.footerText}>RESEAUPUB · {label} · Document confidentiel</Text>
    <Text style={S.footerPageNum} render={({ pageNumber, totalPages }) => `${pageNumber} / ${totalPages}`} />
  </View>
)

// ── 1. Couverture ─────────────────────────────────────────────────────────
// Générique (ni "global" ni "journalier" en dur) pour être réutilisée telle quelle par
// RapportFinalPDF (rapport global) et RapportJournalierPDF (rapport d'un seul jour) avec
// exactement le même style (upload d'image de couverture + couleur d'accent inclus).
export interface CoverProps {
  /** Titre sur 2 lignes, ex. ["RAPPORT GLOBAL", "DE CAMPAGNE"] ou ["RAPPORT JOURNALIER", "JOUR 3"]. */
  titleLines: [string, string]
  nomCampagne: string
  nomService: string
  descText: string
  periodText: string
  activityLabel: string
  activityValue: string
  coverImageOverride?: string
  /** Image de garde enregistrée sur la campagne (ou héritée du service), déjà préchargée. */
  customCoverImage?: string | null
  accentColor?: string
}

export const Cover = ({
  titleLines, nomCampagne, nomService, descText, periodText, activityLabel, activityValue,
  coverImageOverride, customCoverImage, accentColor,
}: CoverProps) => {
  // Priorité : image choisie dans le modal > image de la campagne/du service > image par défaut
  const coverImg = coverImageOverride || getServiceCoverImage(nomService, customCoverImage)
  const palette = accentColor ? deriveReportPalette(accentColor) : null
  return (
    <Page size="A4" orientation="landscape" style={S.page}>
      <View style={palette ? [S.cover, { backgroundColor: palette.ink }] : S.cover}>
        <View style={palette ? [S.coverAccent, { backgroundColor: palette.accent }] : S.coverAccent} />
        <Image src={coverImg} style={S.coverImg} />
        <View style={S.coverContent}>
          <View><Image src={IMG_LOGO_MIXTE} style={S.coverLogo} /></View>
          <View>
            <Text style={S.coverTitle}>{titleLines[0]}{"\n"}{titleLines[1]}</Text>
            <Text style={S.coverSub}>{nomCampagne}</Text>
            <Text style={S.coverDesc}>{descText}</Text>
          </View>
          <View style={S.coverMeta}>
            <View>
              <Text style={S.coverMetaLbl}>SERVICE</Text>
              <Text style={S.coverMetaVal}>{nomService}</Text>
            </View>
            <View>
              <Text style={S.coverMetaLbl}>PÉRIODE</Text>
              <Text style={S.coverMetaVal}>{periodText}</Text>
            </View>
            <View>
              <Text style={S.coverMetaLbl}>DATE D&apos;ÉDITION</Text>
              <Text style={S.coverMetaVal}>{format(new Date(), "dd/MM/yyyy", { locale: fr })}</Text>
            </View>
            <View>
              <Text style={S.coverMetaLbl}>{activityLabel}</Text>
              <Text style={S.coverMetaVal}>{activityValue}</Text>
            </View>
          </View>
        </View>
      </View>
    </Page>
  )
}

// ── 2. Statistiques (par défaut + champs personnalisés du service) ────────
const Stats = ({ data, accentColor }: { data: RapportFinalData; accentColor?: string }) => {
  const color = accentColor || C.red

  const defaultStats = [
    { lbl: "Jours d'activité", val: String(data.kpis.totalJours), Icon: IconCalendar },
    { lbl: "Heures totales", val: `${data.kpis.dureeTotaleHeures}h`, Icon: IconClock },
    { lbl: "Stationnements", val: String(data.kpis.totalArrets), Icon: IconPin },
    { lbl: "Photos", val: String(data.kpis.totalPhotos), Icon: IconCamera },
  ]
  const champStats = data.champs.map((champ) => ({
    lbl: champ.label,
    val: formatValeurChamp(champ),
    Icon: IconTag,
  }))
  // Au-delà de 2 rangées (10 cartes), cartes plus petites (6 par rangée) pour que la grille tienne
  // sur la page au lieu de déborder sur une page suivante.
  const allStats = [...defaultStats, ...champStats]
  const compact = allStats.length > 10

  return (
    <Page size="A4" orientation="landscape" style={S.page}>
      <Header title="SYNTHÈSE" />
      <View style={S.statsBody}>
        <Text style={[S.sectionTitle, S.sectionTitleCenter, accentColor ? { borderBottomColor: accentColor } : {}]}>
          INDICATEURS CLÉS
        </Text>
        <View style={S.statsRow}>
          {allStats.map(({ lbl, val, Icon }, i) => (
            <View key={i} style={[S.statCard, compact ? { width: 110, paddingVertical: 10 } : {}]}>
              <View style={S.statIconWrap}>
                <Icon color={color} />
              </View>
              <Text style={S.statLbl}>{lbl}</Text>
              <Text style={[S.statVal, { color }, compact ? { fontSize: 16 } : {}]}>{val}</Text>
            </View>
          ))}
        </View>
      </View>
      <Footer />
    </Page>
  )
}

// ── 3a. Page stats du jour (centrée, carte dédiée) ────────────────────────
// La carte du jour est indivisible (wrap={false}) et ne dispose que d'environ 478pt de haut : si elle
// dépasse, react-pdf rejette le reliquat du bloc (le padding bas, donc du vide) sur une page suivante
// qui ne contient plus que l'en-tête et le pied de page — la "page vide" (voir HISTORIQUE.md). La
// densité est donc choisie selon le nombre de stats pour que la carte tienne toujours : 1 rangée en
// "normal", 2 rangées de 6 en "compact", 4 rangées de 7 en "mini" (jusqu'à 28 stats). Tous les textes
// de la carte sont bornés en nombre de lignes (maxLines) pour la même raison.
const JOUR_DENSITES = {
  normal:  { cardW: 108, gap: 16, padV: 16, icon: 30, valSize: 22, lblSize: 8,   itinSize: 16, itinLines: 4 },
  compact: { cardW: 84,  gap: 10, padV: 10, icon: 24, valSize: 15, lblSize: 7,   itinSize: 13, itinLines: 2 },
  mini:    { cardW: 76,  gap: 8,  padV: 6,  icon: 0,  valSize: 12, lblSize: 6.5, itinSize: 13, itinLines: 2 },
}
const getJourDensite = (nbStats: number) =>
  nbStats <= 4 ? JOUR_DENSITES.normal : nbStats <= 12 ? JOUR_DENSITES.compact : JOUR_DENSITES.mini

const JourStatsPage = ({
  jour, jourIndex, champs, accentColor, footerLabel,
}: {
  jour: RapportFinalJour
  jourIndex: number
  champs: RapportFinalChamp[]
  accentColor?: string
  footerLabel?: string
}) => {
  const color = accentColor || C.red
  const champLabelByCle = Object.fromEntries(champs.map((c) => [c.cle, c.label]))
  const donneesEntries = Object.entries(jour.donnees ?? {})
  const photosCount = jour.arrets.reduce((acc, a) => acc + a.urls.length, 0)

  const stats = [
    { lbl: "Durée", val: `${jour.duree_heures}h`, Icon: IconClock },
    { lbl: "Arrêts", val: String(jour.arrets.length), Icon: IconPin },
    { lbl: "Photos", val: String(photosCount), Icon: IconCamera },
    ...donneesEntries.map(([cle, val]) => ({ lbl: champLabelByCle[cle] || cle, val: String(val), Icon: IconTag })),
  ]
  const d = getJourDensite(stats.length)

  return (
    <Page size="A4" orientation="landscape" style={S.page}>
      <Header title="RAPPORT JOURNALIER" />
      <View style={S.jourStatsBody}>
        {/* Bandeau + itinéraire + grille de stats : bloc indivisible (wrap={false}) qui ne se
            coupe jamais entre deux pages. */}
        <View style={S.jourCard} wrap={false}>
          <View style={[S.jourCardHeader, { backgroundColor: color }]}>
            <Text style={S.jourBigTitle}>{`Jour ${jourIndex}`}</Text>
            {/* Horaires sur la même ligne que la date : la carte est en wrap={false}, toute ligne
                ajoutée en plus peut la rendre plus haute que la page et faire boucler react-pdf. */}
            <Text style={S.jourDateSub}>
              {fmt(jour.date_rapport)}
              {jour.heure_debut && jour.heure_fin && (
                <Text style={{ textTransform: "none" }}>{` · ${fmtPlageHoraire(jour)}`}</Text>
              )}
            </Text>
          </View>

          <View style={S.jourCardBodyTop}>
            {jour.itineraire && (
              <>
                <Text style={S.jourItinLbl}>Itinéraire</Text>
                <Text style={[S.jourItinVal, { fontSize: d.itinSize, maxLines: d.itinLines, textOverflow: "ellipsis" }]}>
                  {toItinerairePdfSafe(jour.itineraire)}
                </Text>
              </>
            )}

            <View style={[S.jourStatsGrid, { gap: d.gap }]}>
              {stats.map(({ lbl, val, Icon }, i) => (
                <View key={i} style={[S.jourStatCard, { width: d.cardW, paddingVertical: d.padV }]}>
                  {d.icon > 0 && (
                    <View style={[S.jourStatIconWrap, { width: d.icon, height: d.icon, backgroundColor: tint(color, 0.12) }]}>
                      <Icon color={color} />
                    </View>
                  )}
                  <Text style={[S.jourStatBigVal, { color, fontSize: d.valSize }]}>{val}</Text>
                  <Text style={[S.jourStatLbl, { fontSize: d.lblSize }]}>{lbl}</Text>
                </View>
              ))}
            </View>
          </View>
        </View>
      </View>
      <Footer label={footerLabel} />
    </Page>
  )
}

// ── 3a-bis. Page "Résumé de l'activité" du jour (dédiée, s'adapte à la longueur) ────
// Résumé court (≤ RESUME_MAX_CENTRE) : page centrée sur les deux axes, sans risque car il tient
// forcément sur une page. Résumé long : même en-tête de section mais texte aligné en haut, qui coule
// sur autant de pages que nécessaire — le texte complet est toujours affiché, jamais tronqué.
const JourResumePage = ({
  jour, jourIndex, accentColor, footerLabel,
}: {
  jour: RapportFinalJour
  jourIndex: number
  accentColor?: string
  footerLabel?: string
}) => {
  if (!jour.commentaire) return null
  const color = accentColor || C.red
  const texte = jour.commentaire.trim()
  if (!texte) return null
  const titre = (
    <>
      <View style={[S.resumeIconWrap, { backgroundColor: tint(color, 0.12) }]}>
        <IconNote color={color} />
      </View>
      <Text style={[S.resumeLabel, { color }]}>{`Résumé de l'activité — Jour ${jourIndex}`}</Text>
    </>
  )

  if (texte.length <= RESUME_MAX_CENTRE) {
    return (
      <Page size="A4" orientation="landscape" style={S.page}>
        <Header title="RAPPORT JOURNALIER" />
        <View style={S.resumeBody}>
          {titre}
          <Text style={S.resumeText}>{texte}</Text>
        </View>
        <Footer label={footerLabel} />
      </Page>
    )
  }

  return (
    <Page size="A4" orientation="landscape" style={[S.page, S.resumeLongPage]}>
      <Header title="RAPPORT JOURNALIER" />
      {/* Espace sous l'en-tête répété sur chaque page de continuation (sinon le texte le colle). */}
      <View fixed style={{ height: 16 }} />
      <View style={S.resumeLongHead} wrap={false}>{titre}</View>
      <Text style={S.resumeLongText}>{texte}</Text>
      <Footer label={footerLabel} />
    </Page>
  )
}

// ── 3b. Pages photos des arrêts du jour ───────────────────────────────────
const JourPhotosPages = ({ jour, jourIndex, footerLabel }: { jour: RapportFinalJour; jourIndex: number; footerLabel?: string }) => {
  const PER_PAGE = 4
  const pages: Array<{ lieu_nom: string; urls: string[] }> = []
  jour.arrets.forEach((a) => {
    const urls = a.urls.filter(Boolean)
    if (urls.length === 0) return
    for (let i = 0; i < urls.length; i += PER_PAGE) {
      pages.push({ lieu_nom: a.lieu_nom, urls: urls.slice(i, i + PER_PAGE) })
    }
  })
  if (pages.length === 0) return null

  return (
    <>
      {pages.map((page, pi) => (
        <Page key={pi} size="A4" orientation="landscape" style={S.page}>
          <Header title={jour.itineraire ? `JOUR ${jourIndex} - ${toItinerairePdfSafe(jour.itineraire)}` : `JOUR ${jourIndex}`} />
          <View style={S.photosPageBody} wrap={false}>
            <Text style={S.lieuTitle}>{page.lieu_nom}</Text>
            <View style={S.photoGrid} wrap={false}>
              {page.urls.map((url, ci) => (
                <View key={ci} style={S.photoCard}>
                  <Image src={url} style={S.photoImg} />
                </View>
              ))}
            </View>
          </View>
          <Footer label={footerLabel} />
        </Page>
      ))}
    </>
  )
}

export const JourPage = ({
  jour, jourIndex, champs, accentColor, footerLabel,
}: {
  jour: RapportFinalJour
  jourIndex: number
  champs: RapportFinalChamp[]
  accentColor?: string
  footerLabel?: string
}) => (
  <>
    <JourStatsPage jour={jour} jourIndex={jourIndex} champs={champs} accentColor={accentColor} footerLabel={footerLabel} />
    <JourResumePage jour={jour} jourIndex={jourIndex} accentColor={accentColor} footerLabel={footerLabel} />
    <JourPhotosPages jour={jour} jourIndex={jourIndex} footerLabel={footerLabel} />
  </>
)

// ── 4. Conclusion ──────────────────────────────────────────────────────────
const Conclusion = ({ accentColor }: { accentColor?: string }) => {
  const palette = accentColor ? deriveReportPalette(accentColor) : null
  return (
  <Page size="A4" orientation="landscape" style={S.page}>
    <View style={S.concluPage}>
      <View style={palette ? [S.concluLeft, { backgroundColor: palette.ink }] : S.concluLeft}>
        <Text style={S.concluTitle}>MERCI POUR{"\n"}VOTRE CONFIANCE</Text>
        <Text style={S.concluText}>
          Ce rapport global synthétise l&apos;ensemble des rapports journaliers de la campagne.
          Nos équipes restent à votre disposition pour toute information complémentaire.
        </Text>
        <Image src={IMG_LOGO_MIXTE} style={{ width: 90, height: 28, objectFit: "contain", marginTop: 24 }} />
      </View>
      <View style={palette ? [S.concluRight, { backgroundColor: palette.accent }] : S.concluRight}>
        <Text style={S.contactLbl}>TÉLÉPHONE</Text>
        <Text style={S.contactVal}>+229 01 69 81 30 30</Text>
        <Text style={S.contactLbl}>EMAIL</Text>
        <Text style={S.contactVal}>info@reseaupub.com</Text>
        <Text style={S.contactLbl}>SITE WEB</Text>
        <Text style={S.contactVal}>www.reseaupub.com</Text>
      </View>
    </View>
  </Page>
  )
}

// ── Composant principal ────────────────────────────────────────────────────
export interface RapportFinalPDFProps {
  data: RapportFinalData
  /** Image de couverture téléversée pour cette génération uniquement (non persistée). */
  coverImageOverride?: string
  /** Image de garde enregistrée sur la campagne (ou héritée du service), déjà préchargée. */
  customCoverImage?: string | null
  /** Couleur d'accent choisie pour cette génération uniquement (non persistée). */
  accentColor?: string
}

export default function RapportFinalPDF({ data, coverImageOverride, customCoverImage, accentColor }: RapportFinalPDFProps) {
  const dateDebut = data.campagne.date_debut
  const dateFin = data.rapports.reduce(
    (max, r) => (r.date_rapport > max ? r.date_rapport : max),
    data.rapports[0]?.date_rapport ?? data.campagne.date_fin
  )
  return (
    <Document title={`RAPPORT_GLOBAL_${data.campagne.nom_campagne}`} author="RESEAUPUB">
      <Cover
        titleLines={["RAPPORT GLOBAL", "DE CAMPAGNE"]}
        nomCampagne={data.campagne.nom_campagne}
        nomService={data.service.nom}
        descText={`Synthèse de l'activité journalière — ${data.service.nom}, du ${fmt(dateDebut)} au ${fmt(dateFin)}.`}
        periodText={`${fmtShort(dateDebut)} — ${fmtShort(dateFin)}`}
        activityLabel="JOURS D'ACTIVITÉ"
        activityValue={String(data.kpis.totalJours)}
        coverImageOverride={coverImageOverride}
        customCoverImage={customCoverImage}
        accentColor={accentColor}
      />
      <Stats data={data} accentColor={accentColor} />
      {data.rapports.map((jour, idx) => (
        <JourPage key={jour.id_rapport_journalier} jour={jour} jourIndex={idx + 1} champs={data.champs} accentColor={accentColor} />
      ))}
      <Conclusion accentColor={accentColor} />
    </Document>
  )
}
