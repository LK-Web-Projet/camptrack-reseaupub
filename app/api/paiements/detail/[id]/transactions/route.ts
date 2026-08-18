import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAdmin, requireRoles } from "@/lib/middleware/authMiddleware";
import { ROLES } from "@/lib/permissions";
import {
    transactionCreateSchema,
    validateData,
    type TransactionCreate,
} from "@/lib/validation/paiementSchemas";
import { handleApiError, AppError } from "@/lib/utils/errorHandler";
import { createCashJournalDepense } from "@/lib/integrations/proformaClient";

// POST /api/paiements/[id]/transactions - Ajouter une transaction
export async function POST(
    request: NextRequest,
    { params }: { params: Promise<{ id: string }> }
) {
    try {
        const authCheck = await requireRoles(request, ROLES.paiements.lecture);
        if (!authCheck.ok) return authCheck.response;

        const { id } = await params;
        const body = await request.json();

        // Valider les données
        const validation = validateData(transactionCreateSchema, body);
        if (!validation.success) {
            throw new AppError(validation.error, 400);
        }

        const { montant, moyen_paiement, reference, note, cashRegisterId } = validation.data as TransactionCreate;

        // 1. Récupérer le paiement (avec de quoi construire le libellé de la dépense de caisse :
        // nom du prestataire + campagne, via l'affectation — PaiementPrestataire n'a pas de relation
        // directe vers campagne/prestataire, contrairement à MaterielsCase)
        const paiement = await prisma.paiementPrestataire.findUnique({
            where: { id_paiement: id },
            include: {
                transactions: true,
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

        // 2. Enregistrer la dépense dans le journal de caisse de l'app Finance AVANT toute écriture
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
        });

        // 3. Créer la transaction
        const transaction = await prisma.transaction.create({
            data: {
                id_paiement: id,
                montant,
                moyen_paiement,
                reference,
                note,
                created_by: authCheck.user?.id_user,
                cash_register_id: cashRegisterId,
                cash_journal_entry_id: String(depense.cashJournalEntry.id),
            },
        });

        // 4. Calculer le nouveau statut
        const totalTransactions = paiement.transactions.reduce(
            (acc, t) => acc + t.montant,
            0
        ) + montant;

        let statut: "EN_ATTENTE" | "PARTIEL" | "PAYE" = "EN_ATTENTE";
        if (totalTransactions >= paiement.paiement_final) {
            statut = "PAYE";
        } else if (totalTransactions > 0) {
            statut = "PARTIEL";
        }

        // 5. Mettre à jour le paiement
        const updatedPaiement = await prisma.paiementPrestataire.update({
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

        return NextResponse.json(
            {
                message: "Transaction ajoutée avec succès",
                paiement: updatedPaiement,
                transaction,
            },
            { status: 201 }
        );
    } catch (error) {
        return handleApiError(error);
    }
}
