import { NextRequest, NextResponse } from "next/server";
import { requireRoles } from "@/lib/middleware/authMiddleware";
import { ROLES } from "@/lib/permissions";
import { handleApiError } from "@/lib/utils/errorHandler";
import { getCampaignsForUninstallation } from "@/lib/business/uninstallation";
import { filtreCampagnesVisibles } from "@/lib/rbac/perimetreCampagnes";
import * as XLSX from "xlsx";

// GET /api/campagnes/desinstallation/export - Exporter en Excel les prestataires
// dont la mission n'a pas encore été terminée (pas de date_desinstallation).
// Query params optionnels : search (nom/prénom prestataire), id_campagne (restreindre à une campagne).
export async function GET(request: NextRequest) {
  try {
    const authCheck = await requireRoles(request, ROLES.desinstallation.lecture);
    if (!authCheck.ok) return authCheck.response;

    const { searchParams } = new URL(request.url);
    const search = searchParams.get("search")?.trim().toLowerCase() || "";
    const id_campagne = searchParams.get("id_campagne") || undefined;

    const campagnes = await getCampaignsForUninstallation(filtreCampagnesVisibles(authCheck.user));

    const fmtDate = (d: Date | string | null | undefined): string =>
      d ? new Date(d).toLocaleDateString("fr-FR") : "—";

    const rows: Record<string, string>[] = [];

    for (const campagne of campagnes) {
      if (id_campagne && campagne.id_campagne !== id_campagne) continue;

      for (const aff of campagne.affectations) {
        if (aff.date_desinstallation) continue; // uniquement les missions non terminées

        const fullName = `${aff.prestataire.nom} ${aff.prestataire.prenom}`.toLowerCase();
        if (search && !fullName.includes(search)) continue;

        rows.push({
          Nom: aff.prestataire.nom,
          Prénom: aff.prestataire.prenom,
          Contact: aff.prestataire.contact,
          Campagne: campagne.nom_campagne,
          Client: campagne.client?.entreprise || campagne.client?.nom || "—",
          "Fin de campagne": fmtDate(campagne.date_fin),
          Plaque: aff.prestataire.plaque ?? "—",
          Marque: aff.prestataire.marque ?? "—",
          Modèle: aff.prestataire.modele ?? "—",
          Couleur: aff.prestataire.couleur ?? "—",
          "Type panneau": aff.prestataire.type_panneau ?? "—",
          "Numéro Momo": aff.prestataire.numero_momo ?? "—",
          "Nom compte Momo": aff.prestataire.nom_compte_momo ?? "—",
          "Date d'affectation": fmtDate(aff.date_creation),
        });
      }
    }

    if (rows.length === 0) {
      return NextResponse.json(
        { message: "Aucun prestataire en attente de désinstallation pour ces critères" },
        { status: 404 }
      );
    }

    const wb = XLSX.utils.book_new();
    const ws = XLSX.utils.json_to_sheet(rows);
    ws["!cols"] = [
      { wch: 20 }, // Nom
      { wch: 20 }, // Prénom
      { wch: 16 }, // Contact
      { wch: 28 }, // Campagne
      { wch: 22 }, // Client
      { wch: 14 }, // Fin de campagne
      { wch: 14 }, // Plaque
      { wch: 16 }, // Marque
      { wch: 16 }, // Modèle
      { wch: 14 }, // Couleur
      { wch: 14 }, // Type panneau
      { wch: 18 }, // Numéro Momo
      { wch: 22 }, // Nom compte Momo
      { wch: 16 }, // Date d'affectation
    ];
    XLSX.utils.book_append_sheet(wb, ws, "En attente désinstallation");

    const buffer = XLSX.write(wb, { type: "buffer", bookType: "xlsx" });
    const today = new Date().toISOString().slice(0, 10);
    const filename = `desinstallation_en_attente_${today}.xlsx`;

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
