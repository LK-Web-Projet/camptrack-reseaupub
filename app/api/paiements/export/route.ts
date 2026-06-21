import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireRoles } from "@/lib/middleware/authMiddleware";
import { ROLES } from "@/lib/permissions";
import { handleApiError } from "@/lib/utils/errorHandler";
import * as XLSX from "xlsx";

// GET /api/paiements/export - Exporter tous les paiements (avec filtres) en Excel
export async function GET(request: NextRequest) {
  try {
    const authCheck = await requireRoles(request, ROLES.paiements.lecture);
    if (!authCheck.ok) return authCheck.response;

    const { searchParams } = new URL(request.url);

    // Récupérer les filtres (mêmes que la liste)
    const id_campagne = searchParams.get("id_campagne") || undefined;
    const id_prestataire = searchParams.get("id_prestataire") || undefined;
    const statut = searchParams.get("statut") || undefined;
    const search = searchParams.get("search")?.trim() || "";
    const campagneSearch = searchParams.get("campagne")?.trim() || "";
    const dateDebut = searchParams.get("date_debut") || "";
    const dateFin = searchParams.get("date_fin") || "";

    // Construire le filtre WHERE
    const baseWhere: Record<string, unknown> = {};
    if (id_campagne) baseWhere.id_campagne = id_campagne;
    if (id_prestataire) baseWhere.id_prestataire = id_prestataire;
    if (statut && statut !== "all") baseWhere.statut = statut;

    if (dateDebut || dateFin) {
      baseWhere.created_at = {
        ...(dateDebut ? { gte: new Date(dateDebut) } : {}),
        ...(dateFin ? { lte: new Date(`${dateFin}T23:59:59.999Z`) } : {}),
      };
    }

    const orConditions: object[] = [];
    if (search) {
      orConditions.push(
        { affectation: { prestataire: { nom: { contains: search, mode: "insensitive" as const } } } },
        { affectation: { prestataire: { prenom: { contains: search, mode: "insensitive" as const } } } },
        { affectation: { prestataire: { contact: { contains: search, mode: "insensitive" as const } } } },
        { affectation: { campagne: { nom_campagne: { contains: search, mode: "insensitive" as const } } } },
        { affectation: { campagne: { client: { nom: { contains: search, mode: "insensitive" as const } } } } }
      );
    }
    if (campagneSearch) {
      orConditions.push({
        affectation: { campagne: { nom_campagne: { contains: campagneSearch, mode: "insensitive" as const } } },
      });
    }

    const where =
      orConditions.length > 0 ? { ...baseWhere, OR: orConditions } : baseWhere;

    // Récupérer TOUS les paiements (sans pagination)
    const paiements = await prisma.paiementPrestataire.findMany({
      where,
      include: {
        transactions: {
          orderBy: { date_transaction: "asc" },
        },
        affectation: {
          select: {
            date_creation: true,
            date_fin: true,
            status: true,
            campagne: {
              select: {
                nom_campagne: true,
                date_debut: true,
                date_fin: true,
                type_campagne: true,
                client: {
                  select: {
                    nom: true,
                    entreprise: true,
                    type_client: true,
                  },
                },
              },
            },
            prestataire: {
              include: {
                service: {
                  select: { nom: true },
                },
              },
            },
          },
        },
      },
      orderBy: { created_at: "desc" },
    });

    // ─── Helpers ───────────────────────────────────────────────────────────────
    const fmtMoney = (v: number) =>
      new Intl.NumberFormat("fr-FR", {
        style: "currency",
        currency: "XOF",
        minimumFractionDigits: 0,
      }).format(v);

    const fmtDate = (d: Date | string | null | undefined): string => {
      if (!d) return "—";
      return new Date(d).toLocaleDateString("fr-FR");
    };

    const statutLabel: Record<string, string> = {
      EN_ATTENTE: "En attente",
      PARTIEL: "Partiel",
      PAYE: "Payé",
      ANNULE: "Annulé",
    };

    const typePaiementLabel: Record<string, string> = {
      INSTALLATION: "Installation",
      DESINSTALLATION: "Désinstallation",
      AUTRE: "Autre",
    };

    // ─── Construire les lignes ──────────────────────────────────────────────────
    const rows: Record<string, string | number>[] = [];

    for (const p of paiements) {
      const prest = p.affectation.prestataire;
      const camp = p.affectation.campagne;
      const totalPaye = p.transactions.reduce((s, t) => s + t.montant, 0);
      const resteAPayer = Math.max(0, p.paiement_final - totalPaye);

      // Ligne principale du paiement
      const baseRow: Record<string, string | number> = {
        "Nom Prestataire": `${prest.nom} ${prest.prenom}`,
        "Contact Prestataire": prest.contact,
        Service: prest.service?.nom ?? "—",
        "Nom Campagne": camp.nom_campagne,
        "Client / Annonceur": camp.client?.entreprise || camp.client?.nom || "—",
        "Type Client": camp.client?.type_client ?? "—",
        "Type Campagne": camp.type_campagne ?? "—",
        "Début Campagne": fmtDate(camp.date_debut),
        "Fin Campagne": fmtDate(camp.date_fin),
        "Motif / Type Paiement": typePaiementLabel[p.type] ?? p.type,
        "Montant de base (XOF)": p.paiement_base,
        "Sanctions / Pénalités (XOF)": p.sanction_montant,
        "Montant Net (XOF)": p.paiement_final,
        "Total Payé (XOF)": totalPaye,
        "Reste à Payer (XOF)": resteAPayer,
        "Statut Paiement": statutLabel[p.statut] ?? p.statut,
        "Date Création Paiement": fmtDate(p.created_at),
        "Date Paiement Enregistrée": fmtDate(p.date_paiement || (p.transactions.length > 0 ? p.transactions[p.transactions.length - 1].date_transaction : undefined)),
        "Date Dernier Paiement":
          p.transactions.length > 0
            ? fmtDate(p.transactions[p.transactions.length - 1].date_transaction)
            : fmtDate(p.date_paiement),
        "Nb Transactions": p.transactions.length,
        "Détail Transactions": p.transactions
          .map(
            (t, i) =>
              `T${i + 1}: ${fmtMoney(t.montant)} le ${fmtDate(t.date_transaction)}${t.moyen_paiement ? ` (${t.moyen_paiement})` : ""}${t.reference ? ` - Réf: ${t.reference}` : ""}${t.note ? ` | Note: ${t.note}` : ""}`
          )
          .join(" | ") || "—",
      };

      rows.push(baseRow);
    }

    // ─── Créer le workbook Excel ────────────────────────────────────────────────
    const wb = XLSX.utils.book_new();
    const ws = XLSX.utils.json_to_sheet(rows, { cellDates: false });

    // Largeur des colonnes
    const colWidths = [
      { wch: 25 }, // Nom Prestataire
      { wch: 16 }, // Contact
      { wch: 16 }, // Service
      { wch: 28 }, // Nom Campagne
      { wch: 22 }, // Client
      { wch: 12 }, // Type Client
      { wch: 12 }, // Type Campagne
      { wch: 14 }, // Début Campagne
      { wch: 14 }, // Fin Campagne
      { wch: 20 }, // Motif / Type Paiement
      { wch: 20 }, // Montant de base
      { wch: 22 }, // Sanctions
      { wch: 18 }, // Montant Net
      { wch: 18 }, // Total Payé
      { wch: 18 }, // Reste à Payer
      { wch: 16 }, // Statut
      { wch: 22 }, // Date Création
      { wch: 22 }, // Date Paiement Enregistrée
      { wch: 22 }, // Date Dernier Paiement
      { wch: 16 }, // Nb Transactions
      { wch: 60 }, // Détail Transactions
    ];
    ws["!cols"] = colWidths;

    XLSX.utils.book_append_sheet(wb, ws, "Paiements");

    // ─── Feuille résumé des transactions détaillées ─────────────────────────────
    const txRows: Record<string, string | number>[] = [];
    for (const p of paiements) {
      const prest = p.affectation.prestataire;
      const camp = p.affectation.campagne;
      for (const t of p.transactions) {
        txRows.push({
          "Nom Prestataire": `${prest.nom} ${prest.prenom}`,
          "Contact Prestataire": prest.contact,
          "Nom Campagne": camp.nom_campagne,
          "Client / Annonceur": camp.client?.entreprise || camp.client?.nom || "—",
          "Motif / Type Paiement": typePaiementLabel[p.type] ?? p.type,
          "Statut Paiement": statutLabel[p.statut] ?? p.statut,
          "Montant Transaction (XOF)": t.montant,
          "Date Transaction": fmtDate(t.date_transaction),
          "Moyen de Paiement": t.moyen_paiement ?? "—",
          Référence: t.reference ?? "—",
          Note: t.note ?? "—",
        });
      }
    }

    if (txRows.length > 0) {
      const wsTx = XLSX.utils.json_to_sheet(txRows);
      wsTx["!cols"] = [
        { wch: 25 }, { wch: 16 }, { wch: 28 }, { wch: 22 },
        { wch: 20 }, { wch: 16 }, { wch: 22 }, { wch: 18 },
        { wch: 20 }, { wch: 20 }, { wch: 30 },
      ];
      XLSX.utils.book_append_sheet(wb, wsTx, "Transactions");
    }

    // ─── Convertir en buffer et retourner ──────────────────────────────────────
    const buffer = XLSX.write(wb, { type: "buffer", bookType: "xlsx" });

    const today = new Date().toISOString().slice(0, 10);
    const filename = `paiements_export_${today}.xlsx`;

    return new NextResponse(buffer, {
      status: 200,
      headers: {
        "Content-Type":
          "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "Content-Disposition": `attachment; filename="${filename}"`,
        "Content-Length": String(buffer.length),
      },
    });
  } catch (error) {
    return handleApiError(error);
  }
}
