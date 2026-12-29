import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireRoles } from "@/lib/middleware/authMiddleware";
import { campagneCreateSchema, validateData } from "@/lib/validation/campagneSchemas";
import { handleApiError, AppError } from "@/lib/utils/errorHandler";
import { UserType } from "@prisma/client";
import { ROLES } from "@/lib/permissions";
import { getProforma } from "@/lib/integrations/proformaClient";
import { genererNumeroMere, creerAvecNumeroUnique } from "@/lib/business/numeroCampagne";
import { genererPaiementSuperviseurCampagne, actualiserCumulSuperviseur, tarifJournalierEffectif } from "@/lib/business/paiementSuperviseur";
import { filtreCampagnesVisibles } from "@/lib/rbac/perimetreCampagnes";
import { statutSelonDates } from "@/lib/business/statutCampagne";
import { cleCoherente } from "@/lib/business/propositionsProforma";

// GET /api/campagnes - Lister toutes les campagnes
export async function GET(request: NextRequest) {
  try {
    const authCheck = await requireRoles(request, ROLES.campagnes.lecture);
    if (!authCheck.ok) return authCheck.response;

    // Éviter les écritures dans un chemin de lecture : l'auto-clôture est gérée
    // exclusivement par la route cron dédiée (/api/cron/auto-terminate).

    const { searchParams } = new URL(request.url);
    const page = Math.max(1, parseInt(searchParams.get('page') || '1') || 1);
    const limit = Math.min(200, Math.max(1, parseInt(searchParams.get('limit') || '50') || 50));
    const skip = (page - 1) * limit;
    const status = searchParams.get('status');
    const clientId = searchParams.get('clientId');
    const lieuId = searchParams.get('lieuId');
    const search = searchParams.get('search') || '';

    // Construction du filtre
    const where: any = {};
    if (status) where.status = status;
    if (clientId) where.id_client = clientId;
    if (lieuId) where.id_lieu = lieuId;

    // Filtre de recherche textuelle
    if (search) {
      where.OR = [
        { nom_campagne: { contains: search, mode: 'insensitive' } },
        { description: { contains: search, mode: 'insensitive' } },
        { client: { nom: { contains: search, mode: 'insensitive' } } },
        { client: { entreprise: { contains: search, mode: 'insensitive' } } },
        { lieu: { nom: { contains: search, mode: 'insensitive' } } },
        { lieu: { ville: { contains: search, mode: 'insensitive' } } },
        { service: { nom: { contains: search, mode: 'insensitive' } } },
      ];
    }

    // Superviseur (rôle restreint) : uniquement ses campagnes, actuelles ou passées
    where.AND = [filtreCampagnesVisibles(authCheck.user)];

    // Exécuter count et findMany en parallèle pour réduire la latence
    const [total, campagnes] = await Promise.all([
      prisma.campagne.count({ where }),
      prisma.campagne.findMany({
        where,
        select: {
          id_campagne: true,
          nom_campagne: true,
          description: true,
          objectif: true,
          quantite_service: true,
          nbr_prestataire: true,
          type_campagne: true,
          duree_prevue: true,
          unite_duree: true,
          date_debut: true,
          date_fin: true,
          status: true,
          date_creation: true,
          id_proforma: true,
          image_couverture: true,
          numero_campagne: true,
          id_superviseur: true,
          client: {
            select: {
              id_client: true,
              nom: true,
              prenom: true,
              entreprise: true
            }
          },
          lieu: {
            select: {
              id_lieu: true,
              nom: true,
              ville: true
            }
          },
          service: {
            select: {
              id_service: true,
              nom: true,
              image_couverture: true
            }
          },
          gestionnaire: {
            select: {
              nom: true,
              prenom: true,
              email: true
            }
          },
          superviseur: {
            select: {
              nom: true,
              prenom: true,
              email: true
            }
          },
          id_campagne_parent: true,
          _count: {
            select: {
              affectations: true,
              fichiers: true
            }
          }
        },
        // Identifiant en second critère : ordre stable d'une page à l'autre
        orderBy: [{ date_debut: 'desc' }, { id_campagne: 'desc' }],
        skip,
        take: limit
      })
    ]);

    return NextResponse.json({
      campagnes,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit)
      }
    });

  } catch (error) {
    return handleApiError(error);
  }
}

