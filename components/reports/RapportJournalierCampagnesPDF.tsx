"use client";

import { Document, Page, Text, View, StyleSheet } from "@react-pdf/renderer";
import type { RapportJournalierData, PrestataireJourItem, CampagneJourItem } from "@/app/api/rapports/journalier-campagnes/route";
import { montantEnLettres } from "@/lib/utils/montantEnLettres";

/**
 * Décompte à payer du jour (« Point des opérations terrain et décompte à payer ») : bilan du jour,
 * liste des conducteurs à payer le lendemain, somme arrêtée en lettres, cases de signature.
 */

/** Nom écrit dans la case « La Directrice ». */
const NOM_DIRECTRICE = "Karamatou AGBETOU";

const C = {
  ink: "#111111",
  gray: "#555555",
  light: "#888888",
  line: "#9a9a9a",
  head: "#e9e9e9",
  total: "#d9d9d9",
};

const S = StyleSheet.create({
  page: { fontFamily: "Helvetica", fontSize: 9.5, color: C.ink, paddingHorizontal: 40, paddingTop: 50, paddingBottom: 50 },
  entite: { textAlign: "center", fontSize: 8.5, color: C.gray, letterSpacing: 0.5 },
  titre: { textAlign: "center", fontFamily: "Helvetica-Bold", fontSize: 13, marginTop: 4, marginBottom: 10 },
  metaBar: {
    flexDirection: "row",
    justifyContent: "center",
    flexWrap: "wrap",
    borderTopWidth: 1.5,
    borderTopColor: C.ink,
    borderBottomWidth: 0.5,
    borderBottomColor: C.line,
    paddingVertical: 4,
    marginBottom: 14,
  },
  metaText: { fontSize: 8.5 },
  metaBold: { fontFamily: "Helvetica-Bold" },
  metaSep: { fontSize: 8.5, color: C.light, marginHorizontal: 6 },
  section: { fontFamily: "Helvetica-Bold", fontSize: 10.5, marginBottom: 6, marginTop: 4 },
  campagneTitre: { fontFamily: "Helvetica-Bold", fontSize: 9.5, marginTop: 2, marginBottom: 2 },
  puce: { flexDirection: "row", marginBottom: 3, paddingLeft: 6 },
  puceSigne: { width: 10 },
  puceTexte: { flex: 1 },
  gras: { fontFamily: "Helvetica-Bold" },
  table: { borderWidth: 0.5, borderColor: C.line, marginTop: 4, marginBottom: 10 },
  row: { flexDirection: "row", borderBottomWidth: 0.5, borderBottomColor: C.line },
  rowLast: { flexDirection: "row" },
  headRow: { flexDirection: "row", backgroundColor: C.head, borderBottomWidth: 0.5, borderBottomColor: C.line },
  totalRow: { flexDirection: "row", backgroundColor: C.total },
  cell: { paddingVertical: 4, paddingHorizontal: 5, justifyContent: "center" },
  th: { fontFamily: "Helvetica-Bold", fontSize: 8.5 },
  colN: { width: "9%" },
  colNom: { width: "30%" },
  colCampagne: { width: "21%" },
  colStatut: { width: "25%", textAlign: "center" },
  colMontant: { width: "15%", textAlign: "right" },
  arrete: { marginBottom: 14 },
  signatures: { flexDirection: "row", borderWidth: 0.5, borderColor: C.line, marginTop: 4 },
  signCase: { flex: 1, borderRightWidth: 0.5, borderRightColor: C.line },
  signCaseLast: { flex: 1 },
  signTitre: {
    fontFamily: "Helvetica-Bold",
    fontSize: 8.5,
    textAlign: "center",
    paddingVertical: 4,
    borderBottomWidth: 0.5,
    borderBottomColor: C.line,
  },
  signZone: { height: 80, padding: 4, justifyContent: "space-between" },
  signIndice: { fontSize: 7.5, color: C.light, fontFamily: "Helvetica-Oblique", textAlign: "center" },
  signNom: { fontSize: 8.5, fontFamily: "Helvetica-Bold", textAlign: "center" },
  footer: { position: "absolute", bottom: 22, left: 40, right: 40, fontSize: 7, color: C.light, textAlign: "center" },
});

const deuxChiffres = (n: number) => String(n).padStart(2, "0");
const formatMoney = (n: number) => `${Math.round(n).toLocaleString("fr-FR").replace(/[\u202f\u00a0]/g, " ")} FCFA`;

/** « 16/12 » à partir de « 2026-12-16 ». */
const jourCourt = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}`;
/** « 15/12/2026 » à partir de « 2026-12-15 ». */
const jourComplet = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}`;

