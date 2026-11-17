"use client"

import { Document, Page, Text, View, StyleSheet, Image } from "@react-pdf/renderer"
import { IMG_LOGO_MIXTE } from "@/lib/pdf-assets"
import { getServiceCoverImage } from "@/lib/pdf-service-map"
import { deriveReportPalette } from "@/lib/pdf-color"
import { format } from "date-fns"
import { fr } from "date-fns/locale"

// ── Design system ──────────────────────────────────────────────────────────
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
  redLight: "#fde8ef",
}
const F = { bold: "Helvetica-Bold", reg: "Helvetica", obl: "Helvetica-Oblique" }

const TYPE_FR: Record<string, string> = {
  journalier:   "JOURNALIER",
  hebdomadaire: "HEBDOMADAIRE",
  mensuel:      "MENSUEL",
  campagne:     "GLOBAL CAMPAGNE",
  personnalise: "PERSONNALISÉ",
  duree:        "PAR DURÉE",
}

const S = StyleSheet.create({
  page: { fontFamily: F.reg, backgroundColor: C.white, color: C.ink, padding: 0 },

  // Header / Footer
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

  // Body
  body: { flex: 1, paddingHorizontal: 40, paddingTop: 20, paddingBottom: 36 },

  // Cover
  cover:         { flex: 1, backgroundColor: C.ink, position: "relative" },
  coverAccent:   { position: "absolute", top: 0, right: 0, bottom: 0, width: "40%", backgroundColor: C.red, opacity: 0.12 },
  coverTricycle: { position: "absolute", bottom: 0, right: 0, width: "55%", height: "100%", objectFit: "cover", opacity: 0.15 },
  coverContent:  { flex: 1, padding: 55, justifyContent: "space-between" },
  coverLogo:     { width: 110, height: 34, objectFit: "contain", backgroundColor: C.white, padding: 8, borderRadius: 4, marginBottom: 36 },
  coverTitle:    { fontFamily: F.bold, fontSize: 44, color: C.white, lineHeight: 1.1, marginBottom: 12 },
  coverSub:      { fontSize: 20, color: C.gray400, marginBottom: 10 },
  coverDesc:     { fontSize: 11, color: C.gray400, lineHeight: 1.6, maxWidth: "65%", marginBottom: 30 },
  coverMeta:     { borderTopWidth: 1, borderTopColor: C.gray600, paddingTop: 18, flexDirection: "row", gap: 28 },
  coverMetaLbl:  { fontSize: 9, color: C.gray400 },
  coverMetaVal:  { fontFamily: F.bold, color: C.white, fontSize: 11 },

  // Stats card
  statsRow:   { flexDirection: "row", gap: 12, marginTop: 16 },
  statCard:   { flex: 1, borderWidth: 1, borderColor: C.gray200, borderRadius: 8, padding: 16, alignItems: "center" },
  statLbl:    { fontSize: 9, color: C.gray400, textTransform: "uppercase", marginBottom: 6 },
  statVal:    { fontFamily: F.bold, fontSize: 28, color: C.ink },
  statValRed: { color: C.red },

  // Section title
  sectionTitle: {
    fontFamily: F.bold, fontSize: 16, color: C.ink, marginBottom: 16,
    borderBottomWidth: 2, borderBottomColor: C.red, paddingBottom: 6, width: "35%",
  },

  // Photo grid classique (2 par page)
  photoGrid:    { flexDirection: "row", gap: 12, marginTop: 8 },
  photoCard:    { flex: 1, borderWidth: 1, borderColor: C.gray200, borderRadius: 6 },
  photoImgWrap: { backgroundColor: C.ink, borderRadius: 4 },
  photoImg:     { width: "100%", height: 295, objectFit: "contain" },
  photoMeta:    { padding: 10, backgroundColor: C.offwhite },
  photoLieu:    { fontFamily: F.bold, fontSize: 9, color: C.ink, marginBottom: 2 },
  photoInfo:    { fontSize: 8, color: C.gray600 },
  photoObjet:   { fontSize: 8, color: C.gray400, fontFamily: F.obl, marginTop: 1 },

  // Divider slide
  divider:      { flex: 1, backgroundColor: C.ink, justifyContent: "center", alignItems: "center", padding: 40 },
  dividerTitle: { fontFamily: F.bold, fontSize: 52, color: C.white, textAlign: "center", marginBottom: 16 },
  dividerSub:   { fontSize: 14, color: C.gray400, textAlign: "center", maxWidth: "70%" },

  // Conclusion
  concluPage:  { flex: 1, flexDirection: "row" },
  concluLeft:  { flex: 1, backgroundColor: C.ink, padding: 50, justifyContent: "center" },
  concluRight: { width: "35%", backgroundColor: C.red, padding: 36, justifyContent: "center" },
  concluTitle: { fontFamily: F.bold, fontSize: 28, color: C.white, marginBottom: 16, lineHeight: 1.2 },
  concluText:  { fontSize: 11, color: C.gray400, lineHeight: 1.6 },
  contactLbl:  { fontSize: 8, color: "rgba(255,255,255,0.6)", textTransform: "uppercase", marginBottom: 3, marginTop: 16 },
  contactVal:  { fontFamily: F.bold, fontSize: 13, color: C.white },

  // ── AFFICHE_INDOOR : fiche de présentation ────────────────────────────
  indoorPage:       { flex: 1, flexDirection: "row", padding: 0 },
  indoorLeft:       { flex: 1, paddingHorizontal: 40, paddingVertical: 32, justifyContent: "space-between" },
  indoorRight:      { width: "42%", backgroundColor: C.gray100, overflow: "hidden" },
  indoorPhoto:      { width: "100%", height: "100%", objectFit: "cover" },
  indoorPhotoPlaceholder: { flex: 1, backgroundColor: C.gray200, justifyContent: "center", alignItems: "center" },
  indoorNom:        { fontFamily: F.bold, fontSize: 30, color: C.ink, marginBottom: 20, lineHeight: 1.2, textTransform: "uppercase" },
  indoorCardsRow:   { flexDirection: "row", gap: 10, marginBottom: 10 },
  indoorCard:       {
    flex: 1, backgroundColor: C.red, borderRadius: 8, padding: 12,
    alignItems: "center", justifyContent: "center",
  },
  indoorCardLbl:    { fontFamily: F.bold, fontSize: 9, color: C.white, textTransform: "uppercase", textAlign: "center", marginBottom: 4 },
  indoorCardVal:    { fontSize: 11, color: C.white, textAlign: "center" },
  indoorPublicLabel:{ fontFamily: F.bold, fontSize: 11, color: C.red, marginBottom: 6 },
  indoorPublicText: { fontSize: 10, color: C.gray600, lineHeight: 1.5 },

  // ── AFFICHE_INDOOR : photos panneaux (3 par page landscape) ──────────
  indoorPhotoGrid:    { flexDirection: "row", gap: 10, marginTop: 8 },
  indoorPhotoCard:    { flex: 1, borderWidth: 1, borderColor: C.gray200, borderRadius: 6, overflow: "hidden" },
  indoorPhotoImg:     { width: "100%", height: 250, objectFit: "cover" },
  indoorPhotoMeta:    { padding: 8, backgroundColor: C.offwhite },
  indoorPhotoNumLbl:  { fontSize: 8, color: C.gray400 },
})

