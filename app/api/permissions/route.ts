import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requirePermission } from "@/lib/middleware/authMiddleware";
import { handleApiError } from "@/lib/utils/errorHandler";
import { PERMISSION_MODULES } from "@/lib/rbac/catalog";

// GET /api/permissions - Obtenir le catalogue des permissions
export async function GET(request: NextRequest) {
  try {
    const authCheck = await requirePermission(request, "roles.lecture");
    if (!authCheck.ok) return authCheck.response;

    const permissions = await prisma.permission.findMany({
      orderBy: [{ module: "asc" }, { type: "asc" }, { code: "asc" }],
    });

    return NextResponse.json({
      permissions,
      modules: PERMISSION_MODULES,
    });
  } catch (error) {
    return handleApiError(error);
  }
}

