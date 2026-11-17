"use client";

import {
  Document,
  Page,
  Text,
  View,
  StyleSheet,
  Image,
} from "@react-pdf/renderer";
import { IMG_LOGO_MIXTE } from "@/lib/pdf-assets";
import { deriveReportPalette } from "@/lib/pdf-color";
import type { RapportJournalierData, CampagneJourItem, PrestataireJourItem } from "@/app/api/rapports/journalier-campagnes/route";

const C = {
  white: "#ffffff",
  offwhite: "#f8f9fa",
  gray50: "#f1f3f5",
  gray100: "#e9ecef",
  gray200: "#dee2e6",
  gray400: "#adb5bd",
  gray600: "#495057",
  gray800: "#343a40",
  ink: "#212529",
  red: "#d61353",
  redLight: "#fde8ef",
  green: "#2b8a3e",
  greenLight: "#ebfbee",
  blue: "#1c7ed6",
  blueLight: "#e7f5ff",
};

const F = {
  bold: "Helvetica-Bold",
  reg: "Helvetica",
  light: "Helvetica-Light",
  obl: "Helvetica-Oblique",
};

const formatMoney = (amount: number) =>
  `${Math.round(amount).toLocaleString("fr-FR")} FCFA`;

const S = StyleSheet.create({
  page: {
    fontFamily: F.reg,
    backgroundColor: C.white,
    color: C.ink,
    padding: 0,
    fontSize: 9,
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 35,
    paddingVertical: 14,
    backgroundColor: C.white,
    borderBottomWidth: 1,
    borderBottomColor: C.gray200,
  },
  headerLogo: {
    width: 90,
    height: 28,
    objectFit: "contain",
  },
  headerMeta: {
    alignItems: "flex-end",
  },
  headerTitle: {
    fontFamily: F.bold,
    fontSize: 11,
    color: C.red,
    textTransform: "uppercase",
    letterSpacing: 0.5,
  },
  headerDate: {
    fontFamily: F.reg,
    fontSize: 8,
    color: C.gray600,
    marginTop: 2,
  },
  footer: {
    position: "absolute",
    bottom: 0,
    left: 0,
    right: 0,
    height: 25,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 35,
    borderTopWidth: 1,
    borderTopColor: C.gray100,
    backgroundColor: C.white,
  },
  footerText: {
    fontSize: 7,
    color: C.gray400,
  },
  footerPageNum: {
    fontSize: 7,
    color: C.gray600,
    fontFamily: F.bold,
  },
  body: {
    paddingHorizontal: 35,
    paddingTop: 16,
    paddingBottom: 35,
  },
  // KPI Cards
  kpiRow: {
    flexDirection: "row",
    gap: 8,
    marginBottom: 16,
  },
  kpiCard: {
    flex: 1,
    backgroundColor: C.offwhite,
    borderWidth: 1,
    borderColor: C.gray200,
    borderRadius: 6,
    padding: 8,
  },
  kpiLabel: {
    fontSize: 7,
    fontFamily: F.bold,
    color: C.gray600,
    textTransform: "uppercase",
    letterSpacing: 0.3,
  },
  kpiValue: {
    fontSize: 14,
    fontFamily: F.bold,
    color: C.ink,
    marginTop: 2,
  },
  kpiSub: {
    fontSize: 7,
    color: C.gray400,
    marginTop: 1,
  },
  // Section Headers
  sectionHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    backgroundColor: C.gray50,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 4,
    marginTop: 12,
    marginBottom: 8,
    borderLeftWidth: 3,
    borderLeftColor: C.red,
  },
  sectionTitle: {
    fontSize: 10,
    fontFamily: F.bold,
    color: C.gray800,
    textTransform: "uppercase",
    letterSpacing: 0.3,
  },
  sectionBadge: {
    fontSize: 8,
    fontFamily: F.bold,
    color: C.red,
  },
  // Table Styling
  table: {
    borderWidth: 1,
    borderColor: C.gray200,
    borderRadius: 4,
    overflow: "hidden",
    marginBottom: 16,
  },
  tableHeader: {
    flexDirection: "row",
    backgroundColor: C.gray100,
    borderBottomWidth: 1,
    borderBottomColor: C.gray200,
    paddingVertical: 5,
    paddingHorizontal: 6,
  },
  tableRow: {
    flexDirection: "row",
    borderBottomWidth: 1,
    borderBottomColor: C.gray100,
    paddingVertical: 5,
    paddingHorizontal: 6,
    alignItems: "center",
  },
  tableRowTotal: {
    flexDirection: "row",
    backgroundColor: C.gray50,
    paddingVertical: 6,
    paddingHorizontal: 6,
    borderTopWidth: 1.5,
    borderTopColor: C.gray400,
  },
  thText: {
    fontSize: 7,
    fontFamily: F.bold,
    color: C.gray600,
    textTransform: "uppercase",
  },
  tdText: {
    fontSize: 8,
    color: C.ink,
  },
  tdBold: {
    fontSize: 8,
    fontFamily: F.bold,
    color: C.ink,
  },
  // Campaign detail block
  campaignBlock: {
    marginBottom: 16,
    borderWidth: 1,
    borderColor: C.gray200,
    borderRadius: 6,
    overflow: "hidden",
  },
  campaignHeader: {
    backgroundColor: C.offwhite,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: C.gray200,
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  campaignTitle: {
    fontFamily: F.bold,
    fontSize: 10,
    color: C.ink,
  },
  campaignSub: {
    fontSize: 7.5,
    color: C.gray600,
    marginTop: 1,
  },
  campaignStats: {
    flexDirection: "row",
    gap: 12,
  },
  // Prestataire Card
  prestataireCard: {
    padding: 10,
    borderBottomWidth: 1,
    borderBottomColor: C.gray100,
  },
  prestataireHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 6,
  },
  prestataireName: {
    fontFamily: F.bold,
    fontSize: 9,
    color: C.ink,
  },
  prestataireContact: {
    fontSize: 7.5,
    color: C.gray600,
  },
  prestatairePay: {
    fontSize: 8,
    fontFamily: F.bold,
    color: C.green,
    backgroundColor: C.greenLight,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 3,
  },
  // Photos container
  photosRow: {
    flexDirection: "row",
    gap: 10,
    marginTop: 4,
  },
  photoBox: {
    flex: 1,
    backgroundColor: C.offwhite,
    borderWidth: 1,
    borderColor: C.gray200,
    borderRadius: 4,
    padding: 4,
    alignItems: "center",
  },
  photoLabel: {
    fontSize: 7,
    fontFamily: F.bold,
    color: C.gray600,
    marginBottom: 4,
    textAlign: "center",
    textTransform: "uppercase",
  },
  photoImg: {
    width: "100%",
    height: 110,
    objectFit: "contain",
    borderRadius: 2,
    backgroundColor: "#ffffff",
  },
  noPhoto: {
    height: 110,
    justifyContent: "center",
    alignItems: "center",
  },
  noPhotoText: {
    fontSize: 7.5,
    color: C.gray400,
    fontFamily: F.obl,
  },
  // Page de garde (uniquement si une image est choisie dans le modal de personnalisation)
  cover: { flex: 1, backgroundColor: C.ink, position: "relative" },
  coverImg: { position: "absolute", top: 0, left: 0, right: 0, bottom: 0, width: "100%", height: "100%", objectFit: "cover", opacity: 0.35 },
  coverContent: { flex: 1, padding: 50, justifyContent: "space-between" },
  coverLogo: { width: 110, height: 34, objectFit: "contain", backgroundColor: C.white, padding: 8, borderRadius: 4 },
  coverAccentBar: { width: 60, height: 4, backgroundColor: C.red, marginBottom: 18 },
  coverTitle: { fontFamily: F.bold, fontSize: 34, color: C.white, lineHeight: 1.15, marginBottom: 12 },
  coverSub: { fontSize: 16, color: C.gray200 },
  coverMeta: { borderTopWidth: 1, borderTopColor: C.gray600, paddingTop: 16, flexDirection: "row", gap: 28 },
  coverMetaLbl: { fontSize: 8, color: C.gray400 },
  coverMetaVal: { fontFamily: F.bold, color: C.white, fontSize: 11 },
});

