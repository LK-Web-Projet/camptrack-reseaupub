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
import { getServiceCoverImage, getServiceLabels, aUneImageDediee } from "@/lib/pdf-service-map";
import {
    FicheSuiviSlides,
    PreuvesPrestatairesSlides,
    fcfa,
    montantPrestataire,
    prestatairesRealises,
    type FicheSuiviData,
} from "@/components/reports/FicheSuiviTerrain";
import { deriveReportPalette } from "@/lib/pdf-color";

// ============================================================
// DESIGN SYSTEM — Refonte moderne et élégante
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
    redDark: "#b00f45",
    redLight: "#f8d7da",
    gold: "#c49a6c",
};

const F = {
    bold: "Helvetica-Bold",
    reg: "Helvetica",
    light: "Helvetica-Light",
    obl: "Helvetica-Oblique",
};

// ============================================================
// STYLES — Design épuré et professionnel
// ============================================================
const S = StyleSheet.create({
    page: {
        fontFamily: F.reg,
        backgroundColor: C.white,
        color: C.ink,
        padding: 0,
        position: "relative",
    },

    // ----- HEADER MINIMALISTE -----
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
        fontSize: 12,
        color: C.gray600,
        textTransform: "uppercase",
        letterSpacing: 1,
    },
    headerLogo: {
        width: 80,
        height: 25,
        objectFit: "contain",
    },

    // ----- FOOTER ÉLÉGANT -----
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

    // ----- BODY -----
    body: {
        flex: 1,
        paddingHorizontal: 40,
        paddingTop: 20,
        paddingBottom: 35,
    },

    // ----- SECTION TITLE -----
    sectionTitle: {
        fontFamily: F.bold,
        fontSize: 18,
        color: C.ink,
        marginBottom: 25,
        textAlign: "left",
        borderBottomWidth: 2,
        borderBottomColor: C.red,
        paddingBottom: 8,
        width: "30%",
    },

    // ----- PAGE DE GARDE ÉPURÉE -----
    coverPage: {
        flex: 1,
        backgroundColor: C.ink,
        position: "relative",
        // overflow: hidden retiré — incompatible avec position:absolute dans react-pdf
    },
    coverBackground: {
        position: "absolute",
        top: 0,
        right: 0,
        bottom: 0,
        width: "50%",
        backgroundColor: C.red,
        opacity: 0.05,
    },
    coverContent: {
        flex: 1,
        padding: 60,
        justifyContent: "space-between",
    },
    coverLogo: {
        width: 120,
        height: 40,
        objectFit: "contain",
        backgroundColor: C.white,
        padding: 10,
        borderRadius: 4,
        marginBottom: 40,
    },
    coverMainTitle: {
        fontFamily: F.bold,
        fontSize: 48,
        color: C.white,
        lineHeight: 1.1,
        marginBottom: 15,
    },
    coverSubTitle: {
        fontSize: 24,
        color: C.gray400,
        marginBottom: 30,
    },
    coverDescription: {
        fontSize: 12,
        color: C.gray400,
        lineHeight: 1.6,
        maxWidth: "60%",
        marginBottom: 40,
    },
    coverMeta: {
        borderTopWidth: 1,
        borderTopColor: C.gray600,
        paddingTop: 20,
        flexDirection: "row",
        gap: 30,
    },
    coverMetaItem: {
        fontSize: 10,
        color: C.gray400,
    },
    coverMetaValue: {
        fontFamily: F.bold,
        color: C.white,
        fontSize: 12,
    },
    coverTricycleImage: {
        position: "absolute",
        bottom: 0,
        right: 0,
        width: "55%",
        height: "100%",
        objectFit: "cover",
        opacity: 0.15,
    },

    // ----- STATISTIQUES TABLEAU -----
    statsTable: {
        marginTop: 20,
        borderWidth: 1,
        borderColor: C.gray200,
        borderRadius: 8,
        overflow: "hidden",
    },
    statsTableRow: {
        flexDirection: "row",
        borderBottomWidth: 1,
        borderBottomColor: C.gray200,
    },
    statsTableHeader: {
        backgroundColor: C.ink,
        padding: 15,
    },
    statsTableHeaderText: {
        fontFamily: F.bold,
        fontSize: 14,
        color: C.white,
        textAlign: "center",
    },
    statsTableCell: {
        flex: 1,
        padding: 20,
        alignItems: "center",
        justifyContent: "center",
        borderRightWidth: 1,
        borderRightColor: C.gray200,
    },
    statsTableCellLast: {
        borderRightWidth: 0,
    },
    statsTableLabel: {
        fontSize: 10,
        color: C.gray400,
        textTransform: "uppercase",
        marginBottom: 8,
    },
    statsTableValue: {
        fontFamily: F.bold,
        fontSize: 32,
        color: C.ink,
    },
    statsTableValueAccent: {
        color: C.red,
    },
    statsTableSubRow: {
        flexDirection: "row",
        backgroundColor: C.offwhite,
    },
    statsTableSubCell: {
        flex: 1,
        padding: 15,
        alignItems: "center",
        borderRightWidth: 1,
        borderRightColor: C.gray200,
    },
    statsTableSubLabel: {
        fontSize: 8,
        color: C.gray400,
        textTransform: "uppercase",
        marginBottom: 4,
    },
    statsTableSubValue: {
        fontFamily: F.bold,
        fontSize: 14,
        color: C.ink,
    },

    // ----- TABLEAU PLAQUES SANS NUMÉROS -----
    tableWrapper: {
        borderWidth: 1,
        borderColor: C.gray200,
        borderRadius: 8,
        overflow: "hidden",
    },
    tableHeader: {
        backgroundColor: C.ink,
        padding: 12,
    },
    tableHeaderText: {
        fontFamily: F.bold,
        fontSize: 12,
        color: C.white,
        textAlign: "center",
    },
    tableRow: {
        flexDirection: "row",
        borderBottomWidth: 1,
        borderBottomColor: C.gray200,
    },
    tableCell: {
        flex: 1,
        padding: 10,
        borderRightWidth: 1,
        borderRightColor: C.gray200,
        alignItems: "center",
        justifyContent: "center",
    },
    tableCellAlt: {
        backgroundColor: C.offwhite,
    },
    tableCellMissing: {
        backgroundColor: C.redLight,
    },
    tableCellIdVerif: {
        backgroundColor: "#fef3e2",
    },
    tableCellText: {
        fontSize: 10,
        fontFamily: F.bold,
        color: C.ink,
    },
    tableCellTextMissing: {
        color: C.red,
    },
    tableCellTextIdVerif: {
        color: C.gold,
    },
    tableNote: {
        marginTop: 15,
        padding: 15,
        backgroundColor: C.offwhite,
        borderRadius: 8,
        fontSize: 10,
        color: C.gray600,
        borderLeftWidth: 3,
        borderLeftColor: C.red,
    },

    // ----- TABLEAU DES PRESTATAIRES (services sans véhicule) -----
    ptHeadRow: {
        flexDirection: "row",
        backgroundColor: C.ink,
        paddingVertical: 9,
        paddingHorizontal: 12,
    },
    ptHeadText: {
        fontFamily: F.bold,
        fontSize: 10,
        color: C.white,
    },
    ptRow: {
        flexDirection: "row",
        paddingVertical: 7,
        paddingHorizontal: 12,
        borderBottomWidth: 1,
        borderBottomColor: C.gray200,
    },
    ptCell: {
        fontSize: 10,
        color: C.ink,
    },
    ptTotalRow: {
        flexDirection: "row",
        backgroundColor: C.ink,
        paddingVertical: 9,
        paddingHorizontal: 12,
    },
    ptColNum: { width: 40 },
    ptColNom: { flex: 1.2 },
    ptColPrenom: { flex: 1.4 },
    ptColMontant: { width: 150, textAlign: "right" },
    ptColPeriodes: { width: 80, textAlign: "center" },
    // Récapitulatif des périodes (rapport global)
    rpColPeriode: { flex: 2.4 },
    rpColDate: { width: 92 },
    rpColJours: { width: 56, textAlign: "center" },
    rpColAgents: { width: 64, textAlign: "center" },

    // ----- PAGE PHOTOS AVEC DÉGRADÉ -----
    photosPage: {
        flex: 1,
        position: "relative",
    },
    photosBackground: {
        position: "absolute",
        top: 0,
        left: 0,
        right: 0,
        bottom: 0,
        backgroundColor: C.red,
        opacity: 0.05,
    },
    photosGradient1: {
        position: "absolute",
        top: -50,
        right: -50,
        width: 300,
        height: 300,
        backgroundColor: C.red,
        opacity: 0.05,
        borderRadius: 150,
    },
    photosGradient2: {
        position: "absolute",
        bottom: -50,
        left: -50,
        width: 300,
        height: 300,
        backgroundColor: C.red,
        opacity: 0.05,
        borderRadius: 150,
    },
    photoPageContent: {
        flex: 1,
        flexDirection: "column",
        alignItems: "center",
        justifyContent: "center",
        paddingHorizontal: 40,
        paddingVertical: 15,
        gap: 12,
    },
    photoImageLarge: {
        width: 600,
        height: 380,
        objectFit: "contain",
        borderRadius: 8,
        borderWidth: 1,
        borderColor: C.gray200,
    },
    photoInfoBlock: {
        flexDirection: "row",
        alignItems: "center",
        gap: 8,
    },
    photoLabel: {
        fontSize: 9,
        color: C.gray400,
        textTransform: "uppercase",
        letterSpacing: 0.5,
    },
    photoPlaque: {
        fontSize: 15,
        fontFamily: F.bold,
        color: C.ink,
    },
    photoBadge: {
        position: "absolute",
        top: 15,
        right: 30,
        backgroundColor: C.ink,
        borderRadius: 4,
        paddingHorizontal: 10,
        paddingVertical: 6,
        flexDirection: "row",
        alignItems: "center",
    },
    photoBadgeAccent: {
        fontFamily: F.bold,
        fontSize: 13,
        color: C.red,
    },
    photoBadgeText: {
        fontFamily: F.bold,
        fontSize: 13,
        color: C.white,
    },

    // ----- PAGE DIVIDER -----
    dividerPage: {
        flex: 1,
        backgroundColor: C.ink,
        justifyContent: "center",
        alignItems: "center",
        padding: 40,
    },
    dividerTitle: {
        fontFamily: F.bold,
        fontSize: 60,
        color: C.white,
        textAlign: "center",
        marginBottom: 20,
    },
    dividerSub: {
        fontSize: 16,
        color: C.gray400,
        textAlign: "center",
        maxWidth: "70%",
    },

    // ----- CONCLUSION ÉLÉGANTE -----
    conclusionPage: {
        flex: 1,
        flexDirection: "row",
    },
    conclusionLeft: {
        flex: 1,
        backgroundColor: C.ink,
        padding: 50,
        justifyContent: "center",
    },
    conclusionRight: {
        width: "35%",
        backgroundColor: C.red,
        padding: 40,
        justifyContent: "center",
    },
    conclusionTitle: {
        fontFamily: F.bold,
        fontSize: 32,
        color: C.white,
        marginBottom: 20,
        lineHeight: 1.2,
    },
    conclusionText: {
        fontSize: 12,
        color: C.gray400,
        lineHeight: 1.6,
        marginBottom: 30,
    },
    contactBlock: {
        marginTop: 20,
    },
    contactItem: {
        marginBottom: 20,
    },
    contactLabel: {
        fontSize: 8,
        color: C.gray400,
        textTransform: "uppercase",
        marginBottom: 4,
    },
    contactValue: {
        fontSize: 14,
        fontFamily: F.bold,
        color: C.white,
    },
});

