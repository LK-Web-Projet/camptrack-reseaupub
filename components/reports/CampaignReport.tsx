"use client";

import {
    Document,
    Page,
    Text,
    View,
    StyleSheet,
    Image,
    Svg,
    Defs,
    LinearGradient as SvgGradient,
    Stop as SvgStop,
    Rect as SvgRect,
} from "@react-pdf/renderer";
import { IMG_LOGO_MIXTE, IMG_TRICYCLES } from "@/lib/pdf-assets";

// Dimensions A4 paysage en points
const PW = 842;
const PH = 595;

// ── PALETTE ──────────────────────────────────────────────────────────
const C = {
    black:    "#0D0D0D",
    charcoal: "#1C1C1C",
    red:      "#E8173A",
    redDeep:  "#A50F27",
    white:    "#FFFFFF",
    cream:    "#FAFAF5",
    warm:     "#F2EFE9",
    border:   "#E0DDD6",
    gray:     "#888888",
    darkGray: "#3D3D3D",
    // plaques
    plateBg:  "#FEFCE8",
    plateBd:  "#C9A800",
    missBg:   "#FEF2F2",
    missBd:   "#E8173A",
};

const F = {
    bold: "Helvetica-Bold",
    reg:  "Helvetica",
    obl:  "Helvetica-Oblique",
};

const YEAR = new Date().getFullYear();

// ── FOND DÉGRADÉ SVG ─────────────────────────────────────────────────
const GradBg = ({ id, c1, c2, x2 = "0", y2 = "1" }: {
    id: string; c1: string; c2: string; x2?: string; y2?: string;
}) => (
    <Svg style={{ position: "absolute", top: 0, left: 0 }} width={PW} height={PH}>
        <Defs>
            <SvgGradient id={id} x1="0" y1="0" x2={x2} y2={y2}>
                <SvgStop offset="0%"   stopColor={c1} stopOpacity={1} />
                <SvgStop offset="100%" stopColor={c2} stopOpacity={1} />
            </SvgGradient>
        </Defs>
        <SvgRect x={0} y={0} width={PW} height={PH} fill={`url(#${id})`} />
    </Svg>
);

