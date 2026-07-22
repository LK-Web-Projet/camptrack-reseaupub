"use client"

import React from "react"
import { Document, Page, Text, View, StyleSheet, Image } from "@react-pdf/renderer"
import { IMG_LOGO_MIXTE } from "@/lib/pdf-assets"
import { getServiceCoverImage } from "@/lib/pdf-service-map"
import { deriveReportPalette } from "@/lib/pdf-color"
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
  headerTitle: { fontFamily: F.bold, fontSize: 11, color: C.gray600, textTransform: "uppercase", letterSpacing: 1 },
  headerLogo:  { width: 80, height: 24, objectFit: "contain" },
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
  coverDesc:    { fontSize: 11, color: C.gray400, lineHeight: 1.6, maxWidth: "65%", marginBottom: 30 },
  coverMeta:    { borderTopWidth: 1, borderTopColor: C.gray600, paddingTop: 18, flexDirection: "row", gap: 28 },
  coverMetaLbl: { fontSize: 9, color: C.gray400 },
  coverMetaVal: { fontFamily: F.bold, color: C.white, fontSize: 11 },

  statsRow:   { flexDirection: "row", gap: 12, marginTop: 16, flexWrap: "wrap" },
  statCard:   { flexGrow: 1, minWidth: 90, borderWidth: 1, borderColor: C.gray200, borderRadius: 8, padding: 14, alignItems: "center" },
  statLbl:    { fontSize: 8, color: C.gray400, textTransform: "uppercase", marginBottom: 6, textAlign: "center" },
  statVal:    { fontFamily: F.bold, fontSize: 24, color: C.ink },
  statValRed: { color: C.red },

  sectionTitle: {
    fontFamily: F.bold, fontSize: 16, color: C.ink, marginBottom: 16,
    borderBottomWidth: 2, borderBottomColor: C.red, paddingBottom: 6, width: "45%",
  },

  champRow:   { flexDirection: "row", justifyContent: "space-between", paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: C.gray100 },
  champLabel: { fontSize: 10, color: C.gray600, maxWidth: "60%" },
  champVal:   { fontFamily: F.bold, fontSize: 10, color: C.ink, textAlign: "right" },

  jourHeader:  { backgroundColor: C.offwhite, borderRadius: 6, padding: 10, marginBottom: 10 },
  jourDate:    { fontFamily: F.bold, fontSize: 12, color: C.ink, marginBottom: 3, textTransform: "capitalize" },
  jourMetaRow: { flexDirection: "row", gap: 14, flexWrap: "wrap" },
  jourMeta:    { fontSize: 8, color: C.gray600 },
  jourComment: { fontSize: 9, color: C.gray600, fontFamily: F.obl, marginTop: 4 },

  photoGrid:    { flexDirection: "row", gap: 10, flexWrap: "wrap" },
  photoCard:    { width: "23%", borderWidth: 1, borderColor: C.gray200, borderRadius: 6, overflow: "hidden" },
  photoImg:     { width: "100%", height: 100, objectFit: "cover" },
  photoMeta:    { padding: 5, backgroundColor: C.offwhite },
  photoLieu:    { fontSize: 7, fontFamily: F.bold, color: C.ink },
  photoItin:    { fontSize: 6, color: C.gray400, marginTop: 1 },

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

// ── Shared ────────────────────────────────────────────────────────────────
const Header = ({ title }: { title: string }) => (
  <View style={S.header} fixed>
    <Text style={S.headerTitle}>{title}</Text>
    <Image src={IMG_LOGO_MIXTE} style={S.headerLogo} />
  </View>
)
const Footer = () => (
  <View style={S.footer} fixed>
    <Text style={S.footerText}>RESEAUPUB · Rapport Global · Document confidentiel</Text>
    <Text style={S.footerPageNum} render={({ pageNumber, totalPages }) => `${pageNumber} / ${totalPages}`} />
  </View>
)

// ── 1. Couverture ─────────────────────────────────────────────────────────
const Cover = ({
  data,
  coverImageOverride,
  accentColor,
}: {
  data: RapportFinalData
  coverImageOverride?: string
  accentColor?: string
}) => {
  const coverImg = coverImageOverride || getServiceCoverImage(data.service.nom)
  const palette = accentColor ? deriveReportPalette(accentColor) : null
  return (
    <Page size="A4" orientation="landscape" style={S.page}>
      <View style={palette ? [S.cover, { backgroundColor: palette.ink }] : S.cover}>
        <View style={palette ? [S.coverAccent, { backgroundColor: palette.accent }] : S.coverAccent} />
        <Image src={coverImg} style={S.coverImg} />
        <View style={S.coverContent}>
          <View><Image src={IMG_LOGO_MIXTE} style={S.coverLogo} /></View>
          <View>
            <Text style={S.coverTitle}>RAPPORT GLOBAL{"\n"}DE CAMPAGNE</Text>
            <Text style={S.coverSub}>{data.campagne.nom_campagne}</Text>
            <Text style={S.coverDesc}>
              Synthèse de l&apos;activité journalière — {data.service.nom}, du {fmt(data.campagne.date_debut)} au {fmt(data.campagne.date_fin)}.
            </Text>
          </View>
          <View style={S.coverMeta}>
            <View>
              <Text style={S.coverMetaLbl}>DATE D&apos;ÉDITION</Text>
              <Text style={S.coverMetaVal}>{format(new Date(), "dd/MM/yyyy", { locale: fr })}</Text>
            </View>
            <View>
              <Text style={S.coverMetaLbl}>JOURS D&apos;ACTIVITÉ</Text>
              <Text style={S.coverMetaVal}>{data.kpis.totalJours}</Text>
            </View>
          </View>
        </View>
      </View>
    </Page>
  )
}