// ============================================================
// TYPES
// ============================================================
export type ReportData = {
    campagne: {
        id: string;
        nom: string | null;
        description: string | null;
        dateDebut: string | Date | null;
        dateFin: string | Date | null;
        imageCouverture?: string | null;
    };
    serviceNom: string;
    /** Réglage du service. false → fiche de suivi terrain + preuves par prestataire (voir FicheSuiviTerrain). */
    necessiteVehicule?: boolean;
    /** Fiche de suivi terrain, fournie par l'API pour les services sans véhicule. */
    fiche?: FicheSuiviData | null;
    imageCouverture?: string | null;
    kpis: {
        nbPrestatairesCible: number | null;
        totalPrestataires: number;
        dureejours: number | null;
    };
    prestataires: Array<{
        nom?: string | null;
        prenom?: string | null;
        plaque?: string | null;
        idVerification?: string | null;
        paiementFinal?: number | null;
        /** Somme de tous les paiements non annulés de l'affectation. */
        montantAPayer?: number | null;
        statut?: string | null;
        /** Photo finale après affichage (URL, puis data URI une fois préchargée). */
        photo?: string | null;
        /** Rapport global : nombre de périodes effectuées par la personne. */
        nbPeriodes?: number;
    }>;
    /** Rapport global (campagne d'origine + renouvellements) : une entrée par période, dans l'ordre. */
    periodes?: PeriodePdf[];
    global?: { nbRenouvellements: number };
    visualEvidence: Array<{
        url: string;
        caption: string;
        plaque: string | null;
        prestataire: string;
    }>;
};

