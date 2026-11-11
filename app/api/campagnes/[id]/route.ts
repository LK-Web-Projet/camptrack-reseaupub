import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireRoles, requireCampagneEcriture } from "@/lib/middleware/authMiddleware";
import { ROLES } from "@/lib/permissions";
import { campagneUpdateSchema, validateData } from "@/lib/validation/campagneSchemas";
import { handleApiError, AppError } from "@/lib/utils/errorHandler";
import { UserType } from "@prisma/client";
import { getProforma } from "@/lib/integrations/proformaClient";
import { genererNumeroRenouvellement } from "@/lib/business/numeroCampagne";
import { syncEquitrackEquipementStatus } from "@/lib/business/equitrackSync";

// GET /api/campagnes/[id] - Récupérer une campagne spécifique
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const authCheck = await requireRoles(request, ROLES.campagnes.lecture);
    if (!authCheck.ok) return authCheck.response;

    const { id } = await params;
    const campagneId = id;

    const campagne = await prisma.campagne.findUnique({
      where: { id_campagne: campagneId },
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
        updated_at: true,
        id_proforma: true,
        image_couverture: true,
        numero_campagne: true,
        id_superviseur: true,
        client: {
          select: {
            id_client: true,
            nom: true,
            prenom: true,
            entreprise: true,
            contact: true,
            mail: true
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
            description: true,
            image_couverture: true,
            mode_rapport: true,
            mot_renouvellement: true
          }
        },
        gestionnaire: {
          select: {
            id_user: true,
            nom: true,
            prenom: true,
            email: true,
            type_user: true
          }
        },
        superviseur: {
          select: {
            id_user: true,
            nom: true,
            prenom: true,
            email: true,
            type_user: true
          }
        },
        id_campagne_parent: true,
        campagne_parent: {
          select: {
            id_campagne: true,
            nom_campagne: true
          }
        },
        affectations: {
          select: {
            prestataire: {
              select: {
                id_prestataire: true,
                nom: true,
                prenom: true,
                contact: true,
                disponible: true,
                type_panneau: true,
                plaque: true,
                couleur: true,
                marque: true,
                modele: true,
                id_verification: true,
                service: {
                  select: { nom: true }
                }
              }
            },
            paiement: {
              select: {
                id_paiement: true,
                paiement_base: true,
                paiement_final: true,
                sanction_montant: true,
                date_paiement: true,
                statut_paiement: true,
                type: true,
                created_at: true,
                transactions: {
                  select: {
                    montant: true,
                    date_transaction: true,
                                    created_at: true,
                                    moyen_paiement: true,
                                    reference: true,
                                    note: true,
                                  }
                                }
              }
            },
            date_creation: true,
            date_fin: true,
            status: true,
            image_affiche: true,
            date_desinstallation: true,
            equipements: {
              select: {
                id_equipement: true,
                equitrack_equipment_id: true,
                equitrack_equipment_nom: true,
                equitrack_loan_id: true,
                returned_at: true,
                return_condition: true
              },
              orderBy: { created_at: "desc" }
            }
          }
        },
        fichiers: {
          select: {
            id_fichier: true,
            nom_fichier: true,
            lien_canva_drive: true,
            description: true,
            type_fichier: true,
            type_autre: true,
            date_creation: true
          },
          orderBy: { date_creation: 'desc' }
        },
        _count: {
          select: {
            affectations: true,
            fichiers: true,
            dommages: true,
            rapports_journaliers: true
          }
        }
      }
    });

    if (!campagne) {
      throw new AppError("Campagne non trouvée", 404);
    }

    // Aperçu du libellé qu'aurait le PROCHAIN renouvellement (ex. "Jours 4"), affiché dans le
    // formulaire de renouvellement avant même de le créer — même règle d'indexation que
    // lib/business/renewal.ts : avec le mot par défaut "Renouvellement", pas de décalage (le premier
    // renouvellement est "Renouvellement 1") ; avec un mot différent (ex. "Jours"), la campagne
    // d'origine compte comme le "1" de la série, donc décalage de +1.
    let prochain_renouvellement_label: string | null = null;
    if (campagne.status !== "ANNULEE") {
      const mot = (campagne.service?.mot_renouvellement || "Renouvellement").trim();
      const decalage = mot === "Renouvellement" ? 0 : 1;
      let index: number;
      if (campagne.numero_campagne) {
        const resultatNumero = await genererNumeroRenouvellement(prisma, campagne.numero_campagne);
        index = resultatNumero.index + decalage;
      } else {
        const count = await prisma.campagne.count({ where: { id_campagne_parent: campagneId } });
        index = count + 1 + decalage;
      }
      prochain_renouvellement_label = `${mot} ${index}`;
    }

    // Synchronise le statut de retour du matériel EquiTrack directement depuis EquiTrack (source de
    // vérité) à chaque consultation — best-effort, voir syncEquitrackEquipementStatus.
    const allEquipements = campagne.affectations.flatMap((a) => a.equipements);
    const syncedEquipements = allEquipements.length > 0
      ? await syncEquitrackEquipementStatus(allEquipements)
      : allEquipements;
    const syncedById = new Map(syncedEquipements.map((eq) => [eq.id_equipement, eq]));
    const affectations = campagne.affectations.map((a) => ({
      ...a,
      equipements: a.equipements.map((eq) => syncedById.get(eq.id_equipement) ?? eq),
    }));

    // Map `lien_canva_drive` to `url` for frontend compatibility
    const responseCampagne = {
      ...campagne,
      affectations,
      prochain_renouvellement_label,
      fichiers: campagne.fichiers.map(({ lien_canva_drive, ...rest }) => ({
        ...rest,
        url: lien_canva_drive
      }))
    };

    return NextResponse.json({ campagne: responseCampagne });

  } catch (error) {
    return handleApiError(error);
  }
}

