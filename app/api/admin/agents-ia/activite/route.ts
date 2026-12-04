import { NextRequest, NextResponse } from "next/server";
import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { requireAdmin } from "@/lib/middleware/authMiddleware";
import { handleApiError, parsePagination, AppError } from "@/lib/utils/errorHandler";

const ACTIONS_AGENT = ["AGENT_IA_ACTION", "AGENT_IA_REFUS"];
const FORMAT_DATE = /^\d{4}-\d{2}-\d{2}$/;

/**
 * GET /api/admin/agents-ia/activite — journal des comptes agents IA (ADMIN seulement).
 * Filtres : agent (id_user), type (action | refus), du / au (AAAA-MM-JJ, heure du Bénin, UTC+1).
 * Renvoie aussi la liste des comptes agents pour le filtre.
 */
export async function GET(request: NextRequest) {
  try {
    const authCheck = await requireAdmin(request);
    if (!authCheck.ok) return authCheck.response;

    const { searchParams } = new URL(request.url);
    const { page, limit, skip } = parsePagination(searchParams.get("page"), searchParams.get("limit"));
    const agent = searchParams.get("agent") || "";
    const type = searchParams.get("type") || "";
    const du = searchParams.get("du") || "";
    const au = searchParams.get("au") || "";

    if ((du && !FORMAT_DATE.test(du)) || (au && !FORMAT_DATE.test(au))) {
      throw new AppError("Dates attendues au format AAAA-MM-JJ", 400);
    }
    if (du && au && du > au) {
      throw new AppError("La date de début doit précéder la date de fin", 400);
    }

    const agents = await prisma.user.findMany({
      where: { est_agent_ia: true },
      select: { id_user: true, nom: true, prenom: true, email: true, is_active: true },
      orderBy: { nom: "asc" },
    });
    const idsAgents = agents.map((a) => a.id_user);

    if (agent && !idsAgents.includes(agent)) {
      throw new AppError("Ce compte n'est pas un agent IA", 400);
    }

    const where: Prisma.AuditLogWhereInput = {
      user_id: { in: agent ? [agent] : idsAgents },
      action: type === "refus" ? "AGENT_IA_REFUS" : type === "action" ? "AGENT_IA_ACTION" : { in: ACTIONS_AGENT },
    };
    if (du || au) {
      where.timestamp = {
        ...(du ? { gte: new Date(`${du}T00:00:00+01:00`) } : {}),
        ...(au ? { lte: new Date(`${au}T23:59:59.999+01:00`) } : {}),
      };
    }

    const [total, journal] = idsAgents.length
      ? await Promise.all([
          prisma.auditLog.count({ where }),
          prisma.auditLog.findMany({ where, orderBy: { timestamp: "desc" }, skip, take: limit }),
        ])
      : [0, []];

    const nomParId = new Map(agents.map((a) => [a.id_user, `${a.prenom} ${a.nom}`.trim()]));

    return NextResponse.json({
      agents,
      activite: journal.map((l) => ({
        id: l.id,
        date: l.timestamp,
        id_agent: l.user_id,
        agent: nomParId.get(l.user_id) ?? l.user_id,
        type: l.action === "AGENT_IA_REFUS" ? "refus" : "action",
        chemin: l.ressource,
        details: l.details,
        ip: l.ip_address,
      })),
      pagination: { page, limit, total, totalPages: Math.ceil(total / limit) },
    });
  } catch (error) {
    return handleApiError(error);
  }
}