// ── STYLES ───────────────────────────────────────────────────────────
const S = StyleSheet.create({

    page: {
        fontFamily: F.reg,
        backgroundColor: C.cream,
        color: C.black,
        padding: 0,
        position: "relative",
    },

    // ── HEADER CONTENU ───────────────────────────────────────────────
    hdr: {
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "space-between",
        paddingHorizontal: 36,
        paddingVertical: 9,
        backgroundColor: C.white,
        borderBottomWidth: 2,
        borderBottomColor: C.red,
    },
    hdrTitle: {
        fontSize: 8,
        fontFamily: F.bold,
        color: C.gray,
        textTransform: "uppercase",
        letterSpacing: 2.5,
    },
    hdrLogo: {
        width: 66,
        height: 19,
        objectFit: "contain",
    },

    // ── FOOTER ───────────────────────────────────────────────────────
    ftr: {
        position: "absolute",
        bottom: 0,
        left: 0,
        right: 0,
        height: 22,
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "space-between",
        paddingHorizontal: 36,
        borderTopWidth: 1,
        borderTopColor: C.border,
        backgroundColor: C.white,
    },
    ftrLabel: { fontSize: 6.5, color: C.gray, letterSpacing: 0.5 },
    ftrPage:  { fontSize: 6.5, fontFamily: F.bold, color: C.darkGray },

    // ── BODY ─────────────────────────────────────────────────────────
    body: {
        flex: 1,
        paddingHorizontal: 36,
        paddingTop: 14,
        paddingBottom: 28,
    },

    // ══════════════════════════════════════════════════════════════════
    // 1. COUVERTURE
    // ══════════════════════════════════════════════════════════════════

    // Image tricycle côté droit
    covImg: {
        position: "absolute",
        top: 0,
        right: 0,
        width: 500,
        height: PH,
        objectFit: "cover",
        opacity: 0.35,
    },
    // Ligne rouge verticale accent
    covStripe: {
        position: "absolute",
        left: 52,
        top: 0,
        bottom: 55,
        width: 4,
        backgroundColor: C.red,
    },
    // Conteneur gauche du texte principal
    covContent: {
        position: "absolute",
        top: 0,
        left: 72,
        right: 260,
        bottom: 55,
        paddingTop: 36,
        paddingBottom: 24,
        justifyContent: "space-between",
    },
    covLogo: {
        width: 92,
        height: 28,
        objectFit: "contain",
        backgroundColor: C.white,
        paddingHorizontal: 8,
        paddingVertical: 5,
        borderRadius: 3,
    },
    covLabel: {
        fontFamily: F.bold,
        fontSize: 7,
        color: C.red,
        letterSpacing: 4,
        textTransform: "uppercase",
        marginBottom: 10,
    },
    covTitle: {
        fontFamily: F.bold,
        fontSize: 36,
        color: C.white,
        lineHeight: 1.1,
        marginBottom: 10,
    },
    covCampaign: {
        fontSize: 15,
        color: "rgba(255,255,255,0.55)",
        marginBottom: 14,
    },
    covDateLine: {
        width: 36,
        height: 2,
        backgroundColor: C.red,
        marginBottom: 10,
    },
    covDate: {
        fontSize: 9,
        color: "rgba(255,255,255,0.45)",
    },
    // Barre rouge bas de couverture
    covBar: {
        position: "absolute",
        bottom: 0,
        left: 0,
        right: 0,
        height: 55,
        backgroundColor: C.red,
        flexDirection: "row",
        alignItems: "center",
        paddingHorizontal: 52,
    },
    covBarSep: {
        width: 1,
        height: 28,
        backgroundColor: "rgba(255,255,255,0.25)",
        marginHorizontal: 28,
    },
    covBarItem: {},
    covBarLbl: {
        fontSize: 6.5,
        color: "rgba(255,255,255,0.6)",
        textTransform: "uppercase",
        letterSpacing: 1.2,
        marginBottom: 2,
    },
    covBarVal: {
        fontFamily: F.bold,
        fontSize: 18,
        color: C.white,
    },
    covBarValSm: {
        fontFamily: F.bold,
        fontSize: 13,
        color: C.white,
    },
    covBarSpacer: {
        flex: 1,
    },
    covEdition: {
        alignItems: "flex-end",
    },

    // ══════════════════════════════════════════════════════════════════
    // 2. STATISTIQUES — grands chiffres séparés par des lignes verticales
    // ══════════════════════════════════════════════════════════════════

    statsWrap: {
        flex: 1,
        flexDirection: "row",
        borderWidth: 1,
        borderColor: C.border,
        borderRadius: 4,
        overflow: "hidden",
        marginBottom: 10,
        backgroundColor: C.white,
    },
    statCol: {
        flex: 1,
        paddingVertical: 14,
        paddingHorizontal: 20,
        borderRightWidth: 1,
        borderRightColor: C.border,
        justifyContent: "center",
    },
    statColLast: {
        borderRightWidth: 0,
    },
    statColHighlight: {
        backgroundColor: "#FFF5F6",
    },
    statNum: {
        fontFamily: F.bold,
        fontSize: 42,
        color: C.black,
        lineHeight: 1,
        marginBottom: 5,
    },
    statNumRed: {
        color: C.red,
    },
    statLabel: {
        fontFamily: F.bold,
        fontSize: 8.5,
        color: C.darkGray,
        textTransform: "uppercase",
        letterSpacing: 2,
        marginBottom: 4,
    },
    statSub: {
        fontSize: 8,
        color: C.gray,
    },

    datesRow: {
        flexDirection: "row",
        borderWidth: 1,
        borderColor: C.border,
        borderRadius: 4,
        overflow: "hidden",
        backgroundColor: C.white,
    },
    dateCell: {
        flex: 1,
        padding: 13,
        borderRightWidth: 1,
        borderRightColor: C.border,
    },
    dateCellLast: { borderRightWidth: 0 },
    dateCellMid:  { backgroundColor: C.warm },
    dateLbl: {
        fontSize: 7,
        color: C.gray,
        textTransform: "uppercase",
        letterSpacing: 1.2,
        marginBottom: 4,
    },
    dateVal: {
        fontFamily: F.bold,
        fontSize: 16,
        color: C.black,
    },

    // ══════════════════════════════════════════════════════════════════
    // 3. PLAQUES — style badge immatriculation
    // ══════════════════════════════════════════════════════════════════

    plaquesGrid: {
        flexDirection: "row",
        flexWrap: "wrap",
    },
    plaqueBadge: {
        width: 118,
        height: 36,
        marginRight: 8,
        marginBottom: 8,
        backgroundColor: C.plateBg,
        borderWidth: 2,
        borderColor: C.plateBd,
        borderRadius: 3,
        alignItems: "center",
        justifyContent: "center",
    },
    plaqueBadgeMissing: {
        backgroundColor: C.missBg,
        borderColor: C.missBd,
        borderStyle: "dashed",
    },
    plaqueText: {
        fontFamily: F.bold,
        fontSize: 11,
        color: C.black,
        letterSpacing: 2,
        textTransform: "uppercase",
    },
    plaqueTextMissing: {
        fontFamily: F.obl,
        fontSize: 9,
        color: C.red,
        letterSpacing: 0,
    },
    plaquesNote: {
        marginTop: 10,
        padding: 9,
        backgroundColor: C.white,
        borderRadius: 3,
        borderLeftWidth: 2.5,
        borderLeftColor: C.red,
    },
    plaquesNoteTxt: {
        fontSize: 8,
        color: C.darkGray,
    },
    plaquesNoteBold: {
        fontFamily: F.bold,
        color: C.black,
    },

    // ══════════════════════════════════════════════════════════════════
    // 4. INTERCALAIRE PHOTOS
    // ══════════════════════════════════════════════════════════════════

    divRow: {
        flex: 1,
        flexDirection: "row",
        position: "relative",
    },
    divLeft: {
        width: 8,
        backgroundColor: C.red,
    },
    divMain: {
        flex: 1,
        padding: 44,
        justifyContent: "center",
    },
    divChapter: {
        fontFamily: F.bold,
        fontSize: 7.5,
        color: C.red,
        letterSpacing: 4.5,
        textTransform: "uppercase",
        marginBottom: 14,
    },
    divTitle: {
        fontFamily: F.bold,
        fontSize: 46,
        color: C.white,
        lineHeight: 1.0,
        marginBottom: 14,
    },
    divLine: {
        width: 40,
        height: 2,
        backgroundColor: C.red,
        marginBottom: 14,
    },
    divSub: {
        fontSize: 11,
        color: "rgba(255,255,255,0.5)",
        lineHeight: 1.5,
    },
    divRight: {
        width: 180,
        borderLeftWidth: 1,
        borderLeftColor: "rgba(255,255,255,0.06)",
        justifyContent: "center",
        alignItems: "center",
    },
    divBigNum: {
        fontFamily: F.bold,
        fontSize: 72,
        color: "rgba(255,255,255,0.06)",
        lineHeight: 1,
        textAlign: "center",
    },
    divBigLbl: {
        fontFamily: F.bold,
        fontSize: 8,
        color: "rgba(255,255,255,0.22)",
        letterSpacing: 4,
        textTransform: "uppercase",
        textAlign: "center",
        marginTop: 4,
    },

    // ══════════════════════════════════════════════════════════════════
    // 5. PHOTOS — 2 par page, images quasi pleine hauteur
    // ══════════════════════════════════════════════════════════════════

    photosWrap: {
        flex: 1,
        flexDirection: "row",
        padding: 10,
        paddingBottom: 26,
    },
    photoCard: {
        flex: 1,
        marginRight: 8,
        borderRadius: 4,
        overflow: "hidden",
        backgroundColor: C.white,
        borderWidth: 1,
        borderColor: C.border,
        flexDirection: "column",
    },
    photoCardLast: { marginRight: 0 },
    photoImg: {
        width: "100%",
        height: 290,
        objectFit: "cover",
    },
    photoFoot: {
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "space-between",
        paddingHorizontal: 14,
        paddingVertical: 12,
        borderTopWidth: 1,
        borderTopColor: C.border,
        backgroundColor: C.white,
        flex: 1,
    },
    photoPlaqueLbl: {
        fontSize: 6.5,
        color: C.gray,
        textTransform: "uppercase",
        letterSpacing: 1.5,
        marginBottom: 2,
    },
    photoPlaqueVal: {
        fontFamily: F.bold,
        fontSize: 15,
        color: C.black,
    },
    photoPlaqueValMissing: {
        fontFamily: F.obl,
        fontSize: 11,
        color: C.red,
    },
    photoBadge: {
        backgroundColor: C.red,
        paddingHorizontal: 7,
        paddingVertical: 3,
        borderRadius: 2,
    },
    photoBadgeTxt: {
        fontFamily: F.bold,
        fontSize: 6.5,
        color: C.white,
        letterSpacing: 1,
        textTransform: "uppercase",
    },
    photoBadgeGray: {
        backgroundColor: C.border,
    },
    photoBadgeGrayTxt: {
        color: C.gray,
    },

    // ══════════════════════════════════════════════════════════════════
    // 6. CONCLUSION
    // ══════════════════════════════════════════════════════════════════

    conclRow: {
        flex: 1,
        flexDirection: "row",
        position: "relative",
    },
    conclLeft: {
        flex: 1,
        padding: 52,
        justifyContent: "space-between",
    },
    conclRight: {
        width: "34%",
        padding: 40,
        justifyContent: "space-between",
        borderLeftWidth: 1,
        borderLeftColor: "rgba(255,255,255,0.07)",
    },
    conclTitle: {
        fontFamily: F.bold,
        fontSize: 28,
        color: C.white,
        lineHeight: 1.1,
        marginBottom: 12,
    },
    conclAccent: {
        width: 36,
        height: 2,
        backgroundColor: C.red,
        marginBottom: 14,
    },
    conclText: {
        fontSize: 10.5,
        color: "rgba(255,255,255,0.5)",
        lineHeight: 1.65,
    },
    conclLogo: {
        width: 88,
        height: 26,
        objectFit: "contain",
        backgroundColor: C.white,
        paddingHorizontal: 7,
        paddingVertical: 5,
        borderRadius: 3,
    },
    conclCtcTitle: {
        fontFamily: F.bold,
        fontSize: 7,
        color: "rgba(255,255,255,0.3)",
        textTransform: "uppercase",
        letterSpacing: 3,
        marginBottom: 20,
    },
    conclCtcItem: { marginBottom: 16 },
    conclCtcLbl: {
        fontSize: 6.5,
        color: "rgba(255,255,255,0.35)",
        textTransform: "uppercase",
        letterSpacing: 1,
        marginBottom: 3,
    },
    conclCtcVal: {
        fontFamily: F.bold,
        fontSize: 12,
        color: C.white,
    },
    conclCopy: {
        fontSize: 6.5,
        color: "rgba(255,255,255,0.22)",
    },
});

