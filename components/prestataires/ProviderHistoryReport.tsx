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

// ============================================================
// DESIGN SYSTEM - Couleurs et Typographies
// ============================================================
const C = {
  white: "#ffffff",
  offwhite: "#f8f9fa",
  gray100: "#e9ecef",
  gray200: "#dee2e6",
  gray400: "#adb5bd",
  gray600: "#495057",
  ink: "#212529",
  red: "#d61353",
  redLight: "#f8d7da",
  green: "#10b981",
  greenLight: "#d1fae5",
  blue: "#3b82f6",
  blueLight: "#dbeafe",
  amber: "#f59e0b",
  amberLight: "#fef3c7",
};

const F = {
  bold: "Helvetica-Bold",
  reg: "Helvetica",
  light: "Helvetica-Light",
  obl: "Helvetica-Oblique",
};

// ============================================================
// STYLES
// ============================================================
const S = StyleSheet.create({
  page: {
    fontFamily: F.reg,
    backgroundColor: C.white,
    color: C.ink,
    padding: 0,
    position: "relative",
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 40,
    paddingVertical: 15,
    backgroundColor: C.white,
    borderBottomWidth: 1,
    borderBottomColor: C.gray100,
  },
  headerTitle: {
    fontFamily: F.bold,
    fontSize: 10,
    color: C.gray600,
    textTransform: "uppercase",
    letterSpacing: 1,
  },
  headerLogo: {
    width: 70,
    height: 20,
    objectFit: "contain",
  },
  footer: {
    position: "absolute",
    bottom: 0,
    left: 0,
    right: 0,
    height: 30,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 40,
    borderTopWidth: 1,
    borderTopColor: C.gray100,
    backgroundColor: C.white,
  },
  footerText: {
    fontSize: 8,
    color: C.gray400,
  },
  footerPageNum: {
    fontSize: 8,
    color: C.gray600,
    fontFamily: F.bold,
  },
  body: {
    flex: 1,
    paddingHorizontal: 40,
    paddingTop: 20,
    paddingBottom: 40,
  },
  sectionTitle: {
    fontFamily: F.bold,
    fontSize: 14,
    color: C.ink,
    marginBottom: 15,
    borderBottomWidth: 2,
    borderBottomColor: C.red,
    paddingBottom: 4,
    width: "40%",
  },

  // ----- COVER PAGE -----
  coverPage: {
    flex: 1,
    backgroundColor: C.ink,
    position: "relative",
  },
  coverBackground: {
    position: "absolute",
    top: 0,
    right: 0,
    bottom: 0,
    width: "40%",
    backgroundColor: C.red,
    opacity: 0.05,
  },
  coverImage: {
    position: "absolute",
    bottom: 0,
    right: 0,
    width: "55%",
    height: "100%",
    objectFit: "cover",
    opacity: 0.15,
  },
  coverContent: {
    flex: 1,
    padding: 50,
    justifyContent: "space-between",
  },
  coverLogo: {
    width: 100,
    height: 30,
    objectFit: "contain",
    backgroundColor: C.white,
    padding: 6,
    borderRadius: 4,
  },
  coverMainTitle: {
    fontFamily: F.bold,
    fontSize: 32,
    color: C.white,
    lineHeight: 1.2,
    marginBottom: 10,
  },
  coverSubTitle: {
    fontSize: 20,
    color: C.red,
    fontFamily: F.bold,
    marginBottom: 5,
  },
  coverDetails: {
    fontSize: 12,
    color: C.gray400,
    marginBottom: 30,
  },
  coverMeta: {
    borderTopWidth: 1,
    borderTopColor: C.gray600,
    paddingTop: 15,
    flexDirection: "row",
    gap: 30,
  },
  coverMetaItem: {
    fontSize: 9,
    color: C.gray400,
  },
  coverMetaValue: {
    fontFamily: F.bold,
    color: C.white,
    fontSize: 10,
    marginTop: 2,
  },

  // ----- KPI CARDS -----
  kpiContainer: {
    flexDirection: "row",
    justifyContent: "space-between",
    marginBottom: 20,
    gap: 10,
  },
  kpiCard: {
    flex: 1,
    backgroundColor: C.offwhite,
    borderWidth: 1,
    borderColor: C.gray200,
    borderRadius: 6,
    padding: 12,
    alignItems: "center",
  },
  kpiLabel: {
    fontSize: 8,
    color: C.gray600,
    textTransform: "uppercase",
    marginBottom: 4,
    textAlign: "center",
  },
  kpiValue: {
    fontFamily: F.bold,
    fontSize: 18,
    color: C.ink,
  },
  kpiValueRed: {
    color: C.red,
  },

  // ----- PROFILE INFO GRID -----
  infoGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    backgroundColor: C.offwhite,
    borderWidth: 1,
    borderColor: C.gray200,
    borderRadius: 6,
    padding: 15,
    marginBottom: 20,
  },
  infoGridItem: {
    width: "50%",
    paddingVertical: 4,
    flexDirection: "row",
  },
  infoLabel: {
    fontFamily: F.bold,
    fontSize: 9,
    color: C.gray600,
    width: "40%",
  },
  infoValue: {
    fontSize: 9,
    color: C.ink,
    width: "60%",
  },

  // ----- TABLES -----
  table: {
    borderWidth: 1,
    borderColor: C.gray200,
    borderRadius: 6,
    overflow: "hidden",
    marginBottom: 15,
  },
  tableHeader: {
    flexDirection: "row",
    backgroundColor: C.ink,
    borderBottomWidth: 1,
    borderBottomColor: C.gray200,
  },
  tableHeaderCol: {
    padding: 8,
    fontFamily: F.bold,
    fontSize: 8,
    color: C.white,
    textTransform: "uppercase",
  },
  tableRow: {
    flexDirection: "row",
    borderBottomWidth: 1,
    borderBottomColor: C.gray100,
  },
  tableRowAlt: {
    backgroundColor: C.offwhite,
  },
  tableCell: {
    padding: 8,
    fontSize: 8,
    color: C.ink,
  },
  badge: {
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
    fontSize: 7,
    fontFamily: F.bold,
  },

  // ----- TIMELINE EVENTS -----
  eventCard: {
    backgroundColor: C.offwhite,
    borderLeftWidth: 3,
    borderLeftColor: C.red,
    padding: 10,
    borderRadius: 4,
    marginBottom: 10,
  },
  eventCardOrange: {
    borderLeftColor: C.amber,
  },
  eventHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    marginBottom: 4,
  },
  eventTitle: {
    fontFamily: F.bold,
    fontSize: 10,
    color: C.ink,
  },
  eventDate: {
    fontSize: 8,
    color: C.gray600,
  },
  eventDesc: {
    fontSize: 8.5,
    color: C.gray600,
    lineHeight: 1.3,
  },
  eventPhotos: {
    flexDirection: "row",
    gap: 6,
    marginTop: 8,
  },
  eventPhoto: {
    width: 60,
    height: 60,
    borderRadius: 4,
    borderWidth: 1,
    borderColor: C.gray200,
    objectFit: "cover",
  },

  // ----- PHOTO GRID -----
  photoGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 10,
    marginBottom: 15,
  },
  photoContainer: {
    width: "23%",
    aspectRatio: 1,
    borderRadius: 6,
    overflow: "hidden",
    borderWidth: 1,
    borderColor: C.gray200,
  },
  gridPhoto: {
    width: "100%",
    height: "100%",
    objectFit: "cover",
  },
});