export type PeriodePdf = {
    id: string;
    nom: string | null;
    libelle: string | null;
    dateDebut: string | Date | null;
    dateFin: string | Date | null;
    dureeJours: number | null;
    nbAgents: number;
    montant: number;
    prestataires: ReportData["prestataires"];
};

const fmt = (d: string | Date | null | undefined) => {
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
        <Text style={S.footerText}>RESEAUPUB · Document confidentiel</Text>
        <Text
            style={S.footerPageNum}
            render={({ pageNumber, totalPages }) => `${pageNumber} / ${totalPages}`}
        />
    </View>
);

// ============================================================
// 1. PAGE DE COUVERTURE (image et texte dynamiques selon le service)
// ============================================================
const CoverSlide = ({
    campagneNom,
    serviceNom,
    coverImageOverride,
    customCoverImage,
    accentColor,
    sansVehicule = false,
    nbRenouvellements,
}: {
    campagneNom: string;
    serviceNom: string;
    coverImageOverride?: string;
    customCoverImage?: string | null;
    accentColor?: string;
    /** Format tableau : pas de photos dans le rapport, ni d'image tricycle par défaut. */
    sansVehicule?: boolean;
    /** Rapport global : nombre de renouvellements réunis avec la campagne initiale. */
    nbRenouvellements?: number;
}) => {
    const labels   = getServiceLabels(serviceNom);
    // Sans véhicule et sans image propre au service, l'image par défaut (un tricycle) serait hors sujet :
    // la page de garde reste alors sur son fond de couleur.
    const coverImg = coverImageOverride || customCoverImage
        || (sansVehicule && !aUneImageDediee(serviceNom) ? null : getServiceCoverImage(serviceNom));
    // Le format tableau n'a pas de photos : pas de mention de « preuves visuelles ».
    const description = nbRenouvellements
        ? `Rapport global : campagne initiale et ${nbRenouvellements} renouvellement${nbRenouvellements > 1 ? "s" : ""}, réunis en un seul document.`
        : sansVehicule
        ? `Synthèse de la campagne : indicateurs de couverture et liste nominative des ${labels.prestataires.toLowerCase()}.`
        : labels.description;
    const palette  = accentColor ? deriveReportPalette(accentColor) : null;
    return (
        <Page size="A4" orientation="landscape" style={S.page}>
            <View style={palette ? [S.coverPage, { backgroundColor: palette.ink }] : S.coverPage}>
                <View style={palette ? [S.coverBackground, { backgroundColor: palette.accent }] : S.coverBackground} />
                {coverImg && <Image src={coverImg} style={S.coverTricycleImage} />}
                <View style={S.coverContent}>
                    <View>
                        <Image src={IMG_LOGO_MIXTE} style={S.coverLogo} />
                    </View>
                    <View>
                        <Text style={S.coverMainTitle}>{nbRenouvellements ? "RAPPORT GLOBAL" : "RAPPORT"} DE{'\n'}CAMPAGNE</Text>
                        <Text style={S.coverSubTitle}>{campagneNom}</Text>
                        <Text style={S.coverDescription}>{description}</Text>
                    </View>
                    <View style={S.coverMeta}>
                        <View>
                            <Text style={S.coverMetaItem}>DATE D&apos;ÉDITION</Text>
                            <Text style={S.coverMetaValue}>
                                {new Date().toLocaleDateString("fr-FR", {
                                    day: "2-digit",
                                    month: "long",
                                    year: "numeric",
                                })}
                            </Text>
                        </View>
                        <View>
                            <Text style={S.coverMetaItem}>RÉFÉRENCE</Text>
                            <Text style={S.coverMetaValue}>CAMP-{campagneNom.slice(0, 4).toUpperCase()}</Text>
                        </View>
                        {serviceNom && (
                            <View>
                                <Text style={S.coverMetaItem}>SERVICE</Text>
                                <Text style={S.coverMetaValue}>{serviceNom.toUpperCase()}</Text>
                            </View>
                        )}
                    </View>
                </View>
            </View>
        </Page>
    );
};