// ── TYPES ────────────────────────────────────────────────────────────
export type ReportData = {
    campagne: {
        id: string;
        nom: string | null;
        description: string | null;
        dateDebut: string | Date | null;
        dateFin: string | Date | null;
    };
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
    }>;
    visualEvidence: Array<{
        url: string;
        caption: string;
        plaque: string | null;
        prestataire: string;
    }>;
};

// ── UTILS ────────────────────────────────────────────────────────────
const fmt = (d: string | Date | null | undefined) => {
    if (!d) return "—";
    try {
        return new Date(String(d)).toLocaleDateString("fr-FR", {
            day: "2-digit", month: "2-digit", year: "numeric",
        });
    } catch { return String(d); }
};

// ── HEADER / FOOTER ──────────────────────────────────────────────────
const Hdr = ({ title }: { title: string }) => (
    <View style={S.hdr} fixed>
        <Text style={S.hdrTitle}>{title}</Text>
        <Image src={IMG_LOGO_MIXTE} style={S.hdrLogo} />
    </View>
);

const Ftr = () => (
    <View style={S.ftr} fixed>
        <Text style={S.ftrLabel}>RESEAUPUB · Confidentiel · {YEAR}</Text>
        <Text style={S.ftrPage} render={({ pageNumber, totalPages }) => `${pageNumber} / ${totalPages}`} />
    </View>
);