// ============================================================
// FORMATTERS
// ============================================================
const fmtDate = (d: string | Date | null | undefined) => {
  if (!d) return "—";
  try {
    return new Date(String(d)).toLocaleDateString("fr-FR", {
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
    });
  } catch {
    return String(d);
  }
};

const fmtMoney = (m: number | null | undefined) => {
  if (m === undefined || m === null) return "—";
  return m.toLocaleString("fr-FR") + " FCFA";
};

// ============================================================
// COMPOSANTS PARTAGÉS
// ============================================================
const Header = ({ title }: { title: string }) => (
  <View style={S.header} fixed>
    <Text style={S.headerTitle}>{title}</Text>
    <Image src={IMG_LOGO_MIXTE} style={S.headerLogo} />
  </View>
);

const Footer = () => (
  <View style={S.footer} fixed>
    <Text style={S.footerText}>RESEAUPUB · Historique de Prestataire · Confidentiel</Text>
    <Text
      style={S.footerPageNum}
      render={({ pageNumber, totalPages }) => `${pageNumber} / ${totalPages}`}
    />
  </View>
);

// ============================================================
// COMPOSANT PRINCIPAL DE RAPPORT
// ============================================================
export interface ProviderHistoryReportProps {
  data: {
    id_prestataire: string;
    nom: string;
    prenom: string;
    contact: string;
    disponible: boolean;
    type_panneau?: string | null;
    couleur?: string | null;
    marque?: string | null;
    modele?: string | null;
    plaque?: string | null;
    id_verification?: string | null;
    contrat_valide?: boolean | null;
    equipe_gps?: boolean | null;
    etat_vehicule?: number | null;
    score?: number | null;
    created_at?: string;
    service?: { nom: string; description?: string } | null;
    services_secondaires?: { service: { nom: string } }[];
    photos?: { url: string }[];
    fichiers?: { nom: string; type?: string; created_at: string }[];
    affectations?: {
      date_creation: string;
      status?: string | null;
      image_affiche?: string | null;
      campagne: { nom_campagne: string; date_debut: string; date_fin: string; status: string; service?: { nom: string } | null };
      paiement?: {
        paiement_base: number;
        paiement_final: number;
        sanction_montant: number;
        statut: string;
        transactions?: {
          id_transaction?: string;
          montant: number;
          date_transaction: string;
          moyen_paiement?: string | null;
          reference?: string | null;
          note?: string | null;
        }[];
      }[];
    }[];
    incidents?: {
      date_incident: string;
      commentaire: string;
      type_incident: { nom: string };
      photos?: { url: string }[];
    }[];
    dommages?: {
      nom_materiel: string;
      etat: string;
      description: string;
      montant_penalite: number;
      penalite_appliquer: boolean;
      photo_url?: string | null;
      preuve_media?: string | null;
      date_creation: string;
      campagne?: { nom_campagne: string } | null;
    }[];
    appels?: {
      date_appel: string;
      direction: string;
      motif: string;
      commentaire?: string | null;
      duree_minutes?: number | null;
    }[];
  };
  /** Image de couverture téléversée pour cette génération uniquement (non persistée). */
  coverImageOverride?: string;
  /** Couleur d'accent choisie pour cette génération uniquement (non persistée). */
  accentColor?: string;
}