// ── Types ─────────────────────────────────────────────────────────────────
export interface Saisie {
  id_saisie:       string
  lieu_nom:        string
  lieu_ville:      string | null
  objet:           string | null
  date_prise:      string
  created_at:      string
  urls:            string[]
  url_photo_lieu?: string | null
  typologie?:      string | null
  nombre_panneaux?:number | null
  public_cible?:   string | null
  campagne: { id_campagne: string; nom_campagne: string }
  auteur:   { id_user: string; nom: string; prenom: string }
}

export interface RapportTerrainData {
  type:         string
  periode:      { debut: string; fin: string }
  totalSaisies: number
  totalPhotos:  number
  saisies:      Saisie[]
  serviceNom?:  string
  /** Image de garde enregistrée sur la campagne sélectionnée (sinon celle du service). */
  imageCouverture?: string | null
}

// ── Helpers ───────────────────────────────────────────────────────────────
const fmt = (d: string) => {
  try { return format(new Date(d), "dd MMMM yyyy", { locale: fr }) } catch { return d }
}
const fmtShort = (d: string) => {
  try { return format(new Date(d), "dd/MM/yyyy") } catch { return d }
}

function isIndoor(serviceNom?: string) {
  return (serviceNom ?? "").toLowerCase().includes("indoor")
}

// ── Shared components ─────────────────────────────────────────────────────
const Header = ({ title }: { title: string }) => (
  <View style={S.header} fixed>
    <Text style={S.headerTitle}>{title}</Text>
    <Image src={IMG_LOGO_MIXTE} style={S.headerLogo} />
  </View>
)