// ══════════════════════════════════════════════════════════════════════
// 1. COUVERTURE
// ══════════════════════════════════════════════════════════════════════
const CoverSlide = ({ campagne, kpis }: { campagne: ReportData["campagne"]; kpis: ReportData["kpis"] }) => (
    <Page size="A4" orientation="landscape" style={S.page}>
        {/* Fond dégradé sombre */}
        <GradBg id="cov" c1={C.charcoal} c2={C.black} x2="1" y2="0.6" />

        {/* Image tricycle côté droit */}
        <Image src={IMG_TRICYCLES} style={S.covImg} />

        {/* Ligne rouge verticale */}
        <View style={S.covStripe} />

        {/* Contenu texte gauche */}
        <View style={S.covContent}>
            <Image src={IMG_LOGO_MIXTE} style={S.covLogo} />
            <View>
                <Text style={S.covLabel}>Rapport Officiel · RESEAUPUB</Text>
                <Text style={S.covTitle}>RAPPORT{"\n"}DE{"\n"}CAMPAGNE</Text>
                <Text style={S.covCampaign}>{campagne.nom ?? "—"}</Text>
                <View style={S.covDateLine} />
                <Text style={S.covDate}>{fmt(campagne.dateDebut)} — {fmt(campagne.dateFin)}</Text>
            </View>
        </View>

        {/* Barre rouge basse avec stats */}
        <View style={S.covBar}>
            <View style={S.covBarItem}>
                <Text style={S.covBarLbl}>Tricycles déployés</Text>
                <Text style={S.covBarVal}>{kpis.totalPrestataires}</Text>
            </View>
            <View style={S.covBarSep} />
            <View style={S.covBarItem}>
                <Text style={S.covBarLbl}>Durée</Text>
                <Text style={S.covBarVal}>{kpis.dureejours ?? "—"} jours</Text>
            </View>
            <View style={S.covBarSep} />
            <View style={S.covBarItem}>
                <Text style={S.covBarLbl}>Objectif</Text>
                <Text style={S.covBarVal}>{kpis.nbPrestatairesCible ?? "—"}</Text>
            </View>
            <View style={S.covBarSpacer} />
            <View style={S.covEdition}>
                <Text style={S.covBarLbl}>Date d'édition</Text>
                <Text style={S.covBarValSm}>
                    {new Date().toLocaleDateString("fr-FR", { day: "2-digit", month: "long", year: "numeric" })}
                </Text>
            </View>
        </View>
    </Page>
);

