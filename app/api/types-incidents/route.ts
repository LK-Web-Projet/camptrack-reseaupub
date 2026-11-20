import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { requireAuth, requireRoles } from '@/lib/middleware/authMiddleware';
import { ROLES } from '@/lib/permissions';
import { typeIncidentCreateSchema, validateData } from '@/lib/validation/schemas';

// GET /api/types-incidents - Liste des types (formulaire de déclaration d'incident)
export async function GET(req: Request) {
  try {
    const authResult = await requireAuth(req);
    if (!authResult.ok) {
      return authResult.response;
    }

    const typesIncident = await prisma.typeIncident.findMany({ orderBy: { nom: 'asc' } });
    return NextResponse.json(typesIncident, { status: 200 });
  } catch (error) {
    console.error('Error fetching incident types:', error);
    return NextResponse.json({ message: 'Failed to fetch incident types.' }, { status: 500 });
  }
}

// POST /api/types-incidents - Créer un type. Même droit que la déclaration d'incident, car le
// formulaire de déclaration propose « Nouveau type » (components/prestataires/AddIncidentModal.tsx).
export async function POST(req: Request) {
  try {
    const authResult = await requireRoles(req, ROLES.incidents.ecriture);
    if (!authResult.ok) {
      return authResult.response;
    }

    const body = await req.json();
    const validation = validateData(typeIncidentCreateSchema, body);

    if (!validation.success) {
      return NextResponse.json({ message: validation.error }, { status: 400 });
    }

    const { nom, description } = validation.data;

    const newTypeIncident = await prisma.typeIncident.create({
      data: {
        nom,
        description,
      },
    });

    return NextResponse.json(newTypeIncident, { status: 201 });
  } catch (error) {
    console.error('Error creating incident type:', error);
    return NextResponse.json({ message: 'Failed to create incident type.' }, { status: 500 });
  }
}
