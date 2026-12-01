import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAuth, requireRoles } from "@/lib/middleware/authMiddleware";
import { ROLES } from "@/lib/permissions";
import { getUserPermissionContext } from "@/lib/rbac/service";
import { handleApiError, AppError } from "@/lib/utils/errorHandler";
import { StatutPaiement, UserType } from "@prisma/client";
import { actualiserCumulSuperviseur, joursPrevus } from "@/lib/business/paiementSuperviseur";
import { payerPaiementSuperviseurViaProforma } from "@/lib/business/paiementSuperviseurProforma";

// Changements de statut permis. Un paiement payé ou annulé est définitif : pas de retour en arrière
// (sinon un superviseur payé pourrait réapparaître « en attente » et être payé deux fois).
const TRANSITIONS_SUPERVISEUR: Record<StatutPaiement, StatutPaiement[]> = {
  [StatutPaiement.EN_ATTENTE]: [StatutPaiement.PAYE, StatutPaiement.ANNULE],
  [StatutPaiement.PARTIEL]: [StatutPaiement.PAYE],
  [StatutPaiement.PAYE]: [],
  [StatutPaiement.ANNULE]: [],
};

// GET /api/paiements-superviseur/[id]
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const authResult = await requireAuth(request);
    if (!authResult.ok || !authResult.user) return authResult.response!;

    const { id } = await params;
    const user = authResult.user;
    // Montant au niveau des jours acquis à cet instant
    await actualiserCumulSuperviseur(prisma, { idPaiement: id });
    const permCtx = await getUserPermissionContext(user.id_user);

    const isPaiementManager = permCtx.isAdmin || permCtx.hasPermission("paiements.lecture");
    const isSupervisor = user.type_user === UserType.SUPERVISEUR_CAMPAGNE;

    if (!isPaiementManager && !isSupervisor) {
      return NextResponse.json(
        { error: "Accès refusé - Rôle ou permissions insuffisants" },
        { status: 403 }
      );
    }

    const paiement = await prisma.paiementSuperviseur.findUnique({
      where: { id_paiement_superviseur: id },
      include: {
        superviseur: {
          select: {
            id_user: true,
            nom: true,
            prenom: true,
            email: true,
            contact: true,
          },
        },
        campagne: {
          select: {
            id_campagne: true,
            nom_campagne: true,
            date_debut: true,
            date_fin: true,
            status: true,
            service: {
              select: {
                id_service: true,
                nom: true,
                tarif_journalier_superviseur: true,
              },
            },
            client: {
              select: {
                id_client: true,
                nom: true,
                prenom: true,
                entreprise: true,
              },
            },
          },
        },
        facture: true,
      },
    });

    if (!paiement) {
      throw new AppError("Paiement superviseur introuvable", 404);
    }

    // Le superviseur ne peut voir que son propre paiement
    if (!isPaiementManager && isSupervisor && paiement.id_superviseur !== user.id_user) {
      return NextResponse.json(
        { error: "Accès refusé - Ce paiement ne vous appartient pas" },
        { status: 403 }
      );
    }

    return NextResponse.json({ paiement: { ...paiement, nb_jours_prevus: joursPrevus(paiement) } });
  } catch (error) {
    return handleApiError(error);
  }
}