// ══════════════════════════════════════════════════════════════════════
// 2. STATISTIQUES — grands chiffres
// ══════════════════════════════════════════════════════════════════════
const StatsSlide = ({ data }: { data: ReportData }) => {
    const cible    = data.kpis.nbPrestatairesCible || 1;
    const taux     = ((data.kpis.totalPrestataires / cible) * 100).toFixed(0);
    const tauxNum  = parseInt(taux, 10);

    return (
        <Page size="A4" orientation="landscape" style={S.page}>
            <Hdr title="Synthèse · Indicateurs Clés" />
            <View style={S.body}>
                <View style={S.statsWrap}>
                    <View style={S.statCol}>
                        <Text style={S.statNum}>{data.kpis.nbPrestatairesCible ?? "—"}</Text>
                        <Text style={S.statLabel}>Tricycles prévus</Text>
                        <Text style={S.statSub}>Objectif fixé au lancement</Text>
                    </View>
                    <View style={[S.statCol, S.statColHighlight]}>
                        <Text style={[S.statNum, S.statNumRed]}>{data.kpis.totalPrestataires}</Text>
                        <Text style={S.statLabel}>Tricycles déployés</Text>
                        <Text style={S.statSub}>Véhicules actifs sur le terrain</Text>
                    </View>
                    <View style={[S.statCol, S.statColLast, ...(tauxNum >= 100 ? [S.statColHighlight] : [])]}>
                        <Text style={[S.statNum, ...(tauxNum >= 100 ? [S.statNumRed] : [])]}>
                            {taux}%
                        </Text>
                        <Text style={S.statLabel}>Taux de couverture</Text>
                        <Text style={S.statSub}>
                            {tauxNum >= 100 ? "Objectif pleinement atteint" : "Déploiement en cours"}
                        </Text>
                    </View>
                </View>
                <View style={S.datesRow}>
                    <View style={S.dateCell}>
                        <Text style={S.dateLbl}>Début de campagne</Text>
                        <Text style={S.dateVal}>{fmt(data.campagne.dateDebut)}</Text>
                    </View>
                    <View style={[S.dateCell, S.dateCellMid]}>
                        <Text style={S.dateLbl}>Durée totale</Text>
                        <Text style={S.dateVal}>{data.kpis.dureejours ?? "—"} jours</Text>
                    </View>
                    <View style={[S.dateCell, S.dateCellLast]}>
                        <Text style={S.dateLbl}>Fin de campagne</Text>
                        <Text style={S.dateVal}>{fmt(data.campagne.dateFin)}</Text>
                    </View>
                </View>
            </View>
            <Ftr />
        </Page>
    );
};

