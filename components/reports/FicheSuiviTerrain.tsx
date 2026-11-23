/**
 * Rapport client des services SANS véhicule (vélos, moving board, flyers, hôtesses…) :
 *  - « Fiche de suivi & rapport — Campagne terrain » (2 pages) : ce que la plateforme connaît, complété
 *    par la saisie du formulaire de génération (`saisie`, enregistrée en base). Un champ resté vide
 *    devient des lignes pointillées / cases à cocher, à compléter à la main après impression ;
 *  - « Preuves de déploiement » : une carte par prestataire (photo finale, nom, montant), 4 par page.
 * Utilisé par CampaignReport (le format avec véhicule ne passe pas par ici).
 */
import { Page, Text, View, StyleSheet, Image, Font } from "@react-pdf/renderer";
import { format } from "date-fns";
import { fr } from "date-fns/locale";
import { IMG_LOGO_MIXTE } from "@/lib/pdf-assets";
import { deriveReportPalette } from "@/lib/pdf-color";
import { getServiceSupport } from "@/lib/pdf-service-map";
import { FLUX_LIBELLES, FLUX_VALEURS, type FicheSaisie } from "@/lib/fiche-suivi";

// Pas de coupure de mot avec tiret (« DÉ-PLOIEMENT ») : un mot trop long passe entier à la ligne.
// Réglage global de react-pdf, valable pour tous les PDF générés ensuite.
Font.registerHyphenationCallback((mot) => [mot]);

// ── Types ────────────────────────────────────────────────────────────────────────────────────
export interface FicheSuiviData {
    client: string | null;
    lieux: string[];
    heureDebut: string | null;
    heureFin: string | null;
    superviseur: { nom: string; contact: string | null } | null;
    nbAgents: number;
    materiel: string[];
    etatApres: string[];
    quantite: number | null;
    itineraires: string[];
    photos: boolean;
    videos: boolean;
    /** Saisie du formulaire de génération : prioritaire sur les valeurs calculées ci-dessus. */
    saisie?: FicheSaisie | null;
}

export interface PrestatairePreuve {
    nom?: string | null;
    prenom?: string | null;
    statut?: string | null;
    photo?: string | null;
    montantAPayer?: number | null;
    paiementFinal?: number | null;
}

// ── Utilitaires ──────────────────────────────────────────────────────────────────────────────
// Espace simple comme séparateur de milliers : celle de toLocaleString("fr-FR") (espace fine
// insécable) ne s'affiche pas avec la police Helvetica du PDF.
export const fcfa = (n: number | null | undefined) =>
    `${String(Math.round(n ?? 0)).replace(/\B(?=(\d{3})+(?!\d))/g, " ")} FCFA`;

export const montantPrestataire = (p: PrestatairePreuve) => p.montantAPayer ?? p.paiementFinal ?? 0;

/** Prestataires réellement mobilisés (affectations annulées exclues), triés par nom. */
export const prestatairesRealises = <T extends PrestatairePreuve>(liste: T[]): T[] =>
    liste
        .filter((p) => p.statut !== "ANNULE")
        .sort((a, b) =>
            `${a.nom ?? ""} ${a.prenom ?? ""}`.localeCompare(`${b.nom ?? ""} ${b.prenom ?? ""}`, "fr", { sensitivity: "base" })
        );

/**
 * Texte saisi → texte imprimable : Helvetica (police PDF standard) n'a que les caractères latins.
 * Flèches, guillemets typographiques et emojis sont remplacés ou retirés.
 */
const pdfSafe = (t: string) =>
    t
        .replace(/[\u2192\u21D2\u279C\u2794\u25BA\u25B6]/g, "-")
        .replace(/[\u2018\u2019]/g, "'")
        .replace(/[\u201C\u201D]/g, '"')
        .replace(/[\u2013\u2014]/g, "-")
        .replace(/\u2026/g, "...")
        .replace(/[\u00A0\u202F]/g, " ")
        .replace(/[^\n\x20-\x7E\u00A0-\u017F]/g, "")
        .trim();

