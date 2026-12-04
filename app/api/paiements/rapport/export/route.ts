import { NextRequest, NextResponse } from "next/server";
import * as XLSX from "xlsx";
import { prisma } from "@/lib/prisma";
import { requirePermission } from "@/lib/middleware/authMiddleware";
import { handleApiError, AppError } from "@/lib/utils/errorHandler";
import { bornesJourBenin } from "@/lib/utils/dateHeureBenin";
import { chargerDonneesRapportPaiements, construireRapportPaiements, type StatutLigneRapport } from "@/lib/business/rapportPaiements";

// Montants écrits en vrais nombres (sommes et filtres possibles dans Excel), affichés "150 000"
// grâce au format de cellule appliqué plus bas.
const fmtMoney = (v: number) => Math.round(v);
const FORMAT_MONTANT = "#,##0";
/** Colonnes de montants (0 = "N°") : à payer sup., payé sup., payé prestataires, total. */
const COLONNES_MONTANT = [7, 8, 9, 10];

/** "2026-11-03" → "03/11/2026". */
const jourFr = (jour: string) => jour.split("-").reverse().join("/");

const LIBELLE_STATUT: Record<StatutLigneRapport, string> = {
  PAYE: "Payé",
  PARTIEL: "Partiel",
  EN_ATTENTE: "En attente",
};

// GET /api/paiements/rapport/export?date_debut=AAAA-MM-JJ&date_fin=AAAA-MM-JJ - version Excel du
// même rapport que GET /api/paiements/rapport (une feuille, regroupée par campagne mère).
export async function GET(request: NextRequest) {
  try {
    const authCheck = await requirePermission(request, "paiements.export");
    if (!authCheck.ok) return authCheck.response;

    const { searchParams } = new URL(request.url);
    const dateDebutParam = searchParams.get("date_debut");
    const dateFinParam = searchParams.get("date_fin");
    if (!dateDebutParam || !dateFinParam) {
      throw new AppError("date_debut et date_fin sont requis (AAAA-MM-JJ)", 400);
    }
    const bornesDebut = bornesJourBenin(dateDebutParam);
    const bornesFin = bornesJourBenin(dateFinParam);
    if (!bornesDebut || !bornesFin) throw new AppError("Dates invalides (attendu AAAA-MM-JJ)", 400);
    if (bornesFin.fin < bornesDebut.debut) throw new AppError("date_fin doit être après date_debut", 400);

    const { campagnes, nomsRacinesHorsPeriode } = await chargerDonneesRapportPaiements(
      prisma,
      bornesDebut.debut,
      bornesFin.fin
    );
    const rapport = construireRapportPaiements(
      campagnes,
      { debut: dateDebutParam, fin: dateFinParam },
      nomsRacinesHorsPeriode
    );

    const entetes = [
      "N°",
      "Campagne",
      "Motif du paiement",
      "Nb prestataires ayant travaillé",
      "Nb prestataires payés",
      "Restants à payer",
      "Nom du superviseur",
      "Montant à payer au superviseur",
      "Montant payé au superviseur",
      "Montant payé aux prestataires",
      "TOTAL",
      "Statut",
    ];
    const lignesFeuille: (string | number)[][] = [
      [`État des paiements des prestataires et superviseurs — du ${jourFr(dateDebutParam)} au ${jourFr(dateFinParam)}`],
      [],
      entetes,
    ];

    let n = 1;
    for (const groupe of rapport.groupes) {
      for (const ligne of groupe.lignes) {
        lignesFeuille.push([
          n++,
          groupe.nom_campagne,
          ligne.nom_campagne,
          ligne.nb_prestataires,
          ligne.nb_payes,
          ligne.nb_restants,
          ligne.superviseur ? `${ligne.superviseur.nom} ${ligne.superviseur.prenom}` : "—",
          fmtMoney(ligne.montant_a_payer_superviseur),
          fmtMoney(ligne.montant_paye_superviseur),
          fmtMoney(ligne.montant_paye_prestataires),
          fmtMoney(ligne.total),
          LIBELLE_STATUT[ligne.statut],
        ]);
      }
      const st = groupe.sous_total;
      lignesFeuille.push([
        "",
        `Sous-total ${groupe.nom_campagne} (${groupe.lignes.length} campagne${groupe.lignes.length > 1 ? "s" : ""})`,
        "",
        st.nb_prestataires,
        st.nb_payes,
        st.nb_restants,
        "",
        fmtMoney(st.montant_a_payer_superviseur),
        fmtMoney(st.montant_paye_superviseur),
        fmtMoney(st.montant_paye_prestataires),
        fmtMoney(st.total),
        "",
      ]);
    }

    const tg = rapport.total_general;
    lignesFeuille.push(
      [],
      [
        "",
        "TOTAL GÉNÉRAL",
        "",
        tg.nb_prestataires,
        tg.nb_payes,
        tg.nb_restants,
        "",
        fmtMoney(tg.montant_a_payer_superviseur),
        fmtMoney(tg.montant_paye_superviseur),
        fmtMoney(tg.montant_paye_prestataires),
        fmtMoney(tg.total),
        "",
      ]
    );

    const wb = XLSX.utils.book_new();
    const ws = XLSX.utils.aoa_to_sheet(lignesFeuille);
    for (let r = 0; r < lignesFeuille.length; r++) {
      for (const c of COLONNES_MONTANT) {
        const cellule = ws[XLSX.utils.encode_cell({ r, c })];
        if (cellule && cellule.t === "n") cellule.z = FORMAT_MONTANT;
      }
    }
    ws["!cols"] = [
      { wch: 5 }, { wch: 28 }, { wch: 32 }, { wch: 14 }, { wch: 14 }, { wch: 12 },
      { wch: 20 }, { wch: 18 }, { wch: 18 }, { wch: 18 }, { wch: 16 }, { wch: 12 },
    ];
    ws["!merges"] = [{ s: { r: 0, c: 0 }, e: { r: 0, c: entetes.length - 1 } }];
    XLSX.utils.book_append_sheet(wb, ws, "Rapport paiements");

    const buffer = XLSX.write(wb, { type: "buffer", bookType: "xlsx" });
    const filename = `rapport_paiements_${dateDebutParam}_${dateFinParam}.xlsx`;

    return new NextResponse(buffer, {
      status: 200,
      headers: {
        "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "Content-Disposition": `attachment; filename="${filename}"`,
        "Content-Length": String(buffer.length),
      },
    });
  } catch (error) {
    return handleApiError(error);
  }
}