// ══════════════════════════════════════════════════════════════════════
// 3. PLAQUES — badges style immatriculation
// ══════════════════════════════════════════════════════════════════════
const PlaquesSlide = ({ prestataires }: { prestataires: ReportData["prestataires"] }) => {
    const avecPlaque = prestataires.filter(p =>  p.plaque && p.plaque.trim() !== "");
    const sansPlaque = prestataires.filter(p => !p.plaque || p.plaque.trim() === "");
    const sorted     = [...avecPlaque, ...sansPlaque];

    // 6 badges par ligne, max ~9 lignes par page avant overflow
    const PER_PAGE = 54;
    const pages: ReportData["prestataires"][] = [];
    for (let i = 0; i < sorted.length; i += PER_PAGE) {
        pages.push(sorted.slice(i, i + PER_PAGE));
    }
    if (pages.length === 0) pages.push([]);

    return (
        <>
            {pages.map((pageData, pIdx) => {
                const isLast = pIdx === pages.length - 1;
                return (
                    <Page key={pIdx} size="A4" orientation="landscape" style={S.page}>
                        <Hdr title={`Plaques d'immatriculation${pages.length > 1 ? ` · ${pIdx + 1} / ${pages.length}` : ""}`} />
                        <View style={S.body}>
                            <View style={S.plaquesGrid}>
                                {pageData.map((p, i) => {
                                    const ok = p.plaque && p.plaque.trim().length > 0;
                                    return (
                                        <View
                                            key={i}
                                            style={[S.plaqueBadge, ...(!ok ? [S.plaqueBadgeMissing] : [])]}
                                        >
                                            <Text style={ok ? S.plaqueText : S.plaqueTextMissing}>
                                                {ok ? p.plaque : "Non renseigné"}
                                            </Text>
                                        </View>
                                    );
                                })}
                            </View>
                            {isLast && (
                                <View style={S.plaquesNote}>
                                    <Text style={S.plaquesNoteTxt}>
                                        <Text style={S.plaquesNoteBold}>{prestataires.length} tricycle{prestataires.length > 1 ? "s" : ""}</Text>
                                        {sansPlaque.length > 0
                                            ? ` · ${avecPlaque.length} plaque${avecPlaque.length > 1 ? "s" : ""} renseignée${avecPlaque.length > 1 ? "s" : ""} · ${sansPlaque.length} non renseigné${sansPlaque.length > 1 ? "s" : ""} (bordure rouge)`
                                            : " · Toutes les plaques sont renseignées"}
                                    </Text>
                                </View>
                            )}
                        </View>
                        <Ftr />
                    </Page>
                );
            })}
        </>
    );
};

