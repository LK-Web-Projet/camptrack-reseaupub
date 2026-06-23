import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireRoles } from "@/lib/middleware/authMiddleware";
import { ROLES } from "@/lib/permissions";
import { handleApiError } from "@/lib/utils/errorHandler";

// Retourne toutes les campagnes organisées en arbre (racines -> renouvellements -> ...)
export async function GET(request: NextRequest) {
  try {
    const authCheck = await requireRoles(request, ROLES.campagnes.lecture);
    if (!authCheck.ok) return authCheck.response;

    // Récupérer toutes les campagnes (filtrage basique possible via query params)
    const { searchParams } = new URL(request.url);
    const search = searchParams.get("search") || "";
    const status = searchParams.get("status") || null;
    const clientId = searchParams.get("clientId") || null;

    const where: any = {};
    if (search) {
      where.OR = [
        { nom_campagne: { contains: search, mode: 'insensitive' } },
        { description: { contains: search, mode: 'insensitive' } },
      ];
    }
    if (status) where.status = status;
    if (clientId) where.id_client = clientId;

    const rows = await prisma.campagne.findMany({
      where,
      select: {
        id_campagne: true,
        nom_campagne: true,
        description: true,
        objectif: true,
        quantite_service: true,
        nbr_prestataire: true,
        type_campagne: true,
        date_debut: true,
        date_fin: true,
        status: true,
        date_creation: true,
        id_campagne_parent: true,
        client: { select: { id_client: true, nom: true, prenom: true, entreprise: true } },
        service: { select: { id_service: true, nom: true } },
        _count: { select: { affectations: true } }
      },
      orderBy: { date_debut: 'asc' }
    });

    // Construire une map id -> node
    type Node = any;
    const map = new Map<string, Node>();
    rows.forEach(r => {
      map.set(r.id_campagne, { ...r, children: [] });
    });

    // Attacher les enfants à leur parent
    const roots: Node[] = [];
    for (const node of map.values()) {
      if (node.id_campagne_parent) {
        const parent = map.get(node.id_campagne_parent);
        if (parent) {
          parent.children.push(node);
        } else {
          // Parent manquant (peut-être supprimé) -> traiter comme racine
          roots.push(node);
        }
      } else {
        roots.push(node);
      }
    }

    // Calculer la date effective pour chaque nœud : la plus récente entre sa propre date_creation
    // et la date_creation de l'ensemble de ses descendants (renouvellements)
    function computeEffectiveDate(node: Node): Date | null {
      const ownDate = node.date_creation ? new Date(node.date_creation) : null;
      let maxDate: Date | null = ownDate;
      if (node.children && node.children.length) {
        for (const c of node.children) {
          const childMax = computeEffectiveDate(c);
          if (childMax && (!maxDate || childMax.getTime() > maxDate.getTime())) {
            maxDate = childMax;
          }
        }
      }
      node.__effectiveDate = maxDate ? maxDate.toISOString() : null;
      return maxDate;
    }

    // Appliquer aux racines
    roots.forEach(r => computeEffectiveDate(r));

    // Trier racines et enfants par date effective (du plus récent au plus ancien)
    function sortByEffective(nodes: Node[]) {
      nodes.sort((a, b) => {
        const da = a.__effectiveDate ? new Date(a.__effectiveDate).getTime() : 0;
        const db = b.__effectiveDate ? new Date(b.__effectiveDate).getTime() : 0;
        return db - da; // desc
      });
      nodes.forEach(n => { if (n.children?.length) sortByEffective(n.children); });
    }

    sortByEffective(roots);

    // Pagination des racines
    const page = Math.max(1, parseInt(searchParams.get('page') || '1') || 1);
    const limit = Math.min(200, Math.max(1, parseInt(searchParams.get('limit') || '7') || 7));
    const skip = (page - 1) * limit;

    const totalRoots = roots.length;
    const pagedRoots = roots.slice(skip, skip + limit);

    return NextResponse.json({ roots: pagedRoots, pagination: { page, limit, total: totalRoots, totalPages: Math.ceil(totalRoots / limit) } });
  } catch (error) {
    return handleApiError(error);
  }
}