// ============================================================
// 2. STATISTIQUES (transformées en tableau)
// ============================================================
const StatsSlide = ({ data, accentColor }: { data: ReportData; accentColor?: string }) => {
    const palette = accentColor ? deriveReportPalette(accentColor) : null;
    // Format tableau : même décompte que le tableau des prestataires (affectations annulées exclues),
    // pour que le client ne lise pas deux chiffres différents.
    const deployes = data.necessiteVehicule === false
        ? data.prestataires.filter((p) => p.statut !== "ANNULE").length
        : data.kpis.totalPrestataires;
    const tauxCouverture = ((deployes / (data.kpis.nbPrestatairesCible || 1)) * 100).toFixed(0);
    const labels = getServiceLabels(data.serviceNom);
    const e = labels.feminin ? "e" : "";

    return (
        <Page size="A4" orientation="landscape" style={S.page}>
            <Header title="INDICATEURS CLÉS" />
            <View style={S.body}>
                <View style={S.statsTable}>
                    {/* En-tête du tableau */}
                    <View style={palette ? [S.statsTableHeader, { backgroundColor: palette.ink }] : S.statsTableHeader}>
                        <Text style={S.statsTableHeaderText}>SYNTHÈSE DE LA CAMPAGNE</Text>
                    </View>

                    {/* Première ligne - Objectifs */}
                    <View style={S.statsTableRow}>
                        <View style={S.statsTableCell}>
                            <Text style={S.statsTableLabel}>{labels.prestataires} prévu{e}s</Text>
                            <Text style={S.statsTableValue}>{data.kpis.nbPrestatairesCible ?? "—"}</Text>
                        </View>
                        <View style={S.statsTableCell}>
                            <Text style={S.statsTableLabel}>{labels.prestataires} déployé{e}s</Text>
                            <Text style={accentColor ? [S.statsTableValue, S.statsTableValueAccent, { color: accentColor }] : [S.statsTableValue, S.statsTableValueAccent]}>{deployes}</Text>
                        </View>
                        <View style={[S.statsTableCell, S.statsTableCellLast]}>
                            <Text style={S.statsTableLabel}>Taux de couverture</Text>
                            <Text style={S.statsTableValue}>{tauxCouverture}%</Text>
                        </View>
                    </View>
                    
                    {/* Deuxième ligne - Dates */}
                    <View style={[S.statsTableRow, S.statsTableSubRow]}>
                        <View style={S.statsTableSubCell}>
                            <Text style={S.statsTableSubLabel}>Démarrage</Text>
                            <Text style={S.statsTableSubValue}>{fmt(data.campagne.dateDebut)}</Text>
                        </View>
                        <View style={S.statsTableSubCell}>
                            <Text style={S.statsTableSubLabel}>Durée</Text>
                            <Text style={S.statsTableSubValue}>{data.kpis.dureejours ?? "—"} jours</Text>
                        </View>
                        <View style={[S.statsTableSubCell, S.statsTableCellLast]}>
                            <Text style={S.statsTableSubLabel}>Clôture</Text>
                            <Text style={S.statsTableSubValue}>{fmt(data.campagne.dateFin)}</Text>
                        </View>
                    </View>
                </View>
            </View>
            <Footer />
        </Page>
    );
};

