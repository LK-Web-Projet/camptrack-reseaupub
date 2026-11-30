import { NextRequest, NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { requireRoles } from "@/lib/middleware/authMiddleware";
import { ROLES } from "@/lib/permissions";
import {
    transactionCreateSchema,
    validateData,
    type TransactionCreate,
} from "@/lib/validation/paiementSchemas";
import { handleApiError, AppError } from "@/lib/utils/errorHandler";
import {
    verrouillerPaiement,
    deverrouillerPaiement,
} from "@/lib/business/paiement";
import {
    creerTentative,
    executerTentative,
    interpreterTentative,
    type DonneesProforma,
} from "@/lib/business/tentativePaiement";
import type { TentativePaiement } from "@prisma/client";

// POST /api/paiements/[id]/transactions - Ajouter une transaction (protégée contre le double paiement)
export async function POST(
    request: NextRequest,
    { params }: { params: Promise<{ id: string }> }
) {
    const { id } = await params;
    let cleFormulaire: string | undefined;
    try {
        const authCheck = await requireRoles(request, ROLES.paiements.ecriture);
        if (!authCheck.ok) return authCheck.response;

        const body = await request.json();
        const validation = validateData(transactionCreateSchema, body);
        if (!validation.success) {
            throw new AppError(validation.error, 400);
        }
        const data = validation.data as TransactionCreate;
        cleFormulaire = data.cleFormulaire;
        const comptableEmail = authCheck.user.email as string | undefined;

        // Garde-fou local en plus de la base/Proforma : évite des appels inutiles en cas de double-clic.
        if (!verrouillerPaiement(id)) {
            throw new AppError("Une transaction est déjà en cours d'enregistrement pour ce paiement. Patientez puis rechargez.", 409);
        }
        try {
            return await ajouterTransaction(id, data, authCheck.user.id_user, comptableEmail);
        } finally {
            deverrouillerPaiement(id);
        }
    } catch (error) {
        return reponseErreurAvecEtatTentative(error, cleFormulaire);
    }
}

async function ajouterTransaction(id: string, data: TransactionCreate, userId: string, comptableEmail: string | undefined) {
    const { montant, moyen_paiement, reference, note, cashRegisterId, ligneBudgetId, cleFormulaire } = data;

    const existante = await prisma.tentativePaiement.findUnique({ where: { cle_formulaire: cleFormulaire } });
    if (existante) {
        return reponsePourTentativeExistante(existante, id, userId);
    }

    const autreEnAttente = await prisma.tentativePaiement.findFirst({ where: { id_paiement: id, statut: "EN_ATTENTE" } });
    if (autreEnAttente) {
        return reponsePaiementAVerifier(autreEnAttente);
    }

    try {
        const tentative = await creerTentative({
            idPaiement: id, cleFormulaire, montant, cashRegisterId,
            moyenPaiement: moyen_paiement, reference, note, ligneBudgetId, comptableEmail, userId,
        });
        return reponseExecution(await executerTentative(tentative, userId));
    } catch (error) {
        // Deux créations arrivées ensemble (double-clic, deux onglets…) : relire et appliquer les
        // mêmes règles plutôt que de remonter une erreur de contrainte peu claire.
        if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
            const relue = await prisma.tentativePaiement.findUnique({ where: { cle_formulaire: cleFormulaire } });
            if (relue) return reponsePourTentativeExistante(relue, id, userId);
            const autreRelue = await prisma.tentativePaiement.findFirst({ where: { id_paiement: id, statut: "EN_ATTENTE" } });
            if (autreRelue) return reponsePaiementAVerifier(autreRelue);
        }
        throw error;
    }
}

async function reponsePourTentativeExistante(tentative: TentativePaiement, idPaiementAttendu: string, userId: string) {
    if (tentative.id_paiement !== idPaiementAttendu) {
        throw new AppError("Cette demande a déjà été utilisée pour un autre paiement.", 409);
    }
    const action = interpreterTentative(tentative);
    if (action.action === "deja_enregistree") {
        const transaction = action.id_transaction
            ? await prisma.transaction.findUnique({ where: { id_transaction: action.id_transaction } })
            : null;
        return NextResponse.json({ message: "Transaction déjà enregistrée", transaction, etatTentative: "ENREGISTREE" }, { status: 200 });
    }
    if (action.action === "refusee_ou_annulee") {
        throw new AppError(action.motif ?? "Ce paiement a été refusé ou annulé", action.statut === "ANNULEE" ? 409 : 400);
    }
    // EN_ATTENTE : reprendre avec les données déjà enregistrées, sans rien recalculer.
    return reponseExecution(await executerTentative(tentative, userId));
}

function reponsePaiementAVerifier(tentative: TentativePaiement) {
    const donnees = tentative.donnees_proforma as DonneesProforma;
    return NextResponse.json(
        {
            error: `Un paiement de ${donnees.montant} est à vérifier : reprenez-le d'abord.`,
            code: "PAIEMENT_A_VERIFIER",
            etatTentative: "EN_ATTENTE",
            tentative: { id: tentative.id_tentative, montant: donnees.montant, cashRegisterId: donnees.cashRegisterId, date: tentative.created_at },
        },
        { status: 409 }
    );
}

function reponseExecution(resultat: Awaited<ReturnType<typeof executerTentative>>) {
    return NextResponse.json(
        {
            message: resultat.dejaFinalisee ? "Transaction déjà enregistrée" : "Transaction ajoutée avec succès",
            paiement: "updatedPaiement" in resultat ? resultat.updatedPaiement : undefined,
            transaction: resultat.transaction,
            etatTentative: "ENREGISTREE",
        },
        { status: resultat.dejaFinalisee ? 200 : 201 }
    );
}

// Toute erreur sur cette route doit dire à l'écran où en est la tentative (EN_ATTENTE/REFUSEE/ANNULEE/
// null) — relu en base plutôt que porté par l'exception, pour rester correct quelle que soit son origine.
async function reponseErreurAvecEtatTentative(error: unknown, cleFormulaire: string | undefined) {
    if (error instanceof AppError) {
        let etatTentative: string | null = null;
        let idTentative: string | null = null;
        if (cleFormulaire) {
            const t = await prisma.tentativePaiement.findUnique({ where: { cle_formulaire: cleFormulaire }, select: { statut: true, id_tentative: true } }).catch(() => null);
            etatTentative = t?.statut ?? null;
            idTentative = t?.id_tentative ?? null;
        }
        if (error.statusCode >= 500) console.error("🔴 API Error (serveur):", error.message);
        return NextResponse.json({ error: error.message, etatTentative, idTentative }, { status: error.statusCode });
    }
    return handleApiError(error);
}