const fmtDate = (d: string | Date | null | undefined) => {
    if (!d) return null;
    try {
        return format(new Date(String(d)), "dd MMMM yyyy", { locale: fr });
    } catch {
        return null;
    }
};

// ── Styles ───────────────────────────────────────────────────────────────────────────────────
const C = {
    white: "#ffffff",
    offwhite: "#f8f9fa",
    gray100: "#e9ecef",
    gray200: "#dee2e6",
    gray300: "#ced4da",
    gray400: "#adb5bd",
    gray600: "#495057",
    ink: "#212529",
    red: "#d61353",
};
const F = { bold: "Helvetica-Bold", reg: "Helvetica", obl: "Helvetica-Oblique" };

const S = StyleSheet.create({
    page: { fontFamily: F.reg, backgroundColor: C.white, color: C.ink, padding: 0, position: "relative" },
    header: {
        flexDirection: "row", alignItems: "center", justifyContent: "space-between",
        paddingHorizontal: 40, paddingVertical: 15, borderBottomWidth: 1, borderBottomColor: C.gray100,
        marginBottom: 16, // répété sur les pages de suite (en-tête `fixed`)
    },
    headerTitle: { fontFamily: F.bold, fontSize: 12, color: C.gray600, textTransform: "uppercase", letterSpacing: 1 },
    headerLogo: { width: 80, height: 25, objectFit: "contain" },
    footer: {
        position: "absolute", bottom: 0, left: 0, right: 0, height: 30, flexDirection: "row",
        alignItems: "center", justifyContent: "space-between", paddingHorizontal: 40,
        borderTopWidth: 1, borderTopColor: C.gray100, backgroundColor: C.white,
    },
    footerText: { fontSize: 8, color: C.gray400 },
    footerPageNum: { fontSize: 8, color: C.gray600, fontFamily: F.bold },
    body: { flex: 1, paddingHorizontal: 40, paddingBottom: 42 },

    // Bandeau de titre de la fiche
    banner: { flexDirection: "row", alignItems: "flex-end", justifyContent: "space-between", marginBottom: 12 },
    bannerTitle: { fontFamily: F.bold, fontSize: 17, color: C.ink, letterSpacing: 0.3 },
    bannerSub: { fontSize: 10, color: C.gray600, marginTop: 2 },
    bannerBar: { width: 46, height: 3, backgroundColor: C.red, marginTop: 6 },
    bannerHint: { fontSize: 7.5, color: C.gray400, fontFamily: F.obl, textAlign: "right", maxWidth: 230 },

    row: { flexDirection: "row", gap: 14 },
    col: { flex: 1 },

    // Carte de section
    section: { borderWidth: 1, borderColor: C.gray200, borderRadius: 8, marginBottom: 12, overflow: "hidden" },
    sectionHead: { flexDirection: "row", alignItems: "center", backgroundColor: C.offwhite, paddingVertical: 7, paddingHorizontal: 12, borderBottomWidth: 1, borderBottomColor: C.gray200 },
    sectionNum: { width: 18, height: 18, borderRadius: 9, backgroundColor: C.red, alignItems: "center", justifyContent: "center", marginRight: 8 },
    sectionNumText: { fontFamily: F.bold, fontSize: 9, color: C.white },
    sectionTitle: { fontFamily: F.bold, fontSize: 10, color: C.ink, textTransform: "uppercase", letterSpacing: 0.6 },
    sectionBody: { paddingHorizontal: 12, paddingTop: 4, paddingBottom: 8 },

    // Champ : libellé + valeur, ou lignes à remplir à la main
    field: { flexDirection: "row", alignItems: "flex-start", paddingVertical: 4, borderBottomWidth: 1, borderBottomColor: C.gray100 },
    fieldLast: { borderBottomWidth: 0 },
    fieldLabel: { width: 150, paddingRight: 8, fontSize: 8, color: C.gray600, fontFamily: F.bold, textTransform: "uppercase", letterSpacing: 0.3, paddingTop: 1.5 },
    fieldValue: { flex: 1, fontSize: 9.5, color: C.ink, fontFamily: F.bold, lineHeight: 1.35 },
    fieldValueLight: { fontFamily: F.reg },
    blankLines: { flex: 1 },
    blankLine: { height: 17, borderBottomWidth: 0.8, borderBottomColor: C.gray300, borderBottomStyle: "dotted" },

    // Cases à cocher (dessinées : Helvetica n'a pas de glyphe de case)
    checks: { flex: 1, flexDirection: "row", gap: 16, paddingTop: 1 },
    check: { flexDirection: "row", alignItems: "center", gap: 5 },
    box: { width: 10, height: 10, borderWidth: 1, borderColor: C.gray600, borderRadius: 2, alignItems: "center", justifyContent: "center" },
    boxChecked: { backgroundColor: C.red, borderColor: C.red },
    boxMark: { fontFamily: F.bold, fontSize: 7, color: C.white, marginTop: -0.5 },
    checkLabel: { fontSize: 9, color: C.ink },

    // Preuves : grille 2 × 2 de cartes
    grid: { flexDirection: "row", flexWrap: "wrap", gap: 14 },
    // 2 rangées de 200 + espace + bandeau total ≈ 465 pt : tient dans la zone utile (≈ 480 pt)
    card: { width: "48.9%", height: 200, flexDirection: "row", borderWidth: 1, borderColor: C.gray200, borderRadius: 8, overflow: "hidden" },
    cardPhotoBox: { width: "56%", height: "100%", backgroundColor: C.gray100, alignItems: "center", justifyContent: "center" },
    cardPhoto: { width: "100%", height: "100%", objectFit: "contain" },
    cardNoPhoto: { fontSize: 8, color: C.gray400, fontFamily: F.obl, textAlign: "center", paddingHorizontal: 10 },
    cardInfo: { flex: 1, padding: 12, justifyContent: "space-between" },
    cardBadge: { alignSelf: "flex-start", backgroundColor: C.ink, borderRadius: 4, paddingVertical: 2, paddingHorizontal: 6 },
    cardBadgeText: { fontFamily: F.bold, fontSize: 8, color: C.white, letterSpacing: 0.5 },
    cardLabel: { fontSize: 7, color: C.gray400, fontFamily: F.bold, textTransform: "uppercase", letterSpacing: 0.5, marginBottom: 2 },
    cardName: { fontFamily: F.bold, fontSize: 12, color: C.ink, lineHeight: 1.25 },
    cardFirst: { fontSize: 10.5, color: C.gray600, marginTop: 1 },
    cardAmount: { fontFamily: F.bold, fontSize: 13, color: C.red },
    totalBand: { marginTop: 14, flexDirection: "row", justifyContent: "space-between", alignItems: "center", backgroundColor: C.ink, borderRadius: 8, paddingVertical: 10, paddingHorizontal: 16 },
    totalText: { fontFamily: F.bold, fontSize: 10.5, color: C.white },
});

