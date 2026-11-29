import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireRoles } from "@/lib/middleware/authMiddleware";
import { ROLES } from "@/lib/permissions";
import { handleApiError } from "@/lib/utils/errorHandler";
import { filtreCampagnesVisibles } from "@/lib/rbac/perimetreCampagnes";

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
    const serviceId = searchParams.get("serviceId") || null;
    const sansProforma = searchParams.get("sansProforma") === "1";

    const where: any = {};
    if (search) {
      where.OR = [
        { nom_campagne: { contains: search, mode: 'insensitive' } },
        { description: { contains: search, mode: 'insensitive' } },
      ];
    }
    if (status) where.status = status;
    if (clientId) where.id_client = clientId;
    if (serviceId) where.id_service = serviceId;

    // Superviseur (rôle restreint) : uniquement ses campagnes, actuelles ou passées
    where.AND = [filtreCampagnesVisibles(authCheck.user)];
    if (sansProforma) where.AND.push({ OR: [{ id_proforma: null }, { id_proforma: "" }] });

    const rows = await prisma.campagne.findMany({
      where,
      select: {
        id_campagne: true,
        nom_campagne: true,
        numero_campagne: true,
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
        id_proforma: true,
        id_superviseur: true,
        client: { select: { id_client: true, nom: true, prenom: true, entreprise: true } },
        service: { select: { id_service: true, nom: true } },
        lieu: { select: { id_lieu: true, nom: true, ville: true } },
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

    // Récupérer le nombre d'affectations ACTIF par campagne (par défaut) et le nombre total
    // (utilisé pour les campagnes terminées)
    try {
      const ids = rows.map(r => r.id_campagne);
      if (ids.length > 0) {
        const [countsActive, countsTotal] = await Promise.all([
          prisma.prestataireCampagne.groupBy({
            by: ['id_campagne'],
            where: { id_campagne: { in: ids }, status: 'ACTIF' },
            _count: { _all: true }
          }),
          prisma.prestataireCampagne.groupBy({
            by: ['id_campagne'],
            where: { id_campagne: { in: ids } },
            _count: { _all: true }
          })
        ]);

        const activeMap: Record<string, number> = {};
        countsActive.forEach(c => { if (c.id_campagne) activeMap[c.id_campagne] = c._count._all; });
        const totalMap: Record<string, number> = {};
        countsTotal.forEach(c => { if (c.id_campagne) totalMap[c.id_campagne] = c._count._all; });

        // Injecter les counts dans les nœuds : si campagne terminée -> total, sinon -> actif
        for (const [id, node] of map.entries()) {
          node._count = node._count || {};
          try {
            if ((node.status || '').toUpperCase() === 'TERMINEE') {
              node._count.affectations = totalMap[id] ?? 0;
            } else {
              node._count.affectations = activeMap[id] ?? 0;
            }
          } catch (err) {
            node._count.affectations = activeMap[id] ?? 0;
          }
        }
      }
    } catch (e) {
      // En cas d'erreur, on laisse les counts tels quels (fallback)
      console.error('Error computing affectations counts:', e);
    }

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