/** Montant unique si tous les conducteurs à payer ont le même, sinon null. */
function tarifUnique(lignes: PrestataireJourItem[]): number | null {
  const montants = new Set(lignes.filter((p) => p.statut_decompte === "A_PAYER").map((p) => p.montant_a_payer));
  return montants.size === 1 ? [...montants][0] : null;
}

function libelleStatut(p: PrestataireJourItem, datePaiement: string) {
  if (p.statut_decompte === "A_PAYER") return `À payer demain (${jourCourt(datePaiement)})`;
  if (p.statut_decompte === "DEJA_PAYE") return "Déjà payé";
  return "Paiement non généré";
}

function Puce({ children }: { children: React.ReactNode }) {
  return (
    <View style={S.puce}>
      <Text style={S.puceSigne}>•</Text>
      <Text style={S.puceTexte}>{children}</Text>
    </View>
  );
}

function BilanCampagne({ c, date }: { c: CampagneJourItem; date: string }) {
  const fait = c.fait_avant + c.fait_jour;
  const verbe = c.est_renouvellement ? "renouvelés" : "réalisés";
  return (
    <>
      <Puce>
        <Text style={S.gras}>Passages du {jourComplet(date)} : </Text>
        {deuxChiffres(c.fait_jour)} conducteur{c.fait_jour > 1 ? "s" : ""}
        {c.service_nom ? ` (${c.service_nom.toLowerCase()})` : ""} enregistré{c.fait_jour > 1 ? "s" : ""} au titre{" "}
        {c.est_renouvellement ? "du renouvellement de la" : "de la"} campagne {c.nom_campagne}.
      </Puce>
      <Puce>
        <Text style={S.gras}>État d&apos;avancement : </Text>
        {c.total_prevu > 0
          ? `${deuxChiffres(fait)} ${verbe} sur un objectif total de ${c.total_prevu}.`
          : `${deuxChiffres(fait)} ${verbe} (objectif non renseigné).`}
      </Puce>
    </>
  );
}