// ── Briques ──────────────────────────────────────────────────────────────────────────────────
const Header = ({ title }: { title: string }) => (
    <View style={S.header} fixed>
        <Text style={S.headerTitle}>{title}</Text>
        <Image src={IMG_LOGO_MIXTE} style={S.headerLogo} />
    </View>
);

const Footer = () => (
    <View style={S.footer} fixed>
        <Text style={S.footerText}>RESEAUPUB · Document confidentiel</Text>
        <Text style={S.footerPageNum} render={({ pageNumber, totalPages }) => `${pageNumber} / ${totalPages}`} />
    </View>
);

/** `coupable` : la section peut continuer sur la page suivante (textes saisis longs). */
const Section = ({ num, titre, accent, coupable, children }: { num: number; titre: string; accent?: string; coupable?: boolean; children: React.ReactNode }) => (
    <View style={S.section} wrap={!!coupable}>
        <View style={S.sectionHead} wrap={false} minPresenceAhead={40}>
            <View style={accent ? [S.sectionNum, { backgroundColor: accent }] : S.sectionNum}>
                <Text style={S.sectionNumText}>{num}</Text>
            </View>
            <Text style={S.sectionTitle}>{titre}</Text>
        </View>
        <View style={S.sectionBody}>{children}</View>
    </View>
);

