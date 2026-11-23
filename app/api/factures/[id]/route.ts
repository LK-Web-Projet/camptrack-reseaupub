import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requirePermission } from "@/lib/middleware/authMiddleware";
import { verifierPaiementsAssociables } from "@/lib/business/factureAssociation";
import { handleApiError, AppError } from "@/lib/utils/errorHandler";
import { deleteFromCloudinary } from "@/lib/cloudinary";

// GET /api/factures/[id] - Détail d'une facture
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const authCheck = await requirePermission(request, "factures.lecture");
    if (!authCheck.ok) return authCheck.response;

    const { id } = await params;

    const facture = await prisma.facture.findUnique({
      where: { id_facture: id },
      include: {
        paiements_prestataire: {
          include: {
            affectation: {
              select: {
                campagne: {
                  select: {
                    id_campagne: true,
                    nom_campagne: true,
                    numero_campagne: true,
                    service: { select: { nom: true } },
                    client: { select: { nom: true, entreprise: true } },
                  },
                },
                prestataire: {
                  select: {
                    id_prestataire: true,
                    nom: true,
                    prenom: true,
                    contact: true,
                    plaque: true,
                  },
                },
              },
            },
          },
        },
        paiements_superviseur: {
          include: {
            campagne: {
              select: {
                id_campagne: true,
                nom_campagne: true,
              },
            },
            superviseur: {
              select: {
                id_user: true,
                nom: true,
                prenom: true,
              },
            },
          },
        },
      },
    });

    if (!facture) {
      throw new AppError("Facture introuvable", 404);
    }

    return NextResponse.json({ facture });
  } catch (error) {
    return handleApiError(error);
  }
}

// PATCH /api/factures/[id] - Modifier une facture ou ses associations
export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const authCheck = await requirePermission(request, "factures.ecriture");
    if (!authCheck.ok) return authCheck.response;

    const { id } = await params;
    const body = await request.json();

    const existing = await prisma.facture.findUnique({
      where: { id_facture: id },
    });

    if (!existing) {
      throw new AppError("Facture introuvable", 404);
    }

    const {
      numero_facture,
      date_facture,
      montant_total,
      fournisseur_nom,
      fichier_url,
      description,
      ajouter_paiement_ids,
      retirer_paiement_ids,
      ajouter_paiement_superviseur_ids,
      retirer_paiement_superviseur_ids,
    } = body;

    if (numero_facture && numero_facture.trim() !== existing.numero_facture) {
      const duplicate = await prisma.facture.findUnique({
        where: { numero_facture: numero_facture.trim() },
      });
      if (duplicate) {
        throw new AppError(`Une facture avec le numéro "${numero_facture.trim()}" existe déjà`, 409);
      }
    }

    const updated = await prisma.$transaction(async (tx) => {
      const updateData: Record<string, unknown> = {};
      if (numero_facture !== undefined) updateData.numero_facture = numero_facture.trim();
      if (date_facture !== undefined) updateData.date_facture = new Date(date_facture);
      if (montant_total !== undefined) updateData.montant_total = montant_total;
      if (fournisseur_nom !== undefined) updateData.fournisseur_nom = fournisseur_nom?.trim() || null;
      if (fichier_url !== undefined) updateData.fichier_url = fichier_url || null;
      if (description !== undefined) updateData.description = description?.trim() || null;

      const f = await tx.facture.update({
        where: { id_facture: id },
        data: updateData,
      });

      const ajouts = await verifierPaiementsAssociables(tx, id, ajouter_paiement_ids, ajouter_paiement_superviseur_ids);

      // Gérer associations prestataires
      if (ajouts.prestataires.length > 0) {
        await tx.paiementPrestataire.updateMany({
          where: { id_paiement: { in: ajouts.prestataires }, OR: [{ id_facture: null }, { id_facture: id }] },
          data: { id_facture: id },
        });
      }
      if (Array.isArray(retirer_paiement_ids) && retirer_paiement_ids.length > 0) {
        await tx.paiementPrestataire.updateMany({
          where: { id_paiement: { in: retirer_paiement_ids }, id_facture: id },
          data: { id_facture: null },
        });
      }

      // Gérer associations superviseurs
      if (ajouts.superviseurs.length > 0) {
        await tx.paiementSuperviseur.updateMany({
          where: { id_paiement_superviseur: { in: ajouts.superviseurs }, OR: [{ id_facture: null }, { id_facture: id }] },
          data: { id_facture: id },
        });
      }
      if (Array.isArray(retirer_paiement_superviseur_ids) && retirer_paiement_superviseur_ids.length > 0) {
        await tx.paiementSuperviseur.updateMany({
          where: { id_paiement_superviseur: { in: retirer_paiement_superviseur_ids }, id_facture: id },
          data: { id_facture: null },
        });
      }

      return f;
    });

    return NextResponse.json({
      message: "Facture mise à jour avec succès",
      facture: updated,
    });
  } catch (error) {
    return handleApiError(error);
  }
}

// DELETE /api/factures/[id] - Dissocier les paiements et supprimer la facture
export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const authCheck = await requirePermission(request, "factures.suppression");
    if (!authCheck.ok) return authCheck.response;

    const { id } = await params;

    const existing = await prisma.facture.findUnique({
      where: { id_facture: id },
    });

    if (!existing) {
      throw new AppError("Facture introuvable", 404);
    }

    // Supprimer le fichier Cloudinary si présent (silencieux si échec)
    if (existing.fichier_url) {
      try {
        const isPdf = existing.fichier_url.toLowerCase().endsWith(".pdf");
        await deleteFromCloudinary(existing.fichier_url, isPdf ? "raw" : "image");
      } catch (e) {
        console.warn("Échec suppression Cloudinary pour facture:", e);
      }
    }

    // Supprimer la facture (les relations SetNull détachent automatiquement les paiements)
    await prisma.facture.delete({
      where: { id_facture: id },
    });

    return NextResponse.json({
      message: "Facture supprimée et paiements dissociés avec succès",
    });
  } catch (error) {
    return handleApiError(error);
  }
}