// ============================================================
// 3. RÉCAPITULATIF DES PLAQUES (sans numéros, plaques vides à la fin)
// ============================================================
const RecapPlaquesSlide = ({
    prestataires,
    serviceNom,
    accentColor,
}: {
    prestataires: ReportData["prestataires"];
    serviceNom: string;
    accentColor?: string;
}) => {
    const labels = getServiceLabels(serviceNom);
    const palette = accentColor ? deriveReportPalette(accentColor) : null;
    // Séparer les prestataires avec et sans plaque
    const avecPlaque = prestataires.filter(p => p.plaque && p.plaque.trim() !== "");
    const sansPlaque = prestataires.filter(p => !p.plaque || p.plaque.trim() === "");
    const avecIdVerif = sansPlaque.filter(p => p.idVerification && p.idVerification.trim() !== "");
    const sansTout = sansPlaque.filter(p => !p.idVerification || p.idVerification.trim() === "");

    // Ordre : plaque → id_verification → sans identification
    const prestatairesTries = [...avecPlaque, ...avecIdVerif, ...sansTout];
    
    const MAX_ROWS = 12;
    const CELLS_PER_PAGE = 6 * MAX_ROWS;
    const pages: ReportData["prestataires"][] = [];
    
    for (let i = 0; i < prestatairesTries.length; i += CELLS_PER_PAGE) {
        pages.push(prestatairesTries.slice(i, i + CELLS_PER_PAGE));
    }
    if (pages.length === 0) pages.push([]);

    return (
        <>
            {pages.map((pageData, pageIdx) => {
                const rows: ReportData["prestataires"][] = [];
                for (let i = 0; i < pageData.length; i += 6) {
                    rows.push(pageData.slice(i, i + 6));
                }

                return (
                    <Page key={pageIdx} size="A4" orientation="landscape" style={S.page}>
                        <Header title="NUMÉROS MATRICULES" />
                        <View style={S.body}>
                            <View style={S.tableWrapper}>
                                <View style={palette ? [S.tableHeader, { backgroundColor: palette.ink }] : S.tableHeader}>
                                    <Text style={S.tableHeaderText}>Liste des plaques d&apos;immatriculation</Text>
                                </View>
                                {rows.map((row, rIdx) => (
                                    <View key={rIdx} style={S.tableRow}>
                                        {row.map((p, cIdx) => {
                                            const hasPlaque = p.plaque && p.plaque.trim().length > 0;
                                            const hasIdVerif = !hasPlaque && !!p.idVerification?.trim();
                                            const isMissing = !hasPlaque && !hasIdVerif;
                                            const isAlt = rIdx % 2 === 1;
                                            return (
                                                <View
                                                    key={cIdx}
                                                    style={[
                                                        S.tableCell,
                                                        isAlt ? S.tableCellAlt : {},
                                                        isMissing ? S.tableCellMissing : {},
                                                        hasIdVerif ? S.tableCellIdVerif : {},
                                                    ]}
                                                >
                                                    <Text
                                                        style={[
                                                            S.tableCellText,
                                                            isMissing ? S.tableCellTextMissing : {},
                                                            hasIdVerif ? S.tableCellTextIdVerif : {},
                                                        ]}
                                                    >
                                                        {hasPlaque ? p.plaque : hasIdVerif ? p.idVerification! : "Non renseigné"}
                                                    </Text>
                                                </View>
                                            );
                                        })}
                                        {Array.from({ length: 6 - row.length }).map((_, i) => (
                                            <View
                                                key={`empty-${i}`}
                                                style={[S.tableCell, rIdx % 2 === 1 ? S.tableCellAlt : {}]}
                                            />
                                        ))}
                                    </View>
                                ))}
                            </View>
                            {pageIdx === pages.length - 1 && (
                                <View style={accentColor ? [S.tableNote, { borderLeftColor: accentColor }] : S.tableNote}>
                                    <Text>
                                        <Text style={{ fontFamily: F.bold }}>RÉSUMÉ : </Text>
                                        {prestataires.length} {labels.prestataires.toLowerCase()} déployés au total.
                                        {avecIdVerif.length > 0 && ` ${avecIdVerif.length} identifié(s) par numéro de vérification uniquement (fond doré).`}
                                        {sansTout.length > 0
                                            ? ` ${sansTout.length} sans identification (affichés en rouge).`
                                            : sansTout.length === 0 && avecIdVerif.length === 0
                                            ? " Toutes les plaques sont correctement renseignées."
                                            : ""}
                                    </Text>
                                </View>
                            )}
                        </View>
                        <Footer />
                    </Page>
                );
            })}
        </>
    );
};

// ============================================================
// 3 bis. TABLEAU DES PRESTATAIRES (services sans véhicule : vélos, moving board, hôtesses…)
// Remplace la liste des immatriculations et l'album photo.
// ============================================================
const LIGNES_PAR_PAGE = 14;