/** Valeur connue → affichée ; sinon `lignes` lignes pointillées à compléter à la main. */
const Champ = ({ label, valeur, lignes = 1, dernier, leger }: { label: string; valeur?: string | null; lignes?: number; dernier?: boolean; leger?: boolean }) => (
    <View style={dernier ? [S.field, S.fieldLast] : S.field} wrap={false}>
        <Text style={S.fieldLabel}>{label}</Text>
        {valeur && valeur.trim() ? (
            <Text style={leger ? [S.fieldValue, S.fieldValueLight] : S.fieldValue}>{valeur}</Text>
        ) : (
            <View style={S.blankLines}>
                {Array.from({ length: lignes }).map((_, i) => <View key={i} style={S.blankLine} />)}
            </View>
        )}
    </View>
);

const Case = ({ label, coche, accent }: { label: string; coche?: boolean; accent?: string }) => {
    const boxStyle = coche ? [S.box, S.boxChecked, accent ? { backgroundColor: accent, borderColor: accent } : {}] : S.box;
    return (
        <View style={S.check}>
            <View style={boxStyle}>{coche && <Text style={S.boxMark}>X</Text>}</View>
            <Text style={S.checkLabel}>{label}</Text>
        </View>
    );
};

const ChampCases = ({ label, options, dernier, accent }: { label: string; options: { label: string; coche?: boolean }[]; dernier?: boolean; accent?: string }) => (
    <View style={dernier ? [S.field, S.fieldLast] : S.field}>
        <Text style={S.fieldLabel}>{label}</Text>
        <View style={S.checks}>
            {options.map((o) => <Case key={o.label} label={o.label} coche={o.coche} accent={accent} />)}
        </View>
    </View>
);

const Bandeau = ({ suite, campagneNom, accent, aCompleter }: { suite?: boolean; campagneNom: string; accent?: string; aCompleter?: boolean }) => (
    <View style={S.banner}>
        <View>
            <Text style={S.bannerTitle}>Fiche de suivi & rapport{suite ? " (suite)" : ""}</Text>
            <Text style={S.bannerSub}>Campagne terrain — {campagneNom}</Text>
            <View style={accent ? [S.bannerBar, { backgroundColor: accent }] : S.bannerBar} />
        </View>
        {aCompleter && <Text style={S.bannerHint}>Les lignes pointillées et les cases vides sont à compléter à la main.</Text>}
    </View>
);