// POST /api/campagnes - Créer une nouvelle campagne
export async function POST(request: NextRequest) {
  try {
    const authCheck = await requireRoles(request, ROLES.campagnes.ecriture);
    if (!authCheck.ok) return authCheck.response;

    const body = await request.json();

    const validation = validateData(campagneCreateSchema, body);
    if (!validation.success) {
      throw new AppError(validation.error, 400);
    }

    const {
      id_client,
      id_lieu,
      id_service,
      nom_campagne,
      description,
      objectif,
      quantite_service,
      nbr_prestataire,
      type_campagne,
      date_debut,
      date_fin,
      id_superviseur,
      id_proforma,
      image_couverture,
      duree_prevue,
      unite_duree,
      cle_integration
    } = validation.data;
    // Durée gardée seulement complète (nombre et unité).
    const duree = duree_prevue && unite_duree ? { duree_prevue, unite_duree } : { duree_prevue: null, unite_duree: null };

    // Vérifier que le client existe
    const client = await prisma.client.findUnique({
      where: { id_client }
    });
    if (!client) {
      throw new AppError("Client non trouvé", 404);
    }

    // Vérifier que le lieu existe
    const lieu = await prisma.lieu.findUnique({
      where: { id_lieu }
    });
    if (!lieu) {
      throw new AppError("Lieu non trouvé", 404);
    }

    // Vérifier que le service existe
    const service = await prisma.service.findUnique({
      where: { id_service: id_service }
    });
    if (!service) {
      throw new AppError("Service non trouvé", 404);
    }

    // Vérifier le superviseur si fourni
    if (id_superviseur) {
      const superviseur = await prisma.user.findUnique({
        where: { id_user: id_superviseur }
      });

      if (!superviseur) {
        throw new AppError("Superviseur non trouvé", 404);
      }

      if (superviseur.type_user !== UserType.SUPERVISEUR_CAMPAGNE) {
        throw new AppError("L'utilisateur spécifié n'est pas un superviseur", 400);
      }
    }

    // Vérifier que la proforma existe si fournie
    if (id_proforma) {
      await getProforma(id_proforma);
    }

    // Campagne proposée par Proforma : sa clé est gardée (Proforma ne la recréera pas), sauf si elle ne
    // correspond plus à la proforma et au service choisis. Déjà créée ou en attente : refus.
    const cle = cleCoherente(cle_integration, id_proforma, id_service) ? cle_integration : null;
    if (cle) {
      const [dejaCreee, enAttente] = await Promise.all([
        prisma.campagne.findUnique({ where: { cle_integration: cle }, select: { numero_campagne: true } }),
        prisma.campagneAPlanifier.findUnique({ where: { cle_integration: cle }, select: { id_a_planifier: true } }),
      ]);
      if (dejaCreee) throw new AppError(`Cette campagne de la proforma existe déjà (${dejaCreee.numero_campagne ?? "sans numéro"}).`, 409);
      if (enAttente) throw new AppError("Cette campagne de la proforma attend déjà d'être planifiée : planifiez-la depuis « À planifier ».", 409);
    }

    // Créer la campagne (transaction + retry pour limiter le risque de course sur la séquence du numéro)
    const campagne = await creerAvecNumeroUnique(() => prisma.$transaction(async (tx) => {
      const numero_campagne = await genererNumeroMere(tx, new Date());

      return tx.campagne.create({
        data: {
          id_client,
          id_lieu,
          id_service,
          id_gestionnaire: authCheck.user.id_user,
          id_superviseur: id_superviseur || null,
          id_proforma: id_proforma || null,
          cle_integration: cle,
          image_couverture: image_couverture || null,
          numero_campagne,
          nom_campagne,
          description: description || null,
          objectif: objectif || null,
          quantite_service: quantite_service || null,
          nbr_prestataire: nbr_prestataire || null,
          type_campagne: type_campagne || null,
          ...duree,
          date_debut: new Date(date_debut),
          date_fin: new Date(date_fin),
          // Statut déduit des dates (le choix manuel du formulaire n'est plus utilisé)
          status: statutSelonDates(date_debut, date_fin, { creation: true })
        },
        select: {
          id_campagne: true,
          nom_campagne: true,
          description: true,
          objectif: true,
          quantite_service: true,
          nbr_prestataire: true,
          type_campagne: true,
          duree_prevue: true,
          unite_duree: true,
          date_debut: true,
          date_fin: true,
          status: true,
          date_creation: true,
          id_proforma: true,
          image_couverture: true,
          numero_campagne: true,
          id_superviseur: true,
          client: {
            select: {
              nom: true,
              prenom: true,
              entreprise: true
            }
          },
          lieu: {
            select: {
              nom: true,
              ville: true
            }
          },
          superviseur: {
            select: {
              nom: true,
              prenom: true,
              email: true
            }
          },
          service: {
            select: {
              nom: true
            }
          }
        }
      });
    }));

    // Générer le paiement superviseur initial si un superviseur a été assigné
    if (id_superviseur) {
      try {
        const [serviceForTarif, superviseurForTarif] = await Promise.all([
          prisma.service.findUnique({ where: { id_service }, select: { tarif_journalier_superviseur: true } }),
          prisma.user.findUnique({ where: { id_user: id_superviseur }, select: { tarif_journalier: true } }),
        ]);
        await genererPaiementSuperviseurCampagne(
          prisma,
          campagne.id_campagne,
          id_superviseur,
          new Date(date_debut),
          new Date(date_fin),
          // Tarif personnel du superviseur s'il en a un, sinon celui du service
          tarifJournalierEffectif(superviseurForTarif?.tarif_journalier, serviceForTarif?.tarif_journalier_superviseur)
        );
        // Montant au niveau des jours acquis (la période prévue reste sur le paiement)
        await actualiserCumulSuperviseur(prisma, { idCampagne: campagne.id_campagne });
      } catch (err) {
        console.error("Erreur génération paiement superviseur initial:", err);
      }
    }

    return NextResponse.json({
      message: "Campagne créée avec succès",
      campagne
    }, { status: 201 });

  } catch (error) {
    return handleApiError(error);
  }
}

