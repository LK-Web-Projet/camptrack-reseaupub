import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireRoles } from "@/lib/middleware/authMiddleware";
import { ROLES } from "@/lib/permissions";
import {
    transactionCreateSchema,
    validateData,
    type TransactionCreate,
} from "@/lib/validation/paiementSchemas";
import { handleApiError, AppError } from "@/lib/utils/errorHandler";
import { createCashJournalDepense } from "@/lib/integrations/proformaClient";
import {
    calculerStatut,
    verifierMontantTransaction,
    verrouillerPaiement,
    deverrouillerPaiement,
} from "@/lib/business/paiement";
import { versModePaiementProforma } from "@/lib/business/budgetPaiement";
import { lotOuvertDuPaiement } from "@/lib/business/lotPaiementService";

// POST /api/paiements/[id]/transactions - Ajouter une transaction
export async function POST(
    request: NextRequest,
    { params }: { params: Promise<{ id: string }> }
) {
    try {
        const authCheck = await requireRoles(request, ROLES.paiements.ecriture);
        if (!authCheck.ok) return authCheck.response;

        const { id } = await params;
        const body = await request.json();

        // Valider les données
        const validation = validateData(transactionCreateSchema, body);
        if (!validation.success) {
            throw new AppError(validation.error, 400);
        }

        // Une seule transaction à la fois par paiement : un double-clic ou deux utilisateurs
        // simultanés créeraient sinon deux dépenses de caisse non annulables.
        if (!verrouillerPaiement(id)) {
            throw new AppError("Une transaction est déjà en cours d'enregistrement pour ce paiement. Patientez puis rechargez.", 409);
        }

        const comptableEmail = authCheck.user.email as string | undefined;

        try {
            return await ajouterTransaction(id, validation.data as TransactionCreate, authCheck.user.id_user, comptableEmail);
        } finally {
            deverrouillerPaiement(id);
        }
    } catch (error) {
        return handleApiError(error);
    }
}

async function ajouterTransaction(id: string, data: TransactionCreate, userId: string, comptableEmail: string | undefined) {
    const { montant, moyen_paiement, reference, note, cashRegisterId, ligneBudgetId } = data;

    // 1. Récupérer le paiement (avec de quoi construire le libellé de la dépense de caisse :
    // nom du prestataire + campagne, via l'affectation — PaiementPrestataire n'a pas de relation
    // directe vers campagne/prestataire, contrairement à MaterielsCase)
    const paiement = await prisma.paiementPrestataire.findUnique({
        where: { id_paiement: id },
        include: {
            transactions: { select: { montant: true } },
            affectation: {
                include: {
                    campagne: { select: { nom_campagne: true, id_proforma: true } },
                    prestataire: { select: { nom: true, prenom: true } },
                },
            },
        },
    });

    if (!paiement) {
        throw new AppError("Paiement non trouvé", 404);
    }

    // Paiement exporté dans un paiement groupé en attente : il sera réglé par la validation du lot
    const lotOuvert = await lotOuvertDuPaiement(id);
    if (lotOuvert) {
        throw new AppError(`Ce paiement fait partie du paiement groupé ${lotOuvert} en attente : validez ou annulez ce lot.`, 409);
    }

    // 2. Pas de surpaiement : vérifié AVANT l'appel à l'app Finance, qui n'est pas annulable.
    const dejaPaye = paiement.transactions.reduce((acc, t) => acc + t.montant, 0);
    const refus = verifierMontantTransaction(montant, dejaPaye, paiement.paiement_final);
    if (refus) {
        throw new AppError(refus, 400);
    }

    // 2bis. Une ligne de budget choisie engage un email côté Proforma (séparation des tâches) — même
    // règle que pour les paiements groupés (lots/[id]/valider).
    if (ligneBudgetId && !comptableEmail) {
        throw new AppError("Votre compte n'a pas d'email : Proforma en a besoin pour enregistrer le paiement", 400);
    }

    // 3. Enregistrer la dépense dans le journal de caisse de l'app Finance AVANT toute écriture
    // locale — cet appel externe n'est pas annulable une fois accepté, donc on ne crée la
    // Transaction locale que si celui-ci a réussi (pas de paiement camptrack sans son pendant
    // en caisse).
    const { nom, prenom } = paiement.affectation.prestataire;
    const libelle = `Paiement prestataire ${nom} ${prenom} — campagne ${paiement.affectation.campagne.nom_campagne}`;
    const depense = await createCashJournalDepense({
        cashRegisterId,
        montant,
        libelle,
        proformaId: paiement.affectation.campagne.id_proforma ?? undefined,
        ligneBudgetId,
        comptableEmail,
        modePaiement: versModePaiementProforma(moyen_paiement),
    });
    const cashJournalEntryId = String(depense.cashJournalEntry.id);

    // 4. Transaction locale + nouveau statut en une seule écriture atomique, total recalculé en base.
    try {
        const { transaction, updatedPaiement } = await prisma.$transaction(async (tx) => {
            const transaction = await tx.transaction.create({
                data: {
                    id_paiement: id,
                    montant,
                    moyen_paiement,
                    reference,
                    note,
                    created_by: userId,
                    cash_register_id: cashRegisterId,
                    cash_journal_entry_id: cashJournalEntryId,
                },
            });

            const somme = await tx.transaction.aggregate({
                where: { id_paiement: id },
                _sum: { montant: true },
            });
            const statut = calculerStatut(somme._sum.montant ?? 0, paiement.paiement_final);

            const updatedPaiement = await tx.paiementPrestataire.update({
                where: { id_paiement: id },
                data: {
                    statut,
                    statut_paiement: statut === "PAYE", // Backward compatibility
                    ...(statut === "PAYE" && !paiement.date_paiement ? { date_paiement: new Date() } : {})
                },
                include: {
                    transactions: {
                        orderBy: { created_at: "desc" },
                    },
                },
            });

            return { transaction, updatedPaiement };
        });

        return NextResponse.json(
            {
                message: "Transaction ajoutée avec succès",
                paiement: updatedPaiement,
                transaction,
            },
            { status: 201 }
        );
    } catch (error) {
        // La dépense existe dans la caisse Finance mais pas la transaction locale : on garde une
        // trace pour le rapprochement, puis on remonte une erreur explicite.
        console.error(`[PAIEMENT] Dépense Finance ${cashJournalEntryId} sans transaction locale (paiement ${id})`, error);
        await prisma.auditLog.create({
            data: {
                user_id: userId,
                action: "TRANSACTION_ORPHELINE",
                ressource: "PAIEMENT",
                details: { id_paiement: id, cash_journal_entry_id: cashJournalEntryId, montant, cash_register_id: cashRegisterId },
            },
        }).catch((e: unknown) => console.error("[PAIEMENT] Échec de l'audit de la transaction orpheline", e));
        throw new AppError(
            `La dépense a été enregistrée en caisse (écriture n°${cashJournalEntryId}) mais pas dans CampTrack. ` +
            "Ne la ressaisissez pas : contactez un administrateur avec ce numéro.",
            500
        );
    }
}