// ── 1. Fiche de suivi (2 pages) ──────────────────────────────────────────────────────────────
export const FicheSuiviSlides = ({
    fiche,
    campagneNom,
    serviceNom,
    dateDebut,
    dateFin,
    accentColor,
}: {
    fiche: FicheSuiviData;
    campagneNom: string;
    serviceNom: string;
    dateDebut: string | Date | null;
    dateFin: string | Date | null;
    accentColor?: string;
}) => {
    const accent = accentColor ? deriveReportPalette(accentColor).accent : undefined;
    const debut = fmtDate(dateDebut);
    const fin = fmtDate(dateFin);
    const periode = debut && fin ? (debut === fin ? debut : `Du ${debut} au ${fin}`) : debut || fin;
    const titre = "FICHE DE SUIVI & RAPPORT — CAMPAGNE TERRAIN";
    // Saisie du formulaire d'abord, puis ce que la plateforme a calculé
    const s = fiche.saisie ?? {};
    const v = (saisi: string | null | undefined, auto?: string | null) => (saisi && pdfSafe(saisi)) || auto || null;
    const heureDebut = v(s.heure_debut, fiche.heureDebut);
    const heureFin = v(s.heure_fin, fiche.heureFin);
    const materiel = v(s.materiel, fiche.materiel.join(", "));
    const etatApres = v(s.etat_apres, fiche.etatApres.join(", "));
    const itineraire = v(s.itineraire, fiche.itineraires.join(" | "));
    const page1Complete = !!(heureDebut && heureFin && materiel && s.etat_avant && etatApres && s.flux);
    const page2Complete = !!(s.visibilite && s.reaction_public && s.incidents && s.recommandations && s.retards && s.commentaire);

    return (
        <>
            <Page size="A4" orientation="landscape" style={S.page}>
                <Header title={titre} />
                <View style={S.body}>
                    <Bandeau campagneNom={campagneNom} accent={accent} aCompleter={!page1Complete} />
                    <View style={S.row}>
                        <View style={S.col}>
                            <Section num={1} titre="Informations générales de la campagne" accent={accent}>
                                <Champ label="Client" valeur={fiche.client} />
                                <Champ label="Nom de la campagne" valeur={campagneNom} />
                                <Champ label="Zone / lieu" valeur={fiche.lieux.join(" · ")} lignes={2} leger />
                                <Champ label="Date" valeur={periode} />
                                <Champ label="Heure de début" valeur={heureDebut} />
                                <Champ label="Heure de fin" valeur={heureFin} dernier />
                            </Section>
                        </View>
                        <View style={S.col}>
                            <Section num={2} titre="Informations sur l'équipe terrain" accent={accent}>
                                <Champ label="Nom du superviseur" valeur={fiche.superviseur?.nom} />
                                <Champ label="Téléphone" valeur={fiche.superviseur?.contact} />
                                <Champ label="Nombre d'agents" valeur={fiche.nbAgents > 0 ? String(fiche.nbAgents) : null} />
                                <Champ label="Matériel utilisé" valeur={materiel} lignes={2} leger />
                                <Champ label="État du matériel avant déploiement" valeur={v(s.etat_avant)} lignes={2} leger />
                                <Champ label="État du matériel après déploiement" valeur={etatApres} lignes={2} leger dernier />
                            </Section>
                        </View>
                    </View>
                    <Section num={3} titre="Détail du déploiement" accent={accent}>
                        <View style={S.row}>
                            <View style={S.col}>
                                <Champ label="Type de support utilisé" valeur={getServiceSupport(serviceNom)} />
                                <Champ label="Quantité déployée" valeur={fiche.quantite != null ? fcfa(fiche.quantite).replace(" FCFA", "") : null} dernier />
                            </View>
                            <View style={S.col}>
                                <Champ label="Itinéraire / axes couverts" valeur={itineraire} lignes={2} leger />
                                <ChampCases
                                    label="Flux observé"
                                    accent={accent}
                                    options={FLUX_VALEURS.map((f) => ({ label: FLUX_LIBELLES[f], coche: s.flux === f }))}
                                    dernier
                                />
                            </View>
                        </View>
                    </Section>
                </View>
                <Footer />
            </Page>

            <Page size="A4" orientation="landscape" style={S.page}>
                <Header title={titre} />
                <View style={S.body}>
                    <Bandeau suite campagneNom={campagneNom} accent={accent} aCompleter={!page2Complete} />
                    <Section num={4} titre="Observations terrain" accent={accent} coupable>
                        <Champ label="Visibilité du message" valeur={v(s.visibilite)} lignes={2} leger />
                        <Champ label="Réaction du public" valeur={v(s.reaction_public)} lignes={2} leger />
                        <Champ label="Incidents ou difficultés" valeur={v(s.incidents)} lignes={2} leger />
                        <Champ label="Recommandations" valeur={v(s.recommandations)} lignes={2} leger />
                        <Champ label="Retards éventuels" valeur={v(s.retards)} lignes={2} leger />
                        <Champ label="Commentaire" valeur={v(s.commentaire)} lignes={3} leger dernier />
                    </Section>
                    <Section num={5} titre="Preuves de déploiement" accent={accent}>
                        <View style={S.row}>
                            <View style={S.col}>
                                <ChampCases label="Photo" accent={accent} options={[{ label: "Oui", coche: fiche.photos }, { label: "Non", coche: !fiche.photos }]} dernier />
                            </View>
                            <View style={S.col}>
                                <ChampCases label="Vidéo" accent={accent} options={[{ label: "Oui", coche: fiche.videos }, { label: "Non", coche: !fiche.videos }]} dernier />
                            </View>
                        </View>
                    </Section>
                </View>
                <Footer />
            </Page>
        </>
    );
};