const PrestatairesTableSlide = ({
    prestataires,
    serviceNom,
    accentColor,
}: {
    prestataires: ReportData["prestataires"];
    serviceNom: string;
    accentColor?: string;
}) => {
    const labels = getServiceLabels(serviceNom);
    const palette = accentColor ? deriveReportPalette(accentColor) : null;
    // Une affectation annulée n'a pas été réalisée : elle ne figure pas dans le rapport client.
    const tries = prestatairesRealises(prestataires);
    const montant = montantPrestataire;
    const total = tries.reduce((s, p) => s + montant(p), 0);
    const pages: ReportData["prestataires"][] = [];
    for (let i = 0; i < tries.length; i += LIGNES_PAR_PAGE) pages.push(tries.slice(i, i + LIGNES_PAR_PAGE));
    if (pages.length === 0) pages.push([]);

    const enTete = palette ? [S.ptHeadRow, { backgroundColor: palette.ink }] : S.ptHeadRow;
    // Rapport global : une ligne par personne, avec le nombre de périodes effectuées
    const avecPeriodes = tries.some((p) => p.nbPeriodes != null);

    return (
        <>
            {pages.map((lignes, pageIdx) => (
                <Page key={pageIdx} size="A4" orientation="landscape" style={S.page}>
                    <Header title={`RÉCAPITULATIF DES MONTANTS — ${labels.prestataires.toUpperCase()}`} />
                    <View style={S.body}>
                        <View style={S.tableWrapper}>
                            <View style={enTete}>
                                <Text style={[S.ptHeadText, S.ptColNum]}>N°</Text>
                                <Text style={[S.ptHeadText, S.ptColNom]}>Nom</Text>
                                <Text style={[S.ptHeadText, S.ptColPrenom]}>Prénom</Text>
                                {avecPeriodes && <Text style={[S.ptHeadText, S.ptColPeriodes]}>Périodes</Text>}
                                <Text style={[S.ptHeadText, S.ptColMontant]}>Montant à payer</Text>
                            </View>
                            {lignes.map((p, i) => {
                                const numero = pageIdx * LIGNES_PAR_PAGE + i + 1;
                                return (
                                    <View key={i} style={i % 2 === 1 ? [S.ptRow, S.tableCellAlt] : S.ptRow}>
                                        <Text style={[S.ptCell, S.ptColNum]}>{numero}</Text>
                                        <Text style={[S.ptCell, S.ptColNom, { fontFamily: F.bold }]}>{p.nom || "—"}</Text>
                                        <Text style={[S.ptCell, S.ptColPrenom]}>{p.prenom || "—"}</Text>
                                        {avecPeriodes && <Text style={[S.ptCell, S.ptColPeriodes]}>{p.nbPeriodes ?? 1}</Text>}
                                        <Text style={[S.ptCell, S.ptColMontant, { fontFamily: F.bold }]}>{fcfa(montant(p))}</Text>
                                    </View>
                                );
                            })}
                            {lignes.length === 0 && (
                                <View style={S.ptRow}>
                                    <Text style={[S.ptCell, { flex: 1, textAlign: "center", color: C.gray600 }]}>
                                        Aucun prestataire affecté à cette campagne.
                                    </Text>
                                </View>
                            )}
                            {pageIdx === pages.length - 1 && tries.length > 0 && (
                                <View style={palette ? [S.ptTotalRow, { backgroundColor: palette.ink }] : S.ptTotalRow}>
                                    <Text style={[S.ptHeadText, { flex: 1 }]}>
                                        TOTAL — {tries.length} {labels.prestataires.toLowerCase()}
                                    </Text>
                                    <Text style={[S.ptHeadText, S.ptColMontant]}>{fcfa(total)}</Text>
                                </View>
                            )}
                        </View>
                    </View>
                    <Footer />
                </Page>
            ))}
        </>
    );
};