// ══════════════════════════════════════════════════════════════════════
// 4. INTERCALAIRE PHOTOS
// ══════════════════════════════════════════════════════════════════════
const PhotoDividerSlide = ({ total }: { total: number }) => (
    <Page size="A4" orientation="landscape" style={S.page}>
        <GradBg id="div" c1={C.charcoal} c2={C.black} x2="1" y2="0.6" />
        <View style={S.divRow}>
            <View style={S.divLeft} />
            <View style={S.divMain}>
                <Text style={S.divChapter}>03 · Documentation Terrain</Text>
                <Text style={S.divTitle}>PREUVES{"\n"}VISUELLES</Text>
                <View style={S.divLine} />
                <Text style={S.divSub}>
                    Photographies officielles du déploiement.{"\n"}
                    Chaque image est associée à un numéro d'immatriculation.
                </Text>
            </View>
            <View style={S.divRight}>
                <Text style={S.divBigNum}>{total}</Text>
                <Text style={S.divBigLbl}>Photos</Text>
            </View>
        </View>
    </Page>
);

// ══════════════════════════════════════════════════════════════════════
// 5. PHOTOS — 2 exactement par page, images quasi pleine hauteur
// ══════════════════════════════════════════════════════════════════════
const PhotosSlide = ({ visualEvidence }: { visualEvidence: ReportData["visualEvidence"] }) => {
    if (visualEvidence.length === 0) return null;

    const groups: ReportData["visualEvidence"][] = [];
    for (let i = 0; i < visualEvidence.length; i += 2) {
        groups.push(visualEvidence.slice(i, i + 2));
    }

    return (
        <>
            {groups.map((group, pIdx) => {
                const p1 = group[0];
                const p2 = group[1] ?? null;

                return (
                    <Page key={pIdx} size="A4" orientation="landscape" style={S.page}>
                        <Hdr title={`Preuves Photographiques · ${pIdx + 1} / ${groups.length}`} />
                        <View style={S.photosWrap}>

                            {/* ── Photo 1 ── */}
                            <View style={[S.photoCard, ...(p2 === null ? [S.photoCardLast] : [])]}>
                                <Image src={p1.url} style={S.photoImg} />
                                <View style={S.photoFoot}>
                                    <View>
                                        <Text style={S.photoPlaqueLbl}>N° Immatriculation</Text>
                                        <Text style={p1.plaque ? S.photoPlaqueVal : S.photoPlaqueValMissing}>
                                            {p1.plaque || "Non renseigné"}
                                        </Text>
                                    </View>
                                    <View style={[S.photoBadge, ...(!p1.plaque ? [S.photoBadgeGray] : [])]}>
                                        <Text style={[S.photoBadgeTxt, ...(!p1.plaque ? [S.photoBadgeGrayTxt] : [])]}>
                                            {p1.plaque ? "Vérifié" : "Manquant"}
                                        </Text>
                                    </View>
                                </View>
                            </View>

                            {/* ── Photo 2 ── */}
                            {p2 !== null ? (
                                <View style={[S.photoCard, S.photoCardLast]}>
                                    <Image src={p2.url} style={S.photoImg} />
                                    <View style={S.photoFoot}>
                                        <View>
                                            <Text style={S.photoPlaqueLbl}>N° Immatriculation</Text>
                                            <Text style={p2.plaque ? S.photoPlaqueVal : S.photoPlaqueValMissing}>
                                                {p2.plaque || "Non renseigné"}
                                            </Text>
                                        </View>
                                        <View style={[S.photoBadge, ...(!p2.plaque ? [S.photoBadgeGray] : [])]}>
                                            <Text style={[S.photoBadgeTxt, ...(!p2.plaque ? [S.photoBadgeGrayTxt] : [])]}>
                                                {p2.plaque ? "Vérifié" : "Manquant"}
                                            </Text>
                                        </View>
                                    </View>
                                </View>
                            ) : (
                                <View style={[S.photoCard, S.photoCardLast]} />
                            )}
                        </View>
                        <Ftr />
                    </Page>
                );
            })}
        </>
    );
};