export default function RapportJournalierCampagnesPDF({
  data,
  responsable,
}: {
  data: RapportJournalierData;
  /** Responsable Régie : la personne qui génère le décompte. */
  responsable: string;
}) {
  const lignes = data.campagnes.flatMap((c) => c.prestataires_du_jour.map((p) => ({ p, c })));
  const tous = lignes.map((l) => l.p);
  const tarif = tarifUnique(tous);
  const { totaux } = data;
  const uneSeuleCampagne = data.campagnes.length === 1;
  const totalLettres = montantEnLettres(totaux.total_a_payer);

  return (
    <Document title={`Décompte à payer ${data.date}`} author="CampTrack">
      <Page size="A4" style={S.page}>
        <Text style={S.entite}>RÉSEAUPUB — DÉPARTEMENT RÉGIE</Text>
        <Text style={S.titre}>POINT DES OPÉRATIONS TERRAIN ET DÉCOMPTE À PAYER</Text>

        <View style={S.metaBar}>
          <Text style={S.metaText}>
            <Text style={S.metaBold}>Passage terrain : </Text>
            {data.date_formatee}
          </Text>
          <Text style={S.metaSep}>|</Text>
          <Text style={S.metaText}>
            <Text style={S.metaBold}>Paiement prévu : </Text>
            {data.date_paiement_formatee}
          </Text>
          <Text style={S.metaSep}>|</Text>
          <Text style={S.metaText}>
            <Text style={S.metaBold}>Responsable Régie : </Text>
            {responsable}
          </Text>
        </View>

        {/* 1. Bilan */}
        <Text style={S.section}>1. BILAN DES OPÉRATIONS DU JOUR ET ÉTAT D&apos;AVANCEMENT</Text>
        {data.campagnes.map((c) => (
          <View key={c.id_campagne} wrap={false}>
            {!uneSeuleCampagne && <Text style={S.campagneTitre}>{c.nom_campagne}</Text>}
            <BilanCampagne c={c} date={data.date} />
          </View>
        ))}
        <Puce>
          <Text style={S.gras}>Modalité de règlement : </Text>
          Paiement prévu le {data.date_paiement_formatee.toLowerCase()}
          {totaux.nb_a_payer === 0
            ? " — aucun montant à décaisser."
            : tarif !== null
              ? `, au tarif unitaire de ${formatMoney(tarif)} (${deuxChiffres(totaux.nb_a_payer)} × ${formatMoney(tarif)} = ${formatMoney(totaux.total_a_payer)}).`
              : `, selon le montant de chaque paiement (total : ${formatMoney(totaux.total_a_payer)}).`}
        </Puce>
        {totaux.nb_non_generes > 0 && (
          <Puce>
            <Text style={S.gras}>À régulariser : </Text>
            {deuxChiffres(totaux.nb_non_generes)} conducteur{totaux.nb_non_generes > 1 ? "s" : ""} sans paiement
            généré (vérification du matériel à faire), non compté{totaux.nb_non_generes > 1 ? "s" : ""} dans ce
            décompte.
          </Puce>
        )}

        {/* 2. Liste nominative */}
        <Text style={[S.section, { marginTop: 10 }]}>
          2. LISTE NOMINATIVE DES CONDUCTEURS À PAYER DEMAIN ({data.date_paiement_formatee.toUpperCase()})
        </Text>
        <View style={S.table}>
          <View style={S.headRow} fixed>
            <Text style={[S.cell, S.th, S.colN]}>N°</Text>
            <Text style={[S.cell, S.th, S.colNom]}>Nom &amp; Prénoms du conducteur</Text>
            <Text style={[S.cell, S.th, S.colCampagne]}>Campagne</Text>
            <Text style={[S.cell, S.th, S.colStatut]}>Statut / Échéance</Text>
            <Text style={[S.cell, S.th, S.colMontant]}>Montant</Text>
          </View>
          {lignes.map(({ p, c }, i) => (
            <View key={`${c.id_campagne}-${p.id_prestataire}`} style={S.row} wrap={false}>
              <Text style={[S.cell, S.colN]}>{deuxChiffres(i + 1)}</Text>
              <Text style={[S.cell, S.colNom]}>
                {`${(p.nom || "").toUpperCase()} ${p.prenom || ""}`.trim()}
              </Text>
              <Text style={[S.cell, S.colCampagne]}>{c.nom_campagne}</Text>
              <Text style={[S.cell, S.colStatut]}>{libelleStatut(p, data.date_paiement)}</Text>
              <Text style={[S.cell, S.colMontant, S.gras]}>
                {p.statut_decompte === "A_PAYER" ? formatMoney(p.montant_a_payer) : "—"}
              </Text>
            </View>
          ))}
          <View style={S.totalRow} wrap={false}>
            <Text style={[S.cell, S.colN, S.gras]}>TOTAL</Text>
            <Text style={[S.cell, S.colNom, S.gras]}>
              TOTAL GÉNÉRAL À DÉCAISSER ({deuxChiffres(totaux.nb_a_payer)} CONDUCTEUR{totaux.nb_a_payer > 1 ? "S" : ""})
            </Text>
            <Text style={[S.cell, S.colCampagne]}>
              Avancement : {deuxChiffres(totaux.total_fait)}
              {totaux.total_prevu > 0 ? ` / ${totaux.total_prevu}` : ""}
            </Text>
            <Text style={[S.cell, S.colStatut]}>
              {tarif !== null && totaux.nb_a_payer > 0
                ? `${deuxChiffres(totaux.nb_a_payer)} × ${formatMoney(tarif)}`
                : ""}
            </Text>
            <Text style={[S.cell, S.colMontant, S.gras]}>{formatMoney(totaux.total_a_payer)}</Text>
          </View>
        </View>

        <Text style={S.arrete}>
          Arrêté le présent décompte à la somme totale de :{" "}
          <Text style={S.gras}>
            {formatMoney(totaux.total_a_payer)} ({totalLettres})
          </Text>
          .
        </Text>

        {/* 3. Signatures */}
        <View wrap={false}>
          <Text style={S.section}>3. VALIDATION ET SIGNATURES</Text>
          <View style={S.signatures}>
            <View style={S.signCase}>
              <Text style={S.signTitre}>LE COMPTABLE</Text>
              <View style={S.signZone}>
                <Text style={S.signIndice}>Signature</Text>
                <Text> </Text>
              </View>
            </View>
            <View style={S.signCase}>
              <Text style={S.signTitre}>LA CONTRÔLEUSE</Text>
              <View style={S.signZone}>
                <Text style={S.signIndice}>Signature</Text>
                <Text> </Text>
              </View>
            </View>
            <View style={S.signCaseLast}>
              <Text style={S.signTitre}>LA DIRECTRICE</Text>
              <View style={S.signZone}>
                <Text style={S.signIndice}>Signature &amp; Cachet</Text>
                <Text style={S.signNom}>{NOM_DIRECTRICE}</Text>
              </View>
            </View>
          </View>
        </View>

        <Text
          style={S.footer}
          fixed
          render={({ pageNumber, totalPages }) =>
            `CampTrack — Décompte du ${jourComplet(data.date)}${totalPages > 1 ? ` — page ${pageNumber} / ${totalPages}` : ""}`
          }
        />
      </Page>
    </Document>
  );
}
