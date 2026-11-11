import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { UserType } from '@prisma/client';
import { requireAdmin } from '@/lib/middleware/authMiddleware';
import {
  genererPaiementSuperviseur,
  reassignerSuperviseur,
  annulerPaiementSuperviseur,
} from '@/lib/business/paiementSuperviseur';

// Réservé à l'ADMIN : un superviseur ne doit pas pouvoir se réaffecter une campagne.
export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const authCheck = await requireAdmin(request);
    if (!authCheck.ok) return authCheck.response;

    const { id } = await params;
    const id_campagne = id;

    const body = await request.json();
    const { user_id } = body; // null pour désaffecter

    // Récupérer la campagne actuelle avec son service pour le tarif
    const campagne = await prisma.campagne.findUnique({
      where: { id_campagne },
      select: {
        id_campagne: true,
        date_debut: true,
        date_fin: true,
        id_superviseur: true,
        service: {
          select: {
            tarif_journalier_superviseur: true,
          },
        },
      },
    });

    if (!campagne) {
      return NextResponse.json({ error: 'Campagne non trouvée' }, { status: 404 });
    }

    const tarifJournalier = campagne.service?.tarif_journalier_superviseur ?? 0;
    const ancienSuperviseurId = campagne.id_superviseur;

    // === Cas désaffectation (user_id = null) ===
    if (!user_id) {
      if (ancienSuperviseurId) {
        await annulerPaiementSuperviseur(prisma, id_campagne, ancienSuperviseurId);
      }

      const updatedCampagne = await prisma.campagne.update({
        where: { id_campagne },
        data: { id_superviseur: null },
        include: {
          superviseur: {
            select: { id_user: true, nom: true, prenom: true, email: true, type_user: true },
          },
        },
      });

      return NextResponse.json(updatedCampagne);
    }

    // === Vérifier que l'utilisateur existe et est bien SUPERVISEUR_CAMPAGNE ===
    const user = await prisma.user.findUnique({ where: { id_user: user_id } });

    if (!user) {
      return NextResponse.json({ error: 'Utilisateur non trouvé' }, { status: 404 });
    }

    if (user.type_user !== UserType.SUPERVISEUR_CAMPAGNE) {
      return NextResponse.json(
        { error: 'L\'utilisateur n\'est pas un superviseur (Type requis : SUPERVISEUR_CAMPAGNE)' },
        { status: 400 }
      );
    }

    // === Mise à jour de la campagne ===
    const updatedCampagne = await prisma.campagne.update({
      where: { id_campagne },
      data: { id_superviseur: user_id },
      include: {
        superviseur: {
          select: { id_user: true, nom: true, prenom: true, email: true, type_user: true },
        },
      },
    });

    // === Gestion du paiement superviseur ===
    const dateDebut = campagne.date_debut ? new Date(campagne.date_debut) : new Date();
    const dateFin = campagne.date_fin ? new Date(campagne.date_fin) : new Date();

    if (ancienSuperviseurId && ancienSuperviseurId !== user_id) {
      // Réaffectation : scinder le paiement de l'ancien superviseur
      await reassignerSuperviseur(
        prisma,
        id_campagne,
        ancienSuperviseurId,
        user_id,
        dateDebut,
        dateFin,
        tarifJournalier,
        new Date()
      );
    } else if (!ancienSuperviseurId) {
      // Première affectation : créer un paiement pour la période complète
      await genererPaiementSuperviseur(
        prisma,
        id_campagne,
        user_id,
        dateDebut,
        dateFin,
        tarifJournalier
      );
    }
    // Si même superviseur réaffecté → pas de modification du paiement

    return NextResponse.json(updatedCampagne);
  } catch (error) {
    console.error('Error updating campaign supervisor:', error);
    return NextResponse.json({ error: 'Internal Server Error' }, { status: 500 });
  }
}