// ══════════════════════════════════════════════════════════════════════
// 6. CONCLUSION
// ══════════════════════════════════════════════════════════════════════
const ConclusionSlide = () => (
    <Page size="A4" orientation="landscape" style={S.page}>
        <GradBg id="concl" c1={C.charcoal} c2={C.black} x2="1" y2="0.6" />
        <View style={S.conclRow}>
            <View style={S.conclLeft}>
                <View>
                    <Text style={S.conclTitle}>MERCI DE{"\n"}VOTRE CONFIANCE</Text>
                    <View style={S.conclAccent} />
                    <Text style={S.conclText}>
                        Cette campagne illustre notre engagement à fournir des solutions
                        publicitaires visibles et mesurables. Nos équipes sont disponibles
                        pour vous accompagner dans vos prochains déploiements.
                    </Text>
                </View>
                <Image src={IMG_LOGO_MIXTE} style={S.conclLogo} />
            </View>
            <View style={S.conclRight}>
                <View>
                    <Text style={S.conclCtcTitle}>Contact</Text>
                    <View style={S.conclCtcItem}>
                        <Text style={S.conclCtcLbl}>Téléphone</Text>
                        <Text style={S.conclCtcVal}>+229 01 69 81 30 30</Text>
                    </View>
                    <View style={S.conclCtcItem}>
                        <Text style={S.conclCtcLbl}>Email</Text>
                        <Text style={S.conclCtcVal}>info@reseaupub.com</Text>
                    </View>
                    <View style={S.conclCtcItem}>
                        <Text style={S.conclCtcLbl}>Site web</Text>
                        <Text style={S.conclCtcVal}>www.reseaupub.com</Text>
                    </View>
                </View>
                <Text style={S.conclCopy}>© {YEAR} RESEAUPUB · Tous droits réservés</Text>
            </View>
        </View>
    </Page>
);

// ══════════════════════════════════════════════════════════════════════
// COMPOSANT PRINCIPAL
// ══════════════════════════════════════════════════════════════════════
export default function CampaignReport({ data }: { data: ReportData }) {
    // Seules les plaques sont exposées — aucun nom personnel
    const enriched = data.visualEvidence.map((ve) => {
        if (ve.plaque) return ve;
        const match = data.prestataires.find(
            (p) => `${p.prenom ?? ""} ${p.nom ?? ""}`.trim() === ve.prestataire.trim()
        );
        return { ...ve, plaque: match?.plaque ?? null };
    });

    return (
        <Document title={`RAPPORT_CAMPAGNE_${data.campagne.nom ?? ""}`} author="RESEAUPUB">
            <CoverSlide     campagne={data.campagne} kpis={data.kpis} />
            <StatsSlide     data={data} />
            <PlaquesSlide   prestataires={data.prestataires} />
            <PhotoDividerSlide total={enriched.length} />
            <PhotosSlide    visualEvidence={enriched} />
            <ConclusionSlide />
        </Document>
    );
}
