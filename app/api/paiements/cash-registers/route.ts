import { NextRequest, NextResponse } from "next/server";
import { requireRoles } from "@/lib/middleware/authMiddleware";
import { ROLES } from "@/lib/permissions";
import { listCashRegisters } from "@/lib/integrations/proformaClient";
import { handleApiError } from "@/lib/utils/errorHandler";

// GET /api/paiements/cash-registers - Liste des caisses de l'app Finance (pour le sélecteur du
// modal "Enregistrer une transaction"). Proxy côté serveur : la clé PROFORMA_API_KEY ne doit
// jamais être exposée au navigateur.
export async function GET(request: NextRequest) {
  try {
    const authCheck = await requireRoles(request, ROLES.paiements.lecture);
    if (!authCheck.ok) return authCheck.response;

    const cashRegisters = await listCashRegisters();

    return NextResponse.json({ cashRegisters });
  } catch (error) {
    return handleApiError(error);
  }
}