const Footer = () => (
  <View style={S.footer} fixed>
    <Text style={S.footerText}>RESEAUPUB · Photos Terrain · Document confidentiel</Text>
    <Text style={S.footerPageNum} render={({ pageNumber, totalPages }) => `${pageNumber} / ${totalPages}`} />
  </View>
)

// ── 1. Couverture ─────────────────────────────────────────────────────────
const Cover = ({
  data, coverImageOverride, accentColor,
}: {
  data: RapportTerrainData
  coverImageOverride?: string
  accentColor?: string
}) => {
  const debut    = fmt(data.periode.debut)
  const fin      = fmt(data.periode.fin)
  const isJour   = data.type === "journalier"
  // Priorité : image choisie dans le modal > image de la campagne/du service > image par défaut
  const coverImg = coverImageOverride || getServiceCoverImage(data.serviceNom ?? "", data.imageCouverture)
  const palette  = accentColor ? deriveReportPalette(accentColor) : null
  return (
    <Page size="A4" orientation="landscape" style={S.page}>
      <View style={palette ? [S.cover, { backgroundColor: palette.ink }] : S.cover}>
        <View style={palette ? [S.coverAccent, { backgroundColor: palette.accent }] : S.coverAccent} />
        <Image src={coverImg} style={S.coverTricycle} />
        <View style={S.coverContent}>
          <View><Image src={IMG_LOGO_MIXTE} style={S.coverLogo} /></View>
          <View>
            <Text style={S.coverTitle}>RAPPORT PHOTOS{'\n'}TERRAIN</Text>
            <Text style={S.coverSub}>{TYPE_FR[data.type] ?? data.type}</Text>
            <Text style={S.coverDesc}>
              {isJour
                ? `Photos enregistrées le ${debut}`
                : data.type === "campagne"
                ? `Historique complet de la campagne, du ${debut} au ${fin}`
                : `Photos enregistrées du ${debut} au ${fin}`}
            </Text>
          </View>
          <View style={S.coverMeta}>
            <View>
              <Text style={S.coverMetaLbl}>DATE D&apos;ÉDITION</Text>
              <Text style={S.coverMetaVal}>{format(new Date(), "dd/MM/yyyy", { locale: fr })}</Text>
            </View>
          </View>
        </View>
      </View>
    </Page>
  )
}

// ── 2. Statistiques ───────────────────────────────────────────────────────
const Stats = ({ data, accentColor }: { data: RapportTerrainData; accentColor?: string }) => {
  const campagnesSet = new Set(data.saisies.map(s => s.campagne.nom_campagne))
  const lieuxSet     = new Set(data.saisies.map(s => s.lieu_nom))
  const moy = data.totalSaisies > 0 ? (data.totalPhotos / data.totalSaisies).toFixed(1) : "0"

  return (
    <Page size="A4" orientation="landscape" style={S.page}>
      <Header title="SYNTHÈSE" />
      <View style={S.body}>
        <Text style={accentColor ? [S.sectionTitle, { borderBottomColor: accentColor }] : S.sectionTitle}>INDICATEURS</Text>
        <View style={S.statsRow}>
          {[
            { lbl: "Saisies",            val: String(data.totalSaisies), accent: false },
            { lbl: "Photos",             val: String(data.totalPhotos),  accent: true  },
            { lbl: "Moy. photos/saisie", val: moy,                       accent: false },
            { lbl: "Lieux couverts",     val: String(lieuxSet.size),     accent: false },
            { lbl: "Campagnes",          val: String(campagnesSet.size), accent: false },
          ].map(({ lbl, val, accent }) => (
            <View key={lbl} style={S.statCard}>
              <Text style={S.statLbl}>{lbl}</Text>
              <Text style={accent ? [S.statVal, S.statValRed, accentColor ? { color: accentColor } : {}] : S.statVal}>{val}</Text>
            </View>
          ))}
        </View>
      </View>
      <Footer />
    </Page>
  )
}

// ── 3. Intercalaire ───────────────────────────────────────────────────────
const Divider = ({ accentColor }: { accentColor?: string }) => (
  <Page size="A4" orientation="landscape" style={S.page}>
    <View style={accentColor ? [S.divider, { backgroundColor: deriveReportPalette(accentColor).ink }] : S.divider}>
      <Text style={S.dividerTitle}>ALBUM{'\n'}PHOTOS</Text>
      <Text style={S.dividerSub}>Documentation photographique des saisies terrain</Text>
    </View>
  </Page>
)