// PATCH /api/paiements-superviseur/[id] - Mettre à jour statut/date paiement
export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const authCheck = await requireRoles(request, ROLES.paiements.ecriture);
    if (!authCheck.ok) return authCheck.response;

    const { id } = await params;
    const body = await request.json();

    const existing = await prisma.paiementSuperviseur.findUnique({
      where: { id_paiement_superviseur: id },
    });

    if (!existing) {
      throw new AppError("Paiement superviseur introuvable", 404);
    }

    const dataToUpdate: Record<string, unknown> = {};
    const nouveauStatut = body.statut as StatutPaiement | undefined;

    if (nouveauStatut !== undefined && nouveauStatut !== existing.statut) {
      if (!Object.values(StatutPaiement).includes(nouveauStatut)) {
        throw new AppError("Statut de paiement invalide", 400);
      }
      const autorises = TRANSITIONS_SUPERVISEUR[existing.statut];
      if (!autorises.includes(nouveauStatut)) {
        throw new AppError(
          existing.statut === StatutPaiement.PAYE
            ? "Ce paiement est déjà payé : son statut ne peut plus changer. Régularisez à la main si besoin."
            : existing.statut === StatutPaiement.ANNULE
              ? "Ce paiement est annulé : il ne peut plus être modifié."
              : "Changement de statut non autorisé",
          400
        );
      }
      dataToUpdate.statut = nouveauStatut;
      dataToUpdate.statut_paiement = nouveauStatut === StatutPaiement.PAYE;
    } else if (body.date_paiement !== undefined) {
      // La date de paiement n'a de sens qu'au moment où le paiement est marqué payé
      throw new AppError("La date de paiement se renseigne en marquant le paiement comme payé", 400);
    }

    if (body.description !== undefined) {
      if (body.description !== null && typeof body.description !== "string") {
        throw new AppError("Description invalide", 400);
      }
      dataToUpdate.description = body.description;
    }

    if (Object.keys(dataToUpdate).length === 0) {
      throw new AppError("Aucune modification demandée", 400);
    }

    let montantPaye = existing.montant_total;
    let idSuite: string | null = null;
    if (dataToUpdate.statut === StatutPaiement.PAYE) {
      const cashRegisterId = Number(body.cashRegisterId);
      if (!Number.isInteger(cashRegisterId) || cashRegisterId <= 0) {
        throw new AppError("Choisissez une caisse", 400);
      }
      if (body.ligneBudgetId !== undefined && typeof body.ligneBudgetId !== "string") {
        throw new AppError("Ligne de budget invalide", 400);
      }
      // Paiement des jours acquis, enregistré dans Proforma (caisse + éventuelle ligne de budget de
      // la campagne mère) ; en cours de campagne, la suite part sur un nouveau paiement.
      const { paye, suite } = await payerPaiementSuperviseurViaProforma(prisma, {
        idPaiement: id,
        datePaiement: body.date_paiement ? new Date(body.date_paiement) : existing.date_paiement ?? new Date(),
        cashRegisterId,
        comptableEmail: authCheck.user!.email as string | undefined,
        ligneBudgetId: body.ligneBudgetId || undefined,
        moyenPaiement: typeof body.moyenPaiement === "string" ? body.moyenPaiement : undefined,
        reference: typeof body.reference === "string" ? body.reference.trim() || undefined : undefined,
      });
      montantPaye = paye.montant_total;
      idSuite = suite?.id_paiement_superviseur ?? null;
      if (dataToUpdate.description !== undefined) {
        await prisma.paiementSuperviseur.update({
          where: { id_paiement_superviseur: id },
          data: { description: dataToUpdate.description as string | null },
        });
      }
    } else {
      // Écriture conditionnelle : si un collègue a changé le statut entre-temps (double-clic, deux
      // comptables), rien n'est écrit et on le signale.
      const { count } = await prisma.paiementSuperviseur.updateMany({
        where: { id_paiement_superviseur: id, statut: existing.statut },
        data: dataToUpdate,
      });
      if (count === 0) {
        throw new AppError("Ce paiement vient d'être modifié par quelqu'un d'autre. Rechargez la page.", 409);
      }
    }

    if (dataToUpdate.statut) {
      await prisma.auditLog
        .create({
          data: {
            user_id: authCheck.user!.id_user,
            action: "PAIEMENT_SUPERVISEUR_STATUT",
            ressource: "PAIEMENT",
            details: {
              id_paiement_superviseur: id,
              ancien_statut: existing.statut,
              nouveau_statut: dataToUpdate.statut as string,
              montant_total: montantPaye,
              ...(idSuite ? { paiement_suite: idSuite } : {}),
            },
          },
        })
        .catch((e: unknown) => console.error("[PAIEMENT_SUPERVISEUR] Échec de l'audit", e));
    }

    const updated = await prisma.paiementSuperviseur.findUniqueOrThrow({
      where: { id_paiement_superviseur: id },
      include: {
        superviseur: {
          select: {
            id_user: true,
            nom: true,
            prenom: true,
            email: true,
          },
        },
        campagne: {
          select: {
            id_campagne: true,
            nom_campagne: true,
          },
        },
        facture: true,
      },
    });

    return NextResponse.json({
      message: "Paiement superviseur mis à jour avec succès",
      paiement: updated,
    });
  } catch (error) {
    return handleApiError(error);
  }
}