// ── 2. Preuves : une carte par prestataire, 4 par page ────────────────────────────────────────
const CARTES_PAR_PAGE = 4;

export const PreuvesPrestatairesSlides = ({
    prestataires,
    libelle,
    periode,
    accentColor,
}: {
    prestataires: PrestatairePreuve[];
    /** Ex. « Vélos publicitaires », « Hôtesses ». */
    libelle: string;
    /** Rapport global : nom de la période (« Campagne initiale », « … (Renouvellement 2) »). */
    periode?: string;
    accentColor?: string;
}) => {
    // Nom de période coupé pour que l'en-tête tienne sur une ligne à côté du logo
    const nomPeriode = periode ? pdfSafe(periode.length > 45 ? `${periode.slice(0, 44)}…` : periode) : "";
    const suffixe = nomPeriode ? ` · ${nomPeriode.toUpperCase()}` : "";
    const palette = accentColor ? deriveReportPalette(accentColor) : null;
    const liste = prestatairesRealises(prestataires);
    if (liste.length === 0) return null;
    const total = liste.reduce((s, p) => s + montantPrestataire(p), 0);
    const pages: PrestatairePreuve[][] = [];
    for (let i = 0; i < liste.length; i += CARTES_PAR_PAGE) pages.push(liste.slice(i, i + CARTES_PAR_PAGE));

    return (
        <>
            {pages.map((cartes, pageIdx) => (
                <Page key={pageIdx} size="A4" orientation="landscape" style={S.page}>
                    <Header title={`PREUVES DE DÉPLOIEMENT — ${libelle.toUpperCase()}${suffixe}`} />
                    <View style={S.body}>
                        <View style={S.grid}>
                            {cartes.map((p, i) => {
                                const numero = pageIdx * CARTES_PAR_PAGE + i + 1;
                                return (
                                    <View key={i} style={S.card}>
                                        <View style={S.cardPhotoBox}>
                                            {p.photo ? (
                                                <Image src={p.photo} style={S.cardPhoto} />
                                            ) : (
                                                <Text style={S.cardNoPhoto}>Photo finale non disponible</Text>
                                            )}
                                        </View>
                                        <View style={S.cardInfo}>
                                            <View style={palette ? [S.cardBadge, { backgroundColor: palette.ink }] : S.cardBadge}>
                                                <Text style={S.cardBadgeText}>N° {String(numero).padStart(2, "0")}</Text>
                                            </View>
                                            <View>
                                                <Text style={S.cardLabel}>Nom & prénom</Text>
                                                <Text style={S.cardName}>{p.nom || "—"}</Text>
                                                <Text style={S.cardFirst}>{p.prenom || ""}</Text>
                                            </View>
                                            <View>
                                                <Text style={S.cardLabel}>Montant à payer</Text>
                                                <Text style={palette ? [S.cardAmount, { color: palette.accent }] : S.cardAmount}>
                                                    {fcfa(montantPrestataire(p))}
                                                </Text>
                                            </View>
                                        </View>
                                    </View>
                                );
                            })}
                        </View>
                        {pageIdx === pages.length - 1 && (
                            <View style={palette ? [S.totalBand, { backgroundColor: palette.ink }] : S.totalBand} wrap={false}>
                                <Text style={S.totalText}>TOTAL — {liste.length} {libelle.toLowerCase()}</Text>
                                <Text style={S.totalText}>{fcfa(total)}</Text>
                            </View>
                        )}
                    </View>
                    <Footer />
                </Page>
            ))}
        </>
    );
};