// ── 4a. Pages photos classiques (non-INDOOR, 2 par page) ──────────────────
const PhotoPagesClassic = ({ saisies }: { saisies: Saisie[] }) => {
  const allPhotos: Array<{ url: string; saisie: Saisie; index: number }> = []
  saisies.forEach(saisie => {
    const urls = Array.isArray(saisie.urls) ? saisie.urls : []
    urls.forEach((url, index) => allPhotos.push({ url, saisie, index }))
  })

  if (allPhotos.length === 0) return null

  const pages: typeof allPhotos[] = []
  for (let i = 0; i < allPhotos.length; i += 2) pages.push(allPhotos.slice(i, i + 2))

  return (
    <>
      {pages.map((pagePhotos, pi) => (
        <Page key={pi} size="A4" orientation="landscape" style={S.page}>
          <Header title="PHOTOS TERRAIN" />
          <View style={S.body}>
            <View style={S.photoGrid}>
              {pagePhotos.map(({ url, saisie, index }, ci) => (
                <View key={ci} style={S.photoCard}>
                  <View style={S.photoImgWrap}>
                    <Image src={url} style={S.photoImg} />
                  </View>
                  <View style={S.photoMeta}>
                    <Text style={S.photoLieu}>
                      {saisie.lieu_nom}{saisie.lieu_ville ? `, ${saisie.lieu_ville}` : ""}
                    </Text>
                    <Text style={S.photoInfo}>{saisie.campagne.nom_campagne}</Text>
                    <Text style={S.photoInfo}>{fmtShort(saisie.date_prise || saisie.created_at)}</Text>
                    {saisie.objet ? <Text style={S.photoObjet}>{saisie.objet}</Text> : null}
                    {(saisie.urls as string[]).length > 1 && (
                      <Text style={S.photoInfo}>Photo {index + 1}/{(saisie.urls as string[]).length}</Text>
                    )}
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

// ── 4b. Fiche présentation AFFICHE_INDOOR ─────────────────────────────────
const IndoorFichePage = ({ saisie, accentColor }: { saisie: Saisie; accentColor?: string }) => {
  const lieuLocalisation = saisie.lieu_ville ?? ""
  const cardStyle = accentColor ? [S.indoorCard, { backgroundColor: accentColor }] : S.indoorCard
  return (
    <Page size="A4" orientation="landscape" style={S.page}>
      <Header title="AFFICHAGE INDOOR" />
      <View style={{ flex: 1, flexDirection: "row" }}>

        {/* Colonne gauche : infos */}
        <View style={S.indoorLeft}>
          <View>
            <Text style={S.indoorNom}>{saisie.lieu_nom}</Text>

            {/* Ligne 1 : Typologie + Nb panneaux */}
            <View style={S.indoorCardsRow}>
              <View style={cardStyle}>
                <Text style={S.indoorCardLbl}>Typologie</Text>
                <Text style={S.indoorCardVal}>{saisie.typologie ?? "—"}</Text>
              </View>
              <View style={cardStyle}>
                <Text style={S.indoorCardLbl}>Nombre de panneaux</Text>
                <Text style={S.indoorCardVal}>{saisie.nombre_panneaux ?? "—"}</Text>
              </View>
            </View>

            {/* Ligne 2 : Ville + Localisation */}
            <View style={[S.indoorCardsRow, { marginBottom: 20 }]}>
              <View style={cardStyle}>
                <Text style={S.indoorCardLbl}>Ville</Text>
                <Text style={S.indoorCardVal}>{saisie.lieu_ville ?? "—"}</Text>
              </View>
              <View style={cardStyle}>
                <Text style={S.indoorCardLbl}>Localisation</Text>
                <Text style={S.indoorCardVal}>{saisie.lieu_nom}</Text>
              </View>
            </View>

            {/* Public cible */}
            {saisie.public_cible ? (
              <View>
                <Text style={accentColor ? [S.indoorPublicLabel, { color: accentColor }] : S.indoorPublicLabel}>PUBLIC CIBLE</Text>
                <Text style={S.indoorPublicText}>{saisie.public_cible}</Text>
              </View>
            ) : null}
          </View>

          {/* Date et campagne en bas */}
          <View>
            <Text style={{ fontSize: 8, color: C.gray400 }}>
              {saisie.campagne.nom_campagne} · {fmtShort(saisie.date_prise || saisie.created_at)}
            </Text>
          </View>
        </View>

        {/* Colonne droite : photo du lieu */}
        <View style={S.indoorRight}>
          {saisie.url_photo_lieu ? (
            <Image src={saisie.url_photo_lieu} style={S.indoorPhoto} />
          ) : (
            <View style={S.indoorPhotoPlaceholder}>
              <Text style={{ fontSize: 9, color: C.gray400, fontFamily: F.obl }}>Photo du lieu</Text>
            </View>
          )}
        </View>
      </View>
      <Footer />
    </Page>
  )
}

// ── 4c. Pages photos panneaux AFFICHE_INDOOR (3 par page) ─────────────────
const IndoorPanneauxPages = ({ saisie }: { saisie: Saisie }) => {
  const urls = Array.isArray(saisie.urls) ? saisie.urls : []
  if (urls.length === 0) return null

  const PER_PAGE = 3
  const pages: string[][] = []
  for (let i = 0; i < urls.length; i += PER_PAGE) pages.push(urls.slice(i, i + PER_PAGE))

  return (
    <>
      {pages.map((pageUrls, pi) => (
        <Page key={pi} size="A4" orientation="landscape" style={S.page}>
          <Header title={`PANNEAUX — ${saisie.lieu_nom.toUpperCase()}`} />
          <View style={S.body}>
            <View style={S.indoorPhotoGrid}>
              {pageUrls.map((url, ci) => {
                const globalIndex = pi * PER_PAGE + ci
                return (
                  <View key={ci} style={S.indoorPhotoCard}>
                    <Image src={url} style={S.indoorPhotoImg} />
                    <View style={S.indoorPhotoMeta}>
                      <Text style={S.indoorPhotoNumLbl}>
                        Panneau {globalIndex + 1}/{urls.length} · {saisie.lieu_nom}
                      </Text>
                    </View>
                  </View>
                )
              })}
            </View>
          </View>
          <Footer />
        </Page>
      ))}
    </>
  )
}

// ── 4d. Album AFFICHE_INDOOR (fiche + panneaux par lieu) ──────────────────
const IndoorAlbum = ({ saisies, accentColor }: { saisies: Saisie[]; accentColor?: string }) => (
  <>
    {saisies.map(saisie => (
      <React.Fragment key={saisie.id_saisie}>
        <IndoorFichePage saisie={saisie} accentColor={accentColor} />
        <IndoorPanneauxPages saisie={saisie} />
      </React.Fragment>
    ))}
  </>
)

// ── 5. Conclusion ─────────────────────────────────────────────────────────
const Conclusion = ({ accentColor }: { accentColor?: string }) => {
  const palette = accentColor ? deriveReportPalette(accentColor) : null
  return (
  <Page size="A4" orientation="landscape" style={S.page}>
    <View style={S.concluPage}>
      <View style={palette ? [S.concluLeft, { backgroundColor: palette.ink }] : S.concluLeft}>
        <Text style={S.concluTitle}>MERCI POUR{'\n'}VOTRE CONFIANCE</Text>
        <Text style={S.concluText}>
          Ce rapport de terrain illustre le suivi rigoureux de nos équipes sur le terrain.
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

// ── Composant principal ───────────────────────────────────────────────────
import React from "react"

export interface PhotoTerrainRapportPDFProps {
  data: RapportTerrainData
  /** Image de couverture téléversée pour cette génération uniquement (non persistée). */
  coverImageOverride?: string
  /** Couleur d'accent choisie pour cette génération uniquement (non persistée). */
  accentColor?: string
}

export default function PhotoTerrainRapportPDF({ data, coverImageOverride, accentColor }: PhotoTerrainRapportPDFProps) {
  const titre    = `RAPPORT_TERRAIN_${TYPE_FR[data.type] ?? data.type}`
  const indoor   = isIndoor(data.serviceNom)

  return (
    <Document title={titre} author="RESEAUPUB">
      <Cover data={data} coverImageOverride={coverImageOverride} accentColor={accentColor} />
      <Stats data={data} accentColor={accentColor} />
      {data.totalPhotos > 0 && <Divider accentColor={accentColor} />}

      {indoor ? (
        <IndoorAlbum saisies={data.saisies} accentColor={accentColor} />
      ) : (
        <PhotoPagesClassic saisies={data.saisies} />
      )}

      <Conclusion accentColor={accentColor} />
    </Document>
  )
}
