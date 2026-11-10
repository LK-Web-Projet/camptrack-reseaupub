import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireRoles } from "@/lib/middleware/authMiddleware";
import { ROLES } from "@/lib/permissions";
import { handleApiError } from "@/lib/utils/errorHandler";
import { Prisma } from "@prisma/client";
import { conditionPrestataireActif, conditionPrestatairePassif, enrichirStatutActivite } from "@/lib/business/statutActivite";
import * as XLSX from "xlsx";
import { conditionPrestataireDuService } from "@/lib/business/servicesPrestataire";

// GET /api/prestataires/export - Exporter les prestataires en Excel (.xlsx) avec respect des filtres
export async function GET(request: NextRequest) {
  try {
    const authCheck = await requireRoles(request, ROLES.prestataires.export);
    if (!authCheck.ok) return authCheck.response;
    const avecMomo = authCheck.roleContext
      ? authCheck.roleContext.hasPermission("prestataires.export_momo")
      : (ROLES.prestataires.export_momo as readonly string[]).includes(authCheck.user.type_user);

    const { searchParams } = new URL(request.url);

    const search = searchParams.get("search");
    const disponible = searchParams.get("disponible");
    const contratValide = searchParams.get("contratValide");
    const serviceId = searchParams.get("serviceId");
    const campagne = searchParams.get("campagne");
    const dateDebut = searchParams.get("dateDebut");
    const dateFin = searchParams.get("dateFin");
    const statutActivite = searchParams.get("statutActivite") || searchParams.get("statut");

    // Construction du filtre WHERE
    const where: Prisma.PrestataireWhereInput = {};

    if (disponible !== null && disponible !== undefined && disponible !== "") {
      if (disponible === "true") where.disponible = true;
      if (disponible === "false") where.disponible = false;
    }

    if (contratValide !== null && contratValide !== undefined && contratValide !== "") {
      if (contratValide === "true") where.contrat_valide = true;
      if (contratValide === "false") where.contrat_valide = false;
    }

    if (serviceId) {
      where.AND = [conditionPrestataireDuService(serviceId)];
    }

    if (search) {
      where.OR = [
        { nom: { contains: search, mode: "insensitive" } },
        { prenom: { contains: search, mode: "insensitive" } },
        { contact: { contains: search, mode: "insensitive" } },
        { marque: { contains: search, mode: "insensitive" } },
        { couleur: { contains: search, mode: "insensitive" } },
        { modele: { contains: search, mode: "insensitive" } },
        { plaque: { contains: search, mode: "insensitive" } },
        { id_verification: { contains: search, mode: "insensitive" } },
        { service: { nom: { contains: search, mode: "insensitive" } } },
      ];
    }

    if (campagne) {
      where.affectations = {
        some: {
          id_campagne: campagne,
        },
      };
    }

    if (dateDebut || dateFin) {
      where.affectations = where.affectations || { some: {} };
      // @ts-expect-error -- Complex relation filtering
      where.affectations.some.campagne = {
        AND: [
          dateDebut ? { date_debut: { gte: new Date(dateDebut) } } : {},
          dateFin ? { date_fin: { lte: new Date(dateFin) } } : {},
        ].filter((obj) => Object.keys(obj).length > 0),
      };
    }

    if (statutActivite === "ACTIF" || statutActivite === "PASSIF") {
      const condition = statutActivite === "ACTIF" ? conditionPrestataireActif() : conditionPrestatairePassif();
      where.AND = Array.isArray(where.AND) ? [...where.AND, condition] : where.AND ? [where.AND, condition] : [condition];
    }

    // Récupération de tous les prestataires correspondants
    const rawPrestataires = await prisma.prestataire.findMany({
      where,
      include: {
        service: {
          select: {
            id_service: true,
            nom: true,
          },
        },
        services_secondaires: {
          select: { service: { select: { nom: true } } },
        },
        affectations: {
          take: 1,
          orderBy: {
            date_creation: "desc",
          },
          select: {
            date_creation: true,
            date_fin: true,
            campagne: {
              select: {
                id_campagne: true,
                nom_campagne: true,
                date_debut: true,
                date_fin: true,
                status: true,
              },
            },
          },
        },
      },
      orderBy: { nom: "asc" },
    });

    // Identification des prestataires actifs
    let idsActifs: Set<string>;
    if (statutActivite === "ACTIF" || statutActivite === "PASSIF") {
      idsActifs = new Set(statutActivite === "ACTIF" ? rawPrestataires.map((p) => p.id_prestataire) : []);
    } else {
      // Même filtre + condition Actif, plutôt qu'une liste `in` de tous les identifiants exportés
      // (Postgres refuse une requête au-delà de 32 767 paramètres).
      const actifs = await prisma.prestataire.findMany({
        where: { AND: [where, conditionPrestataireActif()] },
        select: { id_prestataire: true },
      });
      idsActifs = new Set(actifs.map((p) => p.id_prestataire));
    }

    const prestataires = rawPrestataires.map((p) =>
      enrichirStatutActivite(p, idsActifs.has(p.id_prestataire))
    );

    // Formatage des lignes pour Excel
    const rows = prestataires.map((p) => {
      const dateDerniere = p.derniere_campagne_date
        ? new Date(p.derniere_campagne_date).toLocaleDateString("fr-FR")
        : "—";
      const dateCreation = p.created_at
        ? new Date(p.created_at).toLocaleDateString("fr-FR")
        : "—";

      return {
        "ID Vérif": p.id_verification ? `#${p.id_verification}` : "—",
        "Nom": p.nom || "—",
        "Prénom": p.prenom || "—",
        "Nom complet": `${p.nom} ${p.prenom}`.trim(),
        "Contact": p.contact || "—",
        "Service principal": p.service?.nom || "—",
        "Services secondaires": p.services_secondaires.map((s) => s.service.nom).join(", ") || "—",
        "Statut Activité": p.statut_activite === "ACTIF" ? "Actif (< 3 mois)" : "Passif (≥ 3 mois)",
        "Jours Inactivité": p.jours_inactivite === 0 ? "0 (En cours / Récent)" : p.jours_inactivite ?? "—",
        "Disponibilité": p.disponible ? "Disponible" : "Indisponible",
        "Contrat": p.contrat_valide === true ? "Validé" : p.contrat_valide === false ? "Non validé" : "Non renseigné",
        "Dernière Campagne": p.derniere_campagne_nom || "Aucune",
        "Date Dernière Campagne": dateDerniere,
        "Plaque": p.plaque || "—",
        "Marque": p.marque || "—",
        "Modèle": p.modele || "—",
        "Couleur": p.couleur || "—",
        "Type Panneau": p.type_panneau || "—",
        "Équipé GPS": p.equipe_gps === true ? "Oui" : p.equipe_gps === false ? "Non" : "—",
        "État Véhicule (/5)": p.etat_vehicule !== null && p.etat_vehicule !== undefined ? p.etat_vehicule : "—",
        "Score Prestataire (/5)": p.score !== null && p.score !== undefined ? p.score : "—",
        ...(avecMomo && {
          "Numéro MoMo": p.numero_momo || "—",
          "Nom Compte MoMo": p.nom_compte_momo || "—",
        }),
        "Date Enregistrement": dateCreation,
      };
    });

    // Construction du classeur Excel
    const wb = XLSX.utils.book_new();
    const ws = XLSX.utils.json_to_sheet(rows);

    // Ajustement des largeurs de colonnes
    ws["!cols"] = [
      { wch: 12 }, // ID Vérif
      { wch: 18 }, // Nom
      { wch: 18 }, // Prénom
      { wch: 25 }, // Nom complet
      { wch: 16 }, // Contact
      { wch: 18 }, // Service
      { wch: 20 }, // Statut Activité
      { wch: 20 }, // Jours Inactivité
      { wch: 14 }, // Disponibilité
      { wch: 14 }, // Contrat
      { wch: 28 }, // Dernière Campagne
      { wch: 22 }, // Date Dernière Campagne
      { wch: 14 }, // Plaque
      { wch: 14 }, // Marque
      { wch: 14 }, // Modèle
      { wch: 14 }, // Couleur
      { wch: 16 }, // Type Panneau
      { wch: 12 }, // Équipé GPS
      { wch: 18 }, // État Véhicule
      { wch: 20 }, // Score Prestataire
      ...(avecMomo ? [
        { wch: 18 }, // Numéro MoMo
        { wch: 22 }, // Nom Compte MoMo
      ] : []),
      { wch: 20 }, // Date Enregistrement
    ];

    XLSX.utils.book_append_sheet(wb, ws, "Prestataires");

    // Feuille de synthèse
    const countTotal = prestataires.length;
    const countActifs = prestataires.filter((p) => p.statut_activite === "ACTIF").length;
    const countPassifs = countTotal - countActifs;
    const countDispos = prestataires.filter((p) => p.disponible).length;
    const countIndispos = countTotal - countDispos;

    const summaryRows = [
      { "Paramètre": "Date de l'export", "Valeur": new Date().toLocaleString("fr-FR") },
      { "Paramètre": "Filtre statut activité", "Valeur": statutActivite || "Tous (Actifs & Passifs)" },
      { "Paramètre": "Filtre recherche", "Valeur": search || "Aucune" },
      { "Paramètre": "Total prestataires exportés", "Valeur": countTotal },
      { "Paramètre": "Prestataires Actifs (< 3 mois)", "Valeur": countActifs },
      { "Paramètre": "Prestataires Passifs (≥ 3 mois)", "Valeur": countPassifs },
      { "Paramètre": "Prestataires Disponibles", "Valeur": countDispos },
      { "Paramètre": "Prestataires Indisponibles", "Valeur": countIndispos },
    ];
    const wsSummary = XLSX.utils.json_to_sheet(summaryRows);
    wsSummary["!cols"] = [{ wch: 32 }, { wch: 35 }];
    XLSX.utils.book_append_sheet(wb, wsSummary, "Synthèse");

    const buffer = XLSX.write(wb, { type: "buffer", bookType: "xlsx" });

    // Traçabilité : si une liste de prestataires circule un jour, on sait qui l'a exportée et quand.
    await prisma.auditLog.create({
      data: {
        user_id: authCheck.user.id_user,
        action: "EXPORT_PRESTATAIRES",
        ressource: "PRESTATAIRES",
        details: {
          nombre: countTotal,
          avec_momo: avecMomo,
          filtres: Object.fromEntries(searchParams.entries()),
        },
        ip_address: request.headers.get("x-forwarded-for") || request.headers.get("x-real-ip") || "unknown",
      },
    });

    const today = new Date().toISOString().slice(0, 10);
    // Seules les deux valeurs connues vont dans le nom : le paramètre brut finirait tel quel dans l'en-tête HTTP.
    const suffix = statutActivite === "ACTIF" || statutActivite === "PASSIF" ? `_${statutActivite.toLowerCase()}` : "";
    const filename = `prestataires${suffix}_export_${today}.xlsx`;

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
