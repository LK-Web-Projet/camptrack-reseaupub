import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { incidentCreateSchema, validateData } from '@/lib/validation/schemas';
import { requireRoles } from '@/lib/middleware/authMiddleware';
import { ROLES } from '@/lib/permissions';
import { handleApiError } from '@/lib/utils/errorHandler'; // Import handleApiError

export async function GET(req: Request) {
  try {
    const authResult = await requireRoles(req, ROLES.incidents.lecture);
    if (!authResult.ok) {
      return authResult.response;
    }

    const { searchParams } = new URL(req.url);
    const prestataireId = searchParams.get('prestataireId');

    const incidents = await prisma.incident.findMany({
      where: prestataireId ? { id_prestataire: prestataireId } : {},
      include: {
        type_incident: true, // Include the related TypeIncident
        photos: true,        // Include the related IncidentPhoto
        prestataire: { select: { id_prestataire: true, nom: true, prenom: true } }, // Prestataire concerné (registre global)
      },
      orderBy: {
        date_incident: 'desc', // Order by most recent incident
      },
    });

    return NextResponse.json(incidents, { status: 200 });
  } catch (error) {
    console.error('Error fetching incidents:', error);
    return handleApiError(error); // Use handleApiError for consistent response
  }
}

export async function POST(req: Request) {
  try {
    const authResult = await requireRoles(req, ROLES.incidents.ecriture);
    if (!authResult.ok) {
      return authResult.response; // Return the authentication error response
    }

    const body = await req.json();
    const validation = validateData(incidentCreateSchema, body);

    if (!validation.success) {
      return NextResponse.json({ message: validation.error }, { status: 400 });
    }

    const { id_prestataire, id_type_incident, date_incident, commentaire, gravite, photos } = validation.data as {
      id_prestataire: string;
      id_type_incident: string;
      date_incident: string;
      commentaire: string;
      gravite: 'BAS' | 'MOYEN' | 'GRAVE';
      photos?: string[];
    };

    // Un incident GRAVE dégrade immédiatement le score du prestataire à 2 — signal visible dès la
    // liste / la fiche, sans attendre une révision manuelle. Pas de restauration automatique du score
    // si l'incident est ensuite modifié ou supprimé (hors périmètre demandé).
    const newIncident = await prisma.$transaction(async (tx) => {
      const incident = await tx.incident.create({
        data: {
          id_prestataire,
          id_type_incident,
          date_incident: new Date(date_incident), // Ensure date is correctly parsed
          commentaire,
          gravite,
          photos: {
            create: photos ? photos.map((url: string) => ({ url })) : [],
          },
        },
        include: {
          photos: true,
        },
      });

      if (gravite === 'GRAVE') {
        await tx.prestataire.update({
          where: { id_prestataire },
          data: { score: 2 },
        });
      }

      return incident;
    });

    return NextResponse.json(newIncident, { status: 201 });
  } catch (error) {
    console.error('Error creating incident:', error);
    return handleApiError(error); // Use handleApiError for consistent response
  }
}