// ── 2. Statistiques + champs agrégés ──────────────────────────────────────
const Stats = ({ data, accentColor }: { data: RapportFinalData; accentColor?: string }) => (
  <Page size="A4" orientation="landscape" style={S.page}>
    <Header title="SYNTHÈSE" />
    <View style={S.body}>
      <Text style={accentColor ? [S.sectionTitle, { borderBottomColor: accentColor }] : S.sectionTitle}>INDICATEURS CLÉS</Text>
      <View style={S.statsRow}>
        {[
          { lbl: "Jours d'activité", val: String(data.kpis.totalJours), accent: true },
          { lbl: "Rapports", val: String(data.kpis.totalRapports), accent: false },
          { lbl: "Heures totales", val: `${data.kpis.dureeTotaleHeures}h`, accent: false },
          { lbl: "Arrêts", val: String(data.kpis.totalArrets), accent: false },
          { lbl: "Photos", val: String(data.kpis.totalPhotos), accent: false },
        ].map(({ lbl, val, accent }) => (
          <View key={lbl} style={S.statCard}>
            <Text style={S.statLbl}>{lbl}</Text>
            <Text style={accent ? [S.statVal, S.statValRed, accentColor ? { color: accentColor } : {}] : S.statVal}>{val}</Text>
          </View>
        ))}
      </View>

      {data.champs.length > 0 && (
        <View style={{ marginTop: 24 }}>
          <Text style={accentColor ? [S.sectionTitle, { borderBottomColor: accentColor }] : S.sectionTitle}>INDICATEURS PAR CHAMP</Text>
          {data.champs.map((champ) => (
            <View key={champ.cle} style={S.champRow}>
              <Text style={S.champLabel}>{champ.label}</Text>
              <Text style={S.champVal}>{formatValeurChamp(champ)}</Text>
            </View>
          ))}
        </View>
      )}
    </View>
    <Footer />
  </Page>
)

// ── 3. Détail par jour + photos des arrêts ────────────────────────────────
const JourPage = ({ jour }: { jour: RapportFinalJour }) => {
  const photos: Array<{ url: string; lieu_nom: string }> = []
  jour.arrets.forEach((a) => a.urls.forEach((url) => photos.push({ url, lieu_nom: a.lieu_nom })))

  const PER_PAGE = 8
  const pages: typeof photos[] = []
  for (let i = 0; i < photos.length; i += PER_PAGE) pages.push(photos.slice(i, i + PER_PAGE))
  if (pages.length === 0) pages.push([])

  const donneesEntries = Object.entries(jour.donnees ?? {})

  return (
    <>
      {pages.map((pagePhotos, pi) => (
        <Page key={pi} size="A4" orientation="landscape" style={S.page}>
          <Header title="RAPPORT JOURNALIER" />
          <View style={S.body}>
            {pi === 0 && (
              <View style={S.jourHeader}>
                <Text style={S.jourDate}>{fmt(jour.date_rapport)}</Text>
                <View style={S.jourMetaRow}>
                  <Text style={S.jourMeta}>Durée : {jour.duree_heures}h</Text>
                  <Text style={S.jourMeta}>Auteur : {jour.auteur}</Text>
                  <Text style={S.jourMeta}>{jour.arrets.length} arrêt(s) · {photos.length} photo(s)</Text>
                  {donneesEntries.map(([cle, val]) => (
                    <Text key={cle} style={S.jourMeta}>{cle} : {String(val)}</Text>
                  ))}
                </View>
                {jour.itineraire && <Text style={S.jourComment}>Itinéraire : {jour.itineraire}</Text>}
                {jour.commentaire && <Text style={S.jourComment}>{jour.commentaire}</Text>}
              </View>
            )}
            <View style={S.photoGrid}>
              {pagePhotos.map((p, ci) => (
                <View key={ci} style={S.photoCard}>
                  <Image src={p.url} style={S.photoImg} />
                  <View style={S.photoMeta}>
                    <Text style={S.photoLieu}>{p.lieu_nom}</Text>
                  </View>
                </View>
              ))}
            </View>
          </View>
          <Footer />
        </Page>
      ))}
    </>
  )
}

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
  /** Couleur d'accent choisie pour cette génération uniquement (non persistée). */
  accentColor?: string
}

export default function RapportFinalPDF({ data, coverImageOverride, accentColor }: RapportFinalPDFProps) {
  return (
    <Document title={`RAPPORT_GLOBAL_${data.campagne.nom_campagne}`} author="RESEAUPUB">
      <Cover data={data} coverImageOverride={coverImageOverride} accentColor={accentColor} />
      <Stats data={data} accentColor={accentColor} />
      {data.rapports.map((jour) => <JourPage key={jour.id_rapport_journalier} jour={jour} />)}
      <Conclusion accentColor={accentColor} />
    </Document>
  )
}