// ============================================================
// 3 bis. RÉCAPITULATIF DES PÉRIODES (rapport global)
// ============================================================
const RecapPeriodesSlide = ({
    periodes,
    serviceNom,
    accentColor,
}: {
    periodes: PeriodePdf[];
    serviceNom: string;
    accentColor?: string;
}) => {
    const labels = getServiceLabels(serviceNom);
    const palette = accentColor ? deriveReportPalette(accentColor) : null;
    const enTete = palette ? [S.ptHeadRow, { backgroundColor: palette.ink }] : S.ptHeadRow;
    const totalJours = periodes.reduce((s, p) => s + (p.dureeJours ?? 0), 0);
    const totalMontant = periodes.reduce((s, p) => s + p.montant, 0);
    const pages: PeriodePdf[][] = [];
    for (let i = 0; i < periodes.length; i += LIGNES_PAR_PAGE) pages.push(periodes.slice(i, i + LIGNES_PAR_PAGE));

    return (
        <>
            {pages.map((lignes, pageIdx) => (
                <Page key={pageIdx} size="A4" orientation="landscape" style={S.page}>
                    <Header title="RÉCAPITULATIF DES PÉRIODES" />
                    <View style={S.body}>
                        <View style={S.tableWrapper}>
                            <View style={enTete}>
                                <Text style={[S.ptHeadText, S.ptColNum]}>N°</Text>
                                <Text style={[S.ptHeadText, S.rpColPeriode]}>Période</Text>
                                <Text style={[S.ptHeadText, S.rpColDate]}>Du</Text>
                                <Text style={[S.ptHeadText, S.rpColDate]}>Au</Text>
                                <Text style={[S.ptHeadText, S.rpColJours]}>Jours</Text>
                                <Text style={[S.ptHeadText, S.rpColAgents]}>{labels.prestataires}</Text>
                                <Text style={[S.ptHeadText, S.ptColMontant]}>Montant</Text>
                            </View>
                            {lignes.map((p, i) => (
                                <View key={p.id} style={i % 2 === 1 ? [S.ptRow, S.tableCellAlt] : S.ptRow}>
                                    <Text style={[S.ptCell, S.ptColNum]}>{pageIdx * LIGNES_PAR_PAGE + i + 1}</Text>
                                    <Text style={[S.ptCell, S.rpColPeriode, { fontFamily: F.bold }]}>{p.libelle || p.nom || "—"}</Text>
                                    <Text style={[S.ptCell, S.rpColDate]}>{fmt(p.dateDebut)}</Text>
                                    <Text style={[S.ptCell, S.rpColDate]}>{fmt(p.dateFin)}</Text>
                                    <Text style={[S.ptCell, S.rpColJours]}>{p.dureeJours ?? "—"}</Text>
                                    <Text style={[S.ptCell, S.rpColAgents]}>{p.nbAgents}</Text>
                                    <Text style={[S.ptCell, S.ptColMontant, { fontFamily: F.bold }]}>{fcfa(p.montant)}</Text>
                                </View>
                            ))}
                            {pageIdx === pages.length - 1 && (
                                <View style={palette ? [S.ptTotalRow, { backgroundColor: palette.ink }] : S.ptTotalRow}>
                                    <Text style={[S.ptHeadText, { flex: 1 }]}>
                                        TOTAL — {periodes.length} périodes · {totalJours} jours
                                    </Text>
                                    <Text style={[S.ptHeadText, S.ptColMontant]}>{fcfa(totalMontant)}</Text>
                                </View>
                            )}
                        </View>
                    </View>
                    <Footer />
                </Page>
            ))}
        </>
    );
};

// ============================================================
// 4. INTERCALAIRE PHOTOS (élégant)
// ============================================================
const AlbumDividerSlide = ({ accentColor }: { accentColor?: string }) => (
    <Page size="A4" orientation="landscape" style={S.page}>
        <View style={accentColor ? [S.dividerPage, { backgroundColor: deriveReportPalette(accentColor).ink }] : S.dividerPage}>
            <Text style={S.dividerTitle}>PREUVES{'\n'}VISUELLES</Text>
            <Text style={S.dividerSub}>
                Documentation photographique du déploiement terrain
            </Text>
        </View>
    </Page>
);

// ============================================================
// 5. ALBUM PHOTO - DÉGRADÉ + IMAGE ET TEXTE SUR LA MÊME LIGNE
// ============================================================
const VisualEvidenceSlide = ({
    visualEvidence,
    accentColor,
}: {
    visualEvidence: ReportData["visualEvidence"];
    accentColor?: string;
}) => {
    if (visualEvidence.length === 0) return null;

    const palette = accentColor ? deriveReportPalette(accentColor) : null;
    const total = visualEvidence.length;
    return (
        <>
            {visualEvidence.map((evidence, pageIdx) => (
                <Page key={pageIdx} size="A4" orientation="landscape" style={S.page}>
                    <Header title="PREUVES PHOTOS" />
                    <View style={S.photosPage}>
                        <View style={palette ? [S.photosBackground, { backgroundColor: palette.accent }] : S.photosBackground} />
                        <View style={palette ? [S.photosGradient1, { backgroundColor: palette.accent }] : S.photosGradient1} />
                        <View style={palette ? [S.photosGradient2, { backgroundColor: palette.accent }] : S.photosGradient2} />
                        <View style={palette ? [S.photoBadge, { backgroundColor: palette.ink }] : S.photoBadge}>
                            <Text style={palette ? [S.photoBadgeAccent, { color: palette.accent }] : S.photoBadgeAccent}>
                                {String(pageIdx + 1).padStart(2, "0")}
                            </Text>
                            <Text style={S.photoBadgeText}>
                                {" / " + String(total).padStart(2, "0")}
                            </Text>
                        </View>
                        <View style={S.photoPageContent}>
                            <Image src={evidence.url} style={S.photoImageLarge} />
                            <View style={S.photoInfoBlock}>
                                <Text style={S.photoLabel}>N° IMMATRICULATION —</Text>
                                <Text style={S.photoPlaque}>
                                    {evidence.plaque || "Non renseigné"}
                                </Text>
                            </View>
                        </View>
                    </View>
                    <Footer />
                </Page>
            ))}
        </>
    );
};