export default function ProviderHistoryReport({ data, coverImageOverride, accentColor }: ProviderHistoryReportProps) {
  // Personnalisation : seuls les éléments décoratifs suivent la couleur d'accent —
  // les couleurs sémantiques (pénalités en rouge, payé en vert, badges) restent fixes.
  const palette = accentColor ? deriveReportPalette(accentColor) : null;
  const sectionTitle = [S.sectionTitle, palette ? { borderBottomColor: palette.accent } : {}];
  const tableHeader = [S.tableHeader, palette ? { backgroundColor: palette.ink } : {}];

  // Calculs statistiques
  const nbCampagnes = data.affectations?.length ?? 0;
  const nbIncidents = data.incidents?.length ?? 0;
  const nbDommages = data.dommages?.length ?? 0;
  const nbAppels = data.appels?.length ?? 0;

  // Calcul du montant payé total et des pénalités
  let totalPaye = 0;
  let totalSanctions = 0;

  data.affectations?.forEach((aff) => {
    aff.paiement?.forEach((p) => {
      // Si payé ou partiel, on calcule les transactions payées
      p.transactions?.forEach((t) => {
        totalPaye += t.montant;
      });
      totalSanctions += p.sanction_montant;
    });
  });

  return (
    <Document>
      {/* 1. PAGE DE COUVERTURE */}
      <Page size="A4" orientation="landscape" style={S.page}>
        <View style={palette ? [S.coverPage, { backgroundColor: palette.ink }] : S.coverPage}>
          <View style={palette ? [S.coverBackground, { backgroundColor: palette.accent }] : S.coverBackground} />
          {coverImageOverride && <Image src={coverImageOverride} style={S.coverImage} />}
          <View style={S.coverContent}>
            <View>
              <Image src={IMG_LOGO_MIXTE} style={S.coverLogo} />
            </View>
            <View>
              <Text style={S.coverMainTitle}>DOSSIER HISTORIQUE COMPLET</Text>
              <Text style={palette ? [S.coverSubTitle, { color: palette.accent }] : S.coverSubTitle}>
                {data.nom.toUpperCase()} {data.prenom}
              </Text>
              <Text style={S.coverDetails}>
                Prestataire {data.service?.nom ?? "Service non défini"}
              </Text>
              {(data.services_secondaires?.length ?? 0) > 0 && (
                <Text style={S.coverDetails}>
                  Services secondaires : {data.services_secondaires!.map((s) => s.service.nom).join(", ")}
                </Text>
              )}
            </View>
            <View style={S.coverMeta}>
              <View>
                <Text style={S.coverMetaItem}>DATE DE GÉNÉRATION</Text>
                <Text style={S.coverMetaValue}>
                  {new Date().toLocaleDateString("fr-FR", {
                    day: "2-digit",
                    month: "long",
                    year: "numeric",
                  })}
                </Text>
              </View>
              <View>
                <Text style={S.coverMetaItem}>STATUT ACTUEL</Text>
                <Text style={[S.coverMetaValue, { color: data.disponible ? C.green : C.gray400 }]}>
                  {data.disponible ? "DISPONIBLE" : "INDISPONIBLE"}
                </Text>
              </View>
              <View>
                <Text style={S.coverMetaItem}>ID VERIFICATION</Text>
                <Text style={S.coverMetaValue}>{data.id_verification ?? "Non défini"}</Text>
              </View>
              {data.plaque && (
                <View>
                  <Text style={S.coverMetaItem}>PLAQUE</Text>
                  <Text style={S.coverMetaValue}>{data.plaque}</Text>
                </View>
              )}
            </View>
          </View>
        </View>
      </Page>

      {/* 2. FICHE DE PROFIL & KPIS */}
      <Page size="A4" orientation="landscape" style={S.page}>
        <Header title="FICHE DE SYNTHÈSE & STATISTIQUES" />
        <View style={S.body}>
          <Text style={sectionTitle}>Profil du Prestataire</Text>

          <View style={S.infoGrid}>
            <View style={S.infoGridItem}>
              <Text style={S.infoLabel}>Nom complet :</Text>
              <Text style={S.infoValue}>{data.nom} {data.prenom}</Text>
            </View>
            <View style={S.infoGridItem}>
              <Text style={S.infoLabel}>Téléphone/Contact :</Text>
              <Text style={S.infoValue}>{data.contact}</Text>
            </View>
            <View style={S.infoGridItem}>
              <Text style={S.infoLabel}>Véhicule :</Text>
              <Text style={S.infoValue}>
                {`${data.marque ?? ""} ${data.modele ?? ""}`.trim() || "Non renseigné"}
              </Text>
            </View>
            <View style={S.infoGridItem}>
              <Text style={S.infoLabel}>Couleur & Plaque :</Text>
              <Text style={S.infoValue}>
                {`${data.couleur ?? ""} - ${data.plaque ?? ""}`.trim() || "Non renseigné"}
              </Text>
            </View>
            <View style={S.infoGridItem}>
              <Text style={S.infoLabel}>Type de panneau :</Text>
              <Text style={S.infoValue}>{data.type_panneau ?? "Non défini"}</Text>
            </View>
            <View style={S.infoGridItem}>
              <Text style={S.infoLabel}>Contrat valide :</Text>
              <Text style={S.infoValue}>{data.contrat_valide ? "Oui" : "Non"}</Text>
            </View>
            <View style={S.infoGridItem}>
              <Text style={S.infoLabel}>Équipe GPS :</Text>
              <Text style={S.infoValue}>{data.equipe_gps ? "Oui" : "Non"}</Text>
            </View>
            <View style={S.infoGridItem}>
              <Text style={S.infoLabel}>Score Global :</Text>
              <Text style={S.infoValue}>
                {data.score !== null && data.score !== undefined ? `${data.score.toFixed(2)}/10` : "—"}
              </Text>
            </View>
          </View>

          <Text style={sectionTitle}>{"Indicateurs Clés d'Activité"}</Text>
          <View style={S.kpiContainer}>
            <View style={S.kpiCard}>
              <Text style={S.kpiLabel}>Campagnes</Text>
              <Text style={S.kpiValue}>{nbCampagnes}</Text>
            </View>
            <View style={S.kpiCard}>
              <Text style={S.kpiLabel}>Total Payé</Text>
              <Text style={[S.kpiValue, { color: C.green }]}>{fmtMoney(totalPaye)}</Text>
            </View>
            <View style={S.kpiCard}>
              <Text style={S.kpiLabel}>Pénalités</Text>
              <Text style={[S.kpiValue, S.kpiValueRed]}>{fmtMoney(totalSanctions)}</Text>
            </View>
            <View style={S.kpiCard}>
              <Text style={S.kpiLabel}>Incidents</Text>
              <Text style={S.kpiValue}>{nbIncidents}</Text>
            </View>
            <View style={S.kpiCard}>
              <Text style={S.kpiLabel}>Appels</Text>
              <Text style={S.kpiValue}>{nbAppels}</Text>
            </View>
          </View>
        </View>
        <Footer />
      </Page>

      {/* 3. AFFECTATIONS & CAMPAGNES */}
      <Page size="A4" orientation="landscape" style={S.page}>
        <Header title="AFFECTATIONS EN CAMPAGNES" />
        <View style={S.body}>
          <Text style={sectionTitle}>Historique des campagnes</Text>
          {data.affectations && data.affectations.length > 0 ? (
            <View style={S.table}>
              {/* Header */}
              <View style={tableHeader}>
                <Text style={[S.tableHeaderCol, { width: "35%" }]}>Campagne</Text>
                <Text style={[S.tableHeaderCol, { width: "15%" }]}>Début</Text>
                <Text style={[S.tableHeaderCol, { width: "15%" }]}>Fin</Text>
                <Text style={[S.tableHeaderCol, { width: "15%" }]}>Statut Prestataire</Text>
                <Text style={[S.tableHeaderCol, { width: "20%" }]}>{"Preuve d'installation"}</Text>
              </View>
              {/* Rows */}
              {data.affectations.map((aff, i) => (
                <View key={i} style={i % 2 === 1 ? [S.tableRow, S.tableRowAlt] : S.tableRow}>
                  <Text style={[S.tableCell, { width: "35%", fontFamily: F.bold }]}>
                    {aff.campagne.nom_campagne}
                    {aff.campagne.service?.nom && aff.campagne.service.nom !== data.service?.nom
                      ? `
(${aff.campagne.service.nom})`
                      : ""}
                  </Text>
                  <Text style={[S.tableCell, { width: "15%" }]}>{fmtDate(aff.campagne.date_debut)}</Text>
                  <Text style={[S.tableCell, { width: "15%" }]}>
                    {aff.campagne.date_fin ? fmtDate(aff.campagne.date_fin) : "—"}
                  </Text>
                  <View style={[{ width: "15%", padding: 6 }]}>
                    <Text
                      style={[
                        S.badge,
                        aff.status === "ACTIF"
                          ? { backgroundColor: C.greenLight, color: C.green }
                          : aff.status === "TERMINE"
                          ? { backgroundColor: C.blueLight, color: C.blue }
                          : { backgroundColor: C.gray100, color: C.gray600 },
                        { alignSelf: "flex-start" },
                      ]}
                    >
                      {aff.status ?? "INCONNU"}
                    </Text>
                  </View>
                  <View style={[{ width: "20%", padding: 4 }]}>
                    {aff.image_affiche ? (
                      <Image src={aff.image_affiche} style={{ width: 40, height: 25, objectFit: "cover", borderRadius: 2 }} />
                    ) : (
                      <Text style={{ fontSize: 7, color: C.gray400 }}>Aucune photo</Text>
                    )}
                  </View>
                </View>
              ))}
            </View>
          ) : (
            <Text style={{ fontSize: 10, color: C.gray400, fontStyle: "italic" }}>
              Aucune affectation enregistrée pour ce prestataire.
            </Text>
          )}
        </View>
        <Footer />
      </Page>

      {/* 4. DETAILS FINANCIERS */}
      <Page size="A4" orientation="landscape" style={S.page}>
        <Header title="COMPTABILITÉ & PAIEMENTS" />
        <View style={S.body}>
          <Text style={sectionTitle}>Paiements par Campagne</Text>
          {data.affectations && data.affectations.some((a) => a.paiement && a.paiement.length > 0) ? (
            <View style={S.table}>
              {/* Header */}
              <View style={tableHeader}>
                <Text style={[S.tableHeaderCol, { width: "30%" }]}>Campagne</Text>
                <Text style={[S.tableHeaderCol, { width: "15%" }]}>Tarif de Base</Text>
                <Text style={[S.tableHeaderCol, { width: "15%" }]}>Sanction/Pénalité</Text>
                <Text style={[S.tableHeaderCol, { width: "15%" }]}>Montant Final</Text>
                <Text style={[S.tableHeaderCol, { width: "15%" }]}>Statut Paiement</Text>
                <Text style={[S.tableHeaderCol, { width: "10%" }]}>Nb Trans.</Text>
              </View>
              {/* Rows */}
              {data.affectations.map((aff) =>
                aff.paiement?.map((p, idx) => (
                  <View key={`${aff.campagne.nom_campagne}-${idx}`} style={S.tableRow}>
                    <Text style={[S.tableCell, { width: "30%", fontFamily: F.bold }]}>
                      {aff.campagne.nom_campagne}
                    </Text>
                    <Text style={[S.tableCell, { width: "15%" }]}>{fmtMoney(p.paiement_base)}</Text>
                    <Text style={[S.tableCell, { width: "15%", color: p.sanction_montant > 0 ? C.red : C.ink }]}>
                      {fmtMoney(p.sanction_montant)}
                    </Text>
                    <Text style={[S.tableCell, { width: "15%", fontFamily: F.bold }]}>
                      {fmtMoney(p.paiement_final)}
                    </Text>
                    <View style={[{ width: "15%", padding: 6 }]}>
                      <Text
                        style={[
                          S.badge,
                          p.statut === "PAYE"
                            ? { backgroundColor: C.greenLight, color: C.green }
                            : p.statut === "PARTIEL"
                            ? { backgroundColor: C.blueLight, color: C.blue }
                            : { backgroundColor: C.amberLight, color: C.amber },
                          { alignSelf: "flex-start" },
                        ]}
                      >
                        {p.statut}
                      </Text>
                    </View>
                    <Text style={[S.tableCell, { width: "10%" }]}>{p.transactions?.length ?? 0}</Text>
                  </View>
                ))
              )}
            </View>
          ) : (
            <Text style={{ fontSize: 10, color: C.gray400, fontStyle: "italic", marginBottom: 20 }}>
              Aucun détail de paiement enregistré.
            </Text>
          )}

          {/* Transactions Detail */}
          {data.affectations &&
          data.affectations.some((a) => a.paiement?.some((p) => p.transactions && p.transactions.length > 0)) && (
            <>
              <Text style={[...sectionTitle,{ marginTop: 15 }]}>Détails des Transactions</Text>
              <View style={S.table}>
                <View style={tableHeader}>
                  <Text style={[S.tableHeaderCol, { width: "30%" }]}>Campagne</Text>
                  <Text style={[S.tableHeaderCol, { width: "20%" }]}>Date Transaction</Text>
                  <Text style={[S.tableHeaderCol, { width: "25%" }]}>Moyen / Réf</Text>
                  <Text style={[S.tableHeaderCol, { width: "25%" }]}>Montant</Text>
                </View>
                {data.affectations.map((aff) =>
                  aff.paiement?.map((p) =>
                    p.transactions?.map((t, tIdx) => (
                      <View key={t.id_transaction ?? tIdx} style={S.tableRow}>
                        <Text style={[S.tableCell, { width: "30%" }]}>{aff.campagne.nom_campagne}</Text>
                        <Text style={[S.tableCell, { width: "20%" }]}>{fmtDate(t.date_transaction)}</Text>
                        <Text style={[S.tableCell, { width: "25%" }]}>
                          {t.moyen_paiement ?? "—"} {t.reference ? `(${t.reference})` : ""}
                        </Text>
                        <Text style={[S.tableCell, { width: "25%", fontFamily: F.bold, color: C.green }]}>
                          {fmtMoney(t.montant)}
                        </Text>
                      </View>
                    ))
                  )
                )}
              </View>
            </>
          )}
        </View>
        <Footer />
      </Page>

      {/* 5. INCIDENTS */}
      <Page size="A4" orientation="landscape" style={S.page}>
        <Header title="INCIDENTS ET SIGNALEMENTS" />
        <View style={S.body}>
          <Text style={sectionTitle}>Historique des incidents</Text>
          {data.incidents && data.incidents.length > 0 ? (
            <View style={{ gap: 10 }}>
              {data.incidents.map((inc, idx) => (
                <View key={idx} style={palette ? [S.eventCard, { borderLeftColor: palette.accent }] : S.eventCard}>
                  <View style={S.eventHeader}>
                    <Text style={S.eventTitle}>{inc.type_incident.nom}</Text>
                    <Text style={S.eventDate}>{fmtDate(inc.date_incident)}</Text>
                  </View>
                  <Text style={S.eventDesc}>{inc.commentaire}</Text>
                  {inc.photos && inc.photos.length > 0 && (
                    <View style={S.eventPhotos}>
                      {inc.photos.map((p, pIdx) => (
                        <Image key={pIdx} src={p.url} style={S.eventPhoto} />
                      ))}
                    </View>
                  )}
                </View>
              ))}
            </View>
          ) : (
            <Text style={{ fontSize: 10, color: C.gray400, fontStyle: "italic" }}>
              Aucun incident déclaré pour ce prestataire.
            </Text>
          )}
        </View>
        <Footer />
      </Page>

      {/* 6. DOMMAGES / CAS MATÉRIELS */}
      <Page size="A4" orientation="landscape" style={S.page}>
        <Header title="DOMMAGES & CAS MATÉRIELS" />
        <View style={S.body}>
          <Text style={sectionTitle}>Suivi des dommages</Text>
          {data.dommages && data.dommages.length > 0 ? (
            <View style={{ gap: 10 }}>
              {data.dommages.map((dmg, idx) => {
                let photos: string[] = [];
                if (dmg.preuve_media) {
                  try {
                    photos = JSON.parse(dmg.preuve_media);
                  } catch {
                    if (dmg.photo_url) photos = [dmg.photo_url];
                  }
                } else if (dmg.photo_url) {
                  photos = [dmg.photo_url];
                }

                return (
                  <View key={idx} style={[S.eventCard, S.eventCardOrange]}>
                    <View style={S.eventHeader}>
                      <Text style={S.eventTitle}>
                        Matériel : {dmg.nom_materiel} ({dmg.etat})
                      </Text>
                      <Text style={S.eventDate}>{fmtDate(dmg.date_creation)}</Text>
                    </View>
                    <Text style={S.eventDesc}>
                      {dmg.description || "Aucune description"}
                      {dmg.campagne ? ` · Campagne : ${dmg.campagne.nom_campagne}` : ""}
                    </Text>
                    <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginTop: 4 }}>
                      <Text style={{ fontSize: 8.5, color: C.red, fontFamily: F.bold }}>
                        Pénalité : {fmtMoney(dmg.montant_penalite)}
                      </Text>
                      <Text style={{ fontSize: 8, color: dmg.penalite_appliquer ? C.green : C.gray400 }}>
                        {dmg.penalite_appliquer ? "Appliquée" : "Non appliquée"}
                      </Text>
                    </View>
                    {photos.length > 0 && (
                      <View style={S.eventPhotos}>
                        {photos.map((url, pIdx) => (
                          <Image key={pIdx} src={url} style={S.eventPhoto} />
                        ))}
                      </View>
                    )}
                  </View>
                );
              })}
            </View>
          ) : (
            <Text style={{ fontSize: 10, color: C.gray400, fontStyle: "italic" }}>
              Aucun dommage ou cas matériel enregistré pour ce prestataire.
            </Text>
          )}
        </View>
        <Footer />
      </Page>

      {/* 7. APPELS & COMMUNICATIONS */}
      <Page size="A4" orientation="landscape" style={S.page}>
        <Header title="APPELS & INTERACTIONS" />
        <View style={S.body}>
          <Text style={sectionTitle}>Historique des appels</Text>
          {data.appels && data.appels.length > 0 ? (
            <View style={S.table}>
              {/* Header */}
              <View style={tableHeader}>
                <Text style={[S.tableHeaderCol, { width: "15%" }]}>Date</Text>
                <Text style={[S.tableHeaderCol, { width: "15%" }]}>Sens</Text>
                <Text style={[S.tableHeaderCol, { width: "25%" }]}>Motif</Text>
                <Text style={[S.tableHeaderCol, { width: "35%" }]}>Commentaire</Text>
                <Text style={[S.tableHeaderCol, { width: "10%" }]}>Durée</Text>
              </View>
              {/* Rows */}
              {data.appels.map((appel, i) => (
                <View key={i} style={i % 2 === 1 ? [S.tableRow, S.tableRowAlt] : S.tableRow}>
                  <Text style={[S.tableCell, { width: "15%" }]}>{fmtDate(appel.date_appel)}</Text>
                  <View style={[{ width: "15%", padding: 6 }]}>
                    <Text
                      style={[
                        S.badge,
                        appel.direction === "ENTRANT"
                          ? { backgroundColor: C.blueLight, color: C.blue }
                          : { backgroundColor: C.amberLight, color: C.amber },
                        { alignSelf: "flex-start" },
                      ]}
                    >
                      {appel.direction === "ENTRANT" ? "Sortant (Reçu)" : "Entrant (Émis)"}
                    </Text>
                  </View>
                  <Text style={[S.tableCell, { width: "25%", fontFamily: F.bold }]}>{appel.motif}</Text>
                  <Text style={[S.tableCell, { width: "35%" }]}>{appel.commentaire ?? "—"}</Text>
                  <Text style={[S.tableCell, { width: "10%" }]}>
                    {appel.duree_minutes ? `${appel.duree_minutes} min` : "—"}
                  </Text>
                </View>
              ))}
            </View>
          ) : (
            <Text style={{ fontSize: 10, color: C.gray400, fontStyle: "italic" }}>
              Aucun appel ou interaction téléphonique enregistré pour ce prestataire.
            </Text>
          )}
        </View>
        <Footer />
      </Page>

      {/* 8. ANNEXES (PHOTOS & DOCUMENTS) */}
      <Page size="A4" orientation="landscape" style={S.page}>
        <Header title="ANNEXES - DOCUMENTS & PHOTOS" />
        <View style={S.body}>
          {data.photos && data.photos.length > 0 && (
            <>
              <Text style={sectionTitle}>Album Photos du Prestataire / Véhicule</Text>
              <View style={S.photoGrid}>
                {data.photos.map((p, i) => (
                  <View key={i} style={S.photoContainer}>
                    <Image src={p.url} style={S.gridPhoto} />
                  </View>
                ))}
              </View>
            </>
          )}

          {data.fichiers && data.fichiers.length > 0 && (
            <>
              <Text style={[...sectionTitle,{ marginTop: data.photos && data.photos.length > 0 ? 10 : 0 }]}>
                Documents Administratifs
              </Text>
              <View style={S.table}>
                <View style={tableHeader}>
                  <Text style={[S.tableHeaderCol, { width: "40%" }]}>Nom du fichier</Text>
                  <Text style={[S.tableHeaderCol, { width: "30%" }]}>Type de document</Text>
                  <Text style={[S.tableHeaderCol, { width: "30%" }]}>Ajouté le</Text>
                </View>
                {data.fichiers.map((f, i) => (
                  <View key={i} style={i % 2 === 1 ? [S.tableRow, S.tableRowAlt] : S.tableRow}>
                    <Text style={[S.tableCell, { width: "40%", fontFamily: F.bold }]}>{f.nom}</Text>
                    <Text style={[S.tableCell, { width: "30%" }]}>{f.type || "Document"}</Text>
                    <Text style={[S.tableCell, { width: "30%" }]}>{fmtDate(f.created_at)}</Text>
                  </View>
                ))}
              </View>
            </>
          )}
        </View>
        <Footer />
      </Page>
    </Document>
  );
}