export default function RapportJournalierCampagnesPDF({
  data,
  coverImageOverride,
  accentColor,
}: {
  data: RapportJournalierData;
  /** Image de couverture choisie dans le modal : ajoute une page de garde (non persistée). */
  coverImageOverride?: string;
  /** Couleur d'accent choisie pour cette génération uniquement (non persistée). */
  accentColor?: string;
}) {
  const palette = accentColor ? deriveReportPalette(accentColor) : null;
  const accent = palette?.accent ?? C.red;
  const headerTitle = palette ? [S.headerTitle, { color: accent }] : S.headerTitle;
  const sectionHeader = palette ? [S.sectionHeader, { borderLeftColor: accent }] : S.sectionHeader;
  const sectionBadge = palette ? [S.sectionBadge, { color: accent }] : S.sectionBadge;

  return (
    <Document title={`Rapport-Journalier-${data.date}`} author="Camptrack - Réseau Publicité">
      {/* PAGE DE GARDE — seulement si une image a été choisie (le rapport couvre plusieurs
          campagnes, il n'y a donc pas d'image de campagne unique à réutiliser) */}
      {coverImageOverride && (
        <Page size="A4" style={S.page}>
          <View style={palette ? [S.cover, { backgroundColor: palette.ink }] : S.cover}>
            <Image src={coverImageOverride} style={S.coverImg} />
            <View style={S.coverContent}>
              <View><Image src={IMG_LOGO_MIXTE} style={S.coverLogo} /></View>
              <View>
                <View style={palette ? [S.coverAccentBar, { backgroundColor: accent }] : S.coverAccentBar} />
                <Text style={S.coverTitle}>RAPPORT D&apos;ACTIVITÉ{"\n"}JOURNALIER</Text>
                <Text style={S.coverSub}>{data.date_formatee}</Text>
              </View>
              <View style={S.coverMeta}>
                <View>
                  <Text style={S.coverMetaLbl}>CAMPAGNES</Text>
                  <Text style={S.coverMetaVal}>{data.totaux.nb_campagnes}</Text>
                </View>
                <View>
                  <Text style={S.coverMetaLbl}>AFFICHAGES DU JOUR</Text>
                  <Text style={S.coverMetaVal}>+{data.totaux.total_fait_jour}</Text>
                </View>
                <View>
                  <Text style={S.coverMetaLbl}>PROGRESSION GLOBALE</Text>
                  <Text style={S.coverMetaVal}>{data.totaux.taux_global}%</Text>
                </View>
              </View>
            </View>
          </View>
        </Page>
      )}

      {/* PAGE 1 : RÉCAPITULATIF SYNTHÉTIQUE (PARTIE 1) */}
      <Page size="A4" style={S.page}>
        {/* Header commun */}
        <View style={S.header} fixed>
          <Image src={IMG_LOGO_MIXTE} style={S.headerLogo} />
          <View style={S.headerMeta}>
            <Text style={headerTitle}>Rapport d&apos;activité journalier</Text>
            <Text style={S.headerDate}>{data.date_formatee}</Text>
          </View>
        </View>

        <View style={S.body}>
          {/* Indicateurs clés du jour */}
          <View style={S.kpiRow}>
            <View style={S.kpiCard}>
              <Text style={S.kpiLabel}>Campagnes actives</Text>
              <Text style={S.kpiValue}>{data.totaux.nb_campagnes}</Text>
              <Text style={S.kpiSub}>En cours ou travaillées</Text>
            </View>
            <View style={S.kpiCard}>
              <Text style={S.kpiLabel}>Affichages du jour</Text>
              <Text style={{ ...S.kpiValue, color: accent }}>+{data.totaux.total_fait_jour}</Text>
              <Text style={S.kpiSub}>Poses réalisées ce jour</Text>
            </View>
            <View style={S.kpiCard}>
              <Text style={S.kpiLabel}>Total cumulé / Prévu</Text>
              <Text style={S.kpiValue}>
                {data.totaux.total_fait_avant + data.totaux.total_fait_jour} / {data.totaux.total_prevu}
              </Text>
              <Text style={S.kpiSub}>Progression globale : {data.totaux.taux_global}%</Text>
            </View>
            <View style={S.kpiCard}>
              <Text style={S.kpiLabel}>Reste à faire</Text>
              <Text style={{ ...S.kpiValue, color: C.gray800 }}>{data.totaux.total_reste}</Text>
              <Text style={S.kpiSub}>Pour les jours à venir</Text>
            </View>
            <View style={S.kpiCard}>
              <Text style={S.kpiLabel}>Paiements du jour</Text>
              <Text style={{ ...S.kpiValue, color: C.green }}>{formatMoney(data.totaux.total_paye_jour)}</Text>
              <Text style={S.kpiSub}>Décaissé ce jour</Text>
            </View>
          </View>

          {/* PARTIE 1 : RÉCAPITULATIF PAR CAMPAGNE */}
          <View style={sectionHeader}>
            <Text style={S.sectionTitle}>Partie 1 – Récapitulatif par campagne</Text>
            <Text style={sectionBadge}>Niveau d&apos;évolution</Text>
          </View>

          <View style={S.table}>
            <View style={S.tableHeader}>
              <Text style={{ ...S.thText, flex: 3.2 }}>Campagne &amp; Client</Text>
              <Text style={{ ...S.thText, flex: 1.8 }}>Service</Text>
              <Text style={{ ...S.thText, flex: 1, textAlign: "right" }}>Prévu</Text>
              <Text style={{ ...S.thText, flex: 1, textAlign: "right" }}>Déjà fait</Text>
              <Text style={{ ...S.thText, flex: 1.2, textAlign: "right", color: accent }}>Fait ce jour</Text>
              <Text style={{ ...S.thText, flex: 1, textAlign: "right" }}>Reste</Text>
              <Text style={{ ...S.thText, flex: 1.1, textAlign: "right" }}>Progr.</Text>
            </View>

            {data.campagnes.map((c) => (
              <View key={c.id_campagne} style={S.tableRow}>
                <View style={{ flex: 3.2 }}>
                  <Text style={S.tdBold}>{c.nom_campagne}</Text>
                  <Text style={{ fontSize: 7, color: C.gray600 }}>{c.client_nom}</Text>
                </View>
                <Text style={{ ...S.tdText, flex: 1.8 }}>{c.service_nom}</Text>
                <Text style={{ ...S.tdText, flex: 1, textAlign: "right" }}>{c.total_prevu}</Text>
                <Text style={{ ...S.tdText, flex: 1, textAlign: "right", color: C.gray600 }}>{c.fait_avant}</Text>
                <Text style={{ ...S.tdBold, flex: 1.2, textAlign: "right", color: c.fait_jour > 0 ? accent : C.gray400 }}>
                  {c.fait_jour > 0 ? `+${c.fait_jour}` : "0"}
                </Text>
                <Text style={{ ...S.tdText, flex: 1, textAlign: "right" }}>{c.reste_a_faire}</Text>
                <Text style={{ ...S.tdBold, flex: 1.1, textAlign: "right", color: c.taux_avancement >= 100 ? C.green : C.ink }}>
                  {c.taux_avancement}%
                </Text>
              </View>
            ))}

            {/* Total Row */}
            <View style={S.tableRowTotal}>
              <Text style={{ ...S.tdBold, flex: 5 }}>TOTAL GÉNÉRAL</Text>
              <Text style={{ ...S.tdBold, flex: 1, textAlign: "right" }}>{data.totaux.total_prevu}</Text>
              <Text style={{ ...S.tdBold, flex: 1, textAlign: "right" }}>{data.totaux.total_fait_avant}</Text>
              <Text style={{ ...S.tdBold, flex: 1.2, textAlign: "right", color: accent }}>+{data.totaux.total_fait_jour}</Text>
              <Text style={{ ...S.tdBold, flex: 1, textAlign: "right" }}>{data.totaux.total_reste}</Text>
              <Text style={{ ...S.tdBold, flex: 1.1, textAlign: "right" }}>{data.totaux.taux_global}%</Text>
            </View>
          </View>

          {data.campagnes.length === 0 && (
            <Text style={{ textAlign: "center", color: C.gray400, marginTop: 20, fontFamily: F.obl }}>
              Aucune activité enregistrée pour cette journée.
            </Text>
          )}
        </View>

        {/* Footer */}
        <View style={S.footer} fixed>
          <Text style={S.footerText}>Camptrack - Réseau Publicité • Rapport d&apos;activité</Text>
          <Text
            style={S.footerPageNum}
            render={({ pageNumber, totalPages }) => `Page ${pageNumber} / ${totalPages}`}
          />
        </View>
      </Page>

      {/* PAGES SUIVANTES : DÉTAIL DES TRAVAUX ET PREUVES PHOTOS (PARTIE 2) */}
      {data.campagnes.filter((c) => c.prestataires_du_jour.length > 0).length > 0 && (
        <Page size="A4" style={S.page}>
          <View style={S.header} fixed>
            <Image src={IMG_LOGO_MIXTE} style={S.headerLogo} />
            <View style={S.headerMeta}>
              <Text style={headerTitle}>Rapport d&apos;activité journalier</Text>
              <Text style={S.headerDate}>{data.date_formatee}</Text>
            </View>
          </View>

          <View style={S.body}>
            <View style={sectionHeader}>
              <Text style={S.sectionTitle}>Partie 2 – Détail des travaux &amp; Preuves photos du jour</Text>
              <Text style={sectionBadge}>
                {data.totaux.total_fait_jour} pose(s) enregistrée(s)
              </Text>
            </View>

            {data.campagnes
              .filter((c) => c.prestataires_du_jour.length > 0)
              .map((campagne) => (
                <View key={campagne.id_campagne} style={S.campaignBlock} wrap={false}>
                  {/* Campagne Title Bar */}
                  <View style={S.campaignHeader}>
                    <View>
                      <Text style={S.campaignTitle}>{campagne.nom_campagne}</Text>
                      <Text style={S.campaignSub}>
                        Client : {campagne.client_nom} • Service : {campagne.service_nom}
                      </Text>
                    </View>
                    <View style={S.campaignStats}>
                      <Text style={{ fontSize: 8, fontFamily: F.bold, color: accent }}>
                        +{campagne.fait_jour} fait aujourd&apos;hui
                      </Text>
                      {campagne.montant_paye_jour > 0 && (
                        <Text style={{ fontSize: 8, fontFamily: F.bold, color: C.green }}>
                          Payé : {formatMoney(campagne.montant_paye_jour)}
                        </Text>
                      )}
                    </View>
                  </View>

                  {/* List of prestataires worked on that day */}
                  {campagne.prestataires_du_jour.map((p, idx) => (
                    <View key={p.id_prestataire} style={S.prestataireCard} wrap={false}>
                      <View style={S.prestataireHeader}>
                        <View>
                          <Text style={S.prestataireName}>
                            #{idx + 1} {p.prenom} {p.nom}
                          </Text>
                          <Text style={S.prestataireContact}>
                            Contact : {p.contact || "—"} • Plaque / Support : {p.plaque || p.id_verification || "—"}
                          </Text>
                        </View>
                        {p.montant_paye > 0 && (
                          <Text style={S.prestatairePay}>
                            Payé : {formatMoney(p.montant_paye)}
                          </Text>
                        )}
                      </View>

                      {/* Photos Row : Photo Vérification & Photo Finale */}
                      <View style={S.photosRow}>
                        {/* 1. Photo de Vérification (Matériel ou Tricycle) */}
                        <View style={S.photoBox}>
                          <Text style={S.photoLabel}>Vérification Matériel / Tricycle</Text>
                          {p.photos_verification.length > 0 ? (
                            <Image src={p.photos_verification[0]} style={S.photoImg} />
                          ) : (
                            <View style={S.noPhoto}>
                              <Text style={S.noPhotoText}>Aucune photo de vérification</Text>
                            </View>
                          )}
                        </View>

                        {/* 2. Photo Finale de Pose / Affichage */}
                        <View style={S.photoBox}>
                          <Text style={{ ...S.photoLabel, color: accent }}>Preuve Finale de Pose (Affichage)</Text>
                          {p.image_affiche ? (
                            <Image src={p.image_affiche} style={S.photoImg} />
                          ) : (
                            <View style={S.noPhoto}>
                              <Text style={S.noPhotoText}>Aucune photo finale enregistrée</Text>
                            </View>
                          )}
                        </View>
                      </View>
                    </View>
                  ))}
                </View>
              ))}
          </View>

          <View style={S.footer} fixed>
            <Text style={S.footerText}>Camptrack - Réseau Publicité • Rapport d&apos;activité</Text>
            <Text
              style={S.footerPageNum}
              render={({ pageNumber, totalPages }) => `Page ${pageNumber} / ${totalPages}`}
            />
          </View>
        </Page>
      )}
    </Document>
  );
}