// ============================================================
// 6. CONCLUSION (redesign élégant)
// ============================================================
const ConclusionSlide = ({ accentColor }: { accentColor?: string }) => {
    const palette = accentColor ? deriveReportPalette(accentColor) : null;
    return (
    <Page size="A4" orientation="landscape" style={S.page}>
        <View style={S.conclusionPage}>
            <View style={palette ? [S.conclusionLeft, { backgroundColor: palette.ink }] : S.conclusionLeft}>
                <Text style={S.conclusionTitle}>
                    MERCI POUR{'\n'}VOTRE CONFIANCE
                </Text>
                <Text style={S.conclusionText}>
                    Cette campagne illustre notre engagement à fournir des solutions
                    publicitaires visibles et efficaces. Nos équipes restent à votre
                    disposition pour vos prochains déploiements.
                </Text>
                <Image src={IMG_LOGO_MIXTE} style={{ width: 100, height: 30, objectFit: "contain" }} />
            </View>
            <View style={palette ? [S.conclusionRight, { backgroundColor: palette.accent }] : S.conclusionRight}>
                <View style={S.contactBlock}>
                    <View style={S.contactItem}>
                        <Text style={S.contactLabel}>TÉLÉPHONE</Text>
                        <Text style={S.contactValue}>+229 01 69 81 30 30</Text>
                    </View>
                    <View style={S.contactItem}>
                        <Text style={S.contactLabel}>EMAIL</Text>
                        <Text style={S.contactValue}>info@reseaupub.com</Text>
                    </View>
                    <View style={S.contactItem}>
                        <Text style={S.contactLabel}>SITE WEB</Text>
                        <Text style={S.contactValue}>www.reseaupub.com</Text>
                    </View>
                </View>
            </View>
        </View>
    </Page>
    );
};

// ============================================================
// COMPOSANT PRINCIPAL
// ============================================================
export interface CampaignReportProps {
    data: ReportData;
    /** Image de couverture téléversée pour cette génération uniquement (non persistée). */
    coverImageOverride?: string;
    /** Couleur d'accent choisie pour cette génération uniquement (non persistée). */
    accentColor?: string;
}

export default function CampaignReport({ data, coverImageOverride, accentColor }: CampaignReportProps) {
    const ranked = data.visualEvidence.map((ve) => {
        const prest = data.prestataires.find(
            (p) => `${p.prenom} ${p.nom}`.trim() === ve.prestataire
        );
        const plaque = ve.plaque || prest?.plaque || null;
        const rank = plaque ? 0 : prest?.idVerification?.trim() ? 1 : 2;
        return { ve: { ...ve, plaque }, rank };
    });
    ranked.sort((a, b) => a.rank - b.rank);
    const enhancedVisualEvidence = ranked.map(({ ve }) => ve);

    return (
        <Document title={`RAPPORT_CAMPAGNE_${data.campagne.nom ?? ""}`} author="RESEAUPUB">
            <CoverSlide
                campagneNom={data.campagne.nom ?? ""}
                serviceNom={data.serviceNom ?? ""}
                coverImageOverride={coverImageOverride}
                customCoverImage={data.imageCouverture || data.campagne.imageCouverture}
                accentColor={accentColor}
                sansVehicule={data.necessiteVehicule === false}
                nbRenouvellements={data.global?.nbRenouvellements}
            />
            {data.necessiteVehicule === false ? (
                <>
                    {/* Sans véhicule : fiche de suivi terrain, preuves par prestataire, récapitulatif des montants */}
                    {data.fiche && (
                        <FicheSuiviSlides
                            fiche={data.fiche}
                            campagneNom={data.campagne.nom ?? ""}
                            serviceNom={data.serviceNom ?? ""}
                            dateDebut={data.campagne.dateDebut}
                            dateFin={data.campagne.dateFin}
                            accentColor={accentColor}
                        />
                    )}
                    {data.periodes?.length ? (
                        <>
                            {/* Rapport global : récapitulatif, puis les preuves période par période */}
                            <RecapPeriodesSlide periodes={data.periodes} serviceNom={data.serviceNom ?? ""} accentColor={accentColor} />
                            {data.periodes.map((periode) => (
                                <PreuvesPrestatairesSlides
                                    key={periode.id}
                                    prestataires={periode.prestataires}
                                    libelle={getServiceLabels(data.serviceNom ?? "").prestataires}
                                    periode={periode.libelle ?? periode.nom ?? undefined}
                                    accentColor={accentColor}
                                />
                            ))}
                        </>
                    ) : (
                        <PreuvesPrestatairesSlides
                            prestataires={data.prestataires}
                            libelle={getServiceLabels(data.serviceNom ?? "").prestataires}
                            accentColor={accentColor}
                        />
                    )}
                    <PrestatairesTableSlide prestataires={data.prestataires} serviceNom={data.serviceNom ?? ""} accentColor={accentColor} />
                </>
            ) : (
                <>
                    <StatsSlide data={data} accentColor={accentColor} />
                    <RecapPlaquesSlide prestataires={data.prestataires} serviceNom={data.serviceNom ?? ""} accentColor={accentColor} />
                    <AlbumDividerSlide accentColor={accentColor} />
                    <VisualEvidenceSlide visualEvidence={enhancedVisualEvidence} accentColor={accentColor} />
                </>
            )}
            <ConclusionSlide accentColor={accentColor} />
        </Document>
    );
}