// PUT /api/campagnes/[id] - Modifier une campagne
export async function PUT(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const authCheck = await requireCampagneEcriture(request, id, ROLES.campagnes.modification);
    if (!authCheck.ok) return authCheck.response;
    const campagneId = id;

    const body = await request.json();

    const validation = validateData(campagneUpdateSchema, body);
    if (!validation.success) {
      throw new AppError(validation.error, 400);
    }

    const existingCampagne = await prisma.campagne.findUnique({
      where: { id_campagne: campagneId }
    });

    if (!existingCampagne) {
      throw new AppError("Campagne non trouvée", 404);
    }

    // Seul l'ADMIN peut modifier les informations de base de la campagne (nom, client, service, lieu, dates, prestataire/quantité, etc.).
    // Le superviseur ne peut modifier que les éléments opérationnels (description, objectif, image de couverture).
    if (authCheck.user.type_user !== UserType.ADMIN) {
      const BASE_FIELDS = [
        'nom_campagne',
        'id_client',
        'id_service',
        'id_lieu',
        'date_debut',
        'date_fin',
        'quantite_service',
        'nbr_prestataire',
        'type_campagne',
        'id_proforma',
      ] as const;

      const modifiedBaseFields = BASE_FIELDS.filter((field) => {
        const newVal = validation.data[field];
        if (newVal === undefined) return false;
        if (field === 'date_debut' || field === 'date_fin') {
          return new Date(newVal).getTime() !== new Date(existingCampagne[field] as Date).getTime();
        }
        return newVal !== existingCampagne[field];
      });

      if (modifiedBaseFields.length > 0) {
        throw new AppError("Seul un administrateur peut modifier les informations de base de la campagne", 403);
      }
    }

    // Seul l'ADMIN réaffecte une campagne : un superviseur pourrait sinon la céder ou se l'attribuer.
    if (
      authCheck.user.type_user !== UserType.ADMIN &&
      validation.data.id_superviseur !== undefined &&
      validation.data.id_superviseur !== existingCampagne.id_superviseur
    ) {
      throw new AppError("Seul un administrateur peut changer le superviseur d'une campagne", 403);
    }

    // Vérifier le superviseur si fourni dans la mise à jour
    if (validation.data.id_superviseur) {
      const superviseur = await prisma.user.findUnique({
        where: { id_user: validation.data.id_superviseur }
      });

      if (!superviseur) {
        throw new AppError("Superviseur non trouvé", 404);
      }

      if (superviseur.type_user !== UserType.SUPERVISEUR_CAMPAGNE) {
        throw new AppError("L'utilisateur spécifié n'est pas un superviseur", 400);
      }
    }

    // Vérifier que la proforma existe si fournie
    if (validation.data.id_proforma) {
      await getProforma(validation.data.id_proforma);
    }

    const updatedCampagne = await prisma.campagne.update({
      where: { id_campagne: campagneId },
      data: validation.data,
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
        updated_at: true,
        id_proforma: true,
        image_couverture: true,
        numero_campagne: true,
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
            id_user: true,
            nom: true,
            prenom: true
          }
        }
      }
    });

    return NextResponse.json({
      message: "Campagne modifiée avec succès",
      campagne: updatedCampagne
    });

  } catch (error) {
    return handleApiError(error);
  }
}

// DELETE /api/campagnes/[id] - Supprimer une campagne
export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const authCheck = await requireRoles(request, ROLES.campagnes.suppression);
    if (!authCheck.ok) return authCheck.response;

    const { id } = await params;
    const campagneId = id;

    const existingCampagne = await prisma.campagne.findUnique({
      where: { id_campagne: campagneId }
    });

    if (!existingCampagne) {
      throw new AppError("Campagne non trouvée", 404);
    }

    // Vérifier si la campagne a des affectations, fichiers ou rapports journaliers
    // (rapports_journaliers n'a pas de cascade de suppression définie dans le schéma)
    const relatedData = await prisma.campagne.findUnique({
      where: { id_campagne: campagneId },
      include: {
        _count: {
          select: {
            affectations: true,
            fichiers: true,
            rapports_journaliers: true
          }
        }
      }
    });

    if (relatedData && (relatedData._count.affectations > 0 || relatedData._count.fichiers > 0 || relatedData._count.rapports_journaliers > 0)) {
      throw new AppError(
        "Impossible de supprimer cette campagne car elle a des prestataires affectés, des fichiers ou des rapports journaliers associés",
        400
      );
    }

    await prisma.campagne.delete({
      where: { id_campagne: campagneId }
    });

    return NextResponse.json({
      message: "Campagne supprimée avec succès"
    });

  } catch (error) {
    return handleApiError(error);
  }
}