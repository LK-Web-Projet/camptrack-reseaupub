import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { reconcilierSansBloquer } from "@/lib/business/cumulRoles";
import { resumerPaiementGroupe } from "@/lib/business/prestationGroupee";
import { getUserPermissionContext } from "@/lib/rbac/service";
import { changerSuperviseurCampagne } from "@/lib/business/changementSuperviseur";
import { recalculerPaiementsSuperviseur, actualiserCumulSuperviseur } from "@/lib/business/paiementSuperviseur";
import { requireCampagneEcriture, requireCampagneLecture } from "@/lib/middleware/authMiddleware";
import { ROLES } from "@/lib/permissions";
import { campagneUpdateSchema, validateData } from "@/lib/validation/campagneSchemas";
import { handleApiError, AppError } from "@/lib/utils/errorHandler";
import { getProforma } from "@/lib/integrations/proformaClient";
import { genererNumeroRenouvellement } from "@/lib/business/numeroCampagne";
import { syncEquitrackEquipementStatus } from "@/lib/business/equitrackSync";
import { appliquerAnnulationCampagne } from "@/lib/business/annulationCampagne";
import { notifierCampagnesTerminees } from "@/lib/business/notificationFinCampagne";

// GET /api/campagnes/[id] - Récupérer une campagne spécifique
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const authCheck = await requireCampagneLecture(request, id, ROLES.campagnes.lecture);
    if (!authCheck.ok) return authCheck.response;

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
        id_gestionnaire: true,
        duree_prevue: true,
        unite_duree: true,
        cle_integration: true,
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
            mot_renouvellement: true,
            necessite_vehicule: true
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
                id_utilisateur: true,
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
            rapports_journaliers: true,
            // Renouvellements directs : affiche le bouton « Rapport global » sur la campagne d'origine
            renouvellements: true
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
    // Superviseurs qui participent aussi : leur prestation est dans leur paiement de supervision
    const idsRelies = campagne.affectations.flatMap((a) => a.prestataire.id_utilisateur ?? []);
    // Jours terminés à jour, comme dans l'onglet Superviseurs ; un échec n'empêche pas d'ouvrir la campagne
    if (idsRelies.length > 0) {
      await actualiserCumulSuperviseur(prisma, { idCampagne: campagne.id_campagne }).catch((e: unknown) =>
        console.error("[CAMPAGNE] Échec de la mise à jour des jours de supervision", e)
      );
    }
    const supervisions = idsRelies.length > 0
      ? await prisma.paiementSuperviseur.findMany({
          where: { id_campagne: campagne.id_campagne, id_superviseur: { in: idsRelies }, type: "JOURNALIER", statut: { not: "ANNULE" } },
          select: {
            id_superviseur: true, nb_jours: true, tarif_journalier: true, montant_prestation: true, sanction_montant: true,
            montant_total: true, statut: true, date_paiement: true,
          },
        })
      : [];

    const affectations = campagne.affectations.map((a) => ({
      ...a,
      prestation_groupee: resumerPaiementGroupe(supervisions.filter((s) => s.id_superviseur === a.prestataire.id_utilisateur)),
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

    // Début et fin (à l'heure près) : la fin doit rester après le début, même si un seul des deux change
    {
      const v = validation.data as { date_debut?: string | Date; date_fin?: string | Date };
      const debut = v.date_debut !== undefined ? new Date(v.date_debut) : existingCampagne.date_debut;
      const fin = v.date_fin !== undefined ? new Date(v.date_fin) : existingCampagne.date_fin;
      if ((v.date_debut !== undefined || v.date_fin !== undefined) && fin.getTime() <= debut.getTime()) {
        throw new AppError("La fin de la campagne doit être après son début (date et heure)", 400);
      }
    }

    // Informations de base (nom, client, service, lieu, dates, quantités…) : droit séparé
    // `campagnes.modification_infos` (admin seul par défaut). Avec `campagnes.modification` seul, on ne
    // modifie que les éléments opérationnels (description, objectif, statut, image de couverture).
    const permCtx = await getUserPermissionContext(authCheck.user.id_user);
    const peut = (code: string) => permCtx.isAdmin || permCtx.hasPermission(code);
    if (!peut("campagnes.modification_infos")) {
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
        'id_gestionnaire',
        'duree_prevue',
        'unite_duree',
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
        throw new AppError(
          "Vous n'avez pas le droit de modifier les informations de base de la campagne (permission « Modifier les informations de base d'une campagne »)",
          403
        );
      }
    }

    // Changement de superviseur : droit `campagnes.superviseur` (admin seul par défaut). Traité à part
    // pour tenir le paiement superviseur à jour (répartition entre l'ancien et le nouveau).
    const { id_superviseur: nouveauSuperviseur, confirmation_annulation, ...donnees } = validation.data;

    // Une campagne annulée ne change plus de statut (ses affectations ont été annulées et ses
    // prestataires libérés : la "rouvrir" laisserait des données incohérentes). Même règle que PUT /status.
    if (
      donnees.status !== undefined &&
      existingCampagne.status === "ANNULEE" &&
      donnees.status !== "ANNULEE"
    ) {
      throw new AppError("Une campagne annulée ne peut plus changer de statut", 400);
    }
    const annulation = donnees.status === "ANNULEE" && existingCampagne.status !== "ANNULEE";
    const superviseurChange =
      nouveauSuperviseur !== undefined && (nouveauSuperviseur || null) !== existingCampagne.id_superviseur;
    if (superviseurChange && !peut("campagnes.superviseur")) {
      throw new AppError("Vous n'avez pas le droit de changer le superviseur d'une campagne", 403);
    }

    // Vérifier que la proforma existe si fournie
    if (validation.data.id_proforma) {
      await getProforma(validation.data.id_proforma);
    }

    // Gestionnaire choisi (campagne venue de Proforma) : un compte actif.
    if (validation.data.id_gestionnaire) {
      const gestionnaire = await prisma.user.findUnique({
        where: { id_user: validation.data.id_gestionnaire },
        select: { is_active: true },
      });
      if (!gestionnaire?.is_active) throw new AppError("Gestionnaire introuvable ou désactivé", 404);
    }

    if (superviseurChange) {
      await changerSuperviseurCampagne(campagneId, nouveauSuperviseur || null);
    }

    // Annulation : effets (affectations, paiements en attente, prestataires) et statut dans la même
    // transaction, après vérification des garde-fous et de la confirmation.
    if (annulation) {
      await prisma.$transaction(async (tx) => {
        await appliquerAnnulationCampagne(tx, campagneId, confirmation_annulation);
        await tx.campagne.update({ where: { id_campagne: campagneId }, data: { status: "ANNULEE" } });
      });
    }

    const updatedCampagne = await prisma.campagne.update({
      where: { id_campagne: campagneId },
      data: donnees,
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
        },
        gestionnaire: {
          select: {
            id_user: true,
            nom: true,
            prenom: true
          }
        },
        duree_prevue: true,
        unite_duree: true
      }
    });

    // Clôture depuis « Modifier » : même notification que la clôture automatique et PUT /status
    if (donnees.status === "TERMINEE" && existingCampagne.status !== "TERMINEE") {
      await notifierCampagnesTerminees([campagneId]);
    }

    // Dates changées ou campagne annulée : les paiements superviseur suivent (période, montants,
    // annulation). Un autre changement de statut (ex. → TERMINEE) ne recalcule rien, comme
    // PATCH /status : sinon une ancienne campagne enregistrée à 00:00 perdrait un jour en attente sans
    // que personne n'ait touché à ses dates.
    const datesOuAnnulation =
      (donnees.date_debut !== undefined && new Date(donnees.date_debut).getTime() !== existingCampagne.date_debut.getTime()) ||
      (donnees.date_fin !== undefined && new Date(donnees.date_fin).getTime() !== existingCampagne.date_fin.getTime()) ||
      annulation;
    if (datesOuAnnulation) {
      await recalculerPaiementsSuperviseur(prisma, campagneId);
      // Montant au niveau des jours acquis (la période prévue reste sur le paiement)
      await actualiserCumulSuperviseur(prisma, { idCampagne: campagneId });
    }
    // Service changé : la prestation d'un superviseur qui participe est regroupée ou séparée
    await reconcilierSansBloquer(prisma, campagneId);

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
    const { id } = await params;
    // Écriture (et non lecture) : un superviseur restreint ne supprime que les campagnes qu'il
    // supervise actuellement, pas celles qu'il a supervisées par le passé.
    const authCheck = await requireCampagneEcriture(request, id, ROLES.campagnes.suppression);
    if (!authCheck.ok) return authCheck.response;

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

    // Paiements superviseur : supprimés en cascade avec la campagne (schema.prisma). On refuse s'il
    // y en a un déjà réglé (même en partie), enregistré dans la caisse Proforma ou rattaché à une
    // facture : sa trace disparaîtrait de CampTrack alors que l'argent est sorti. Un paiement encore
    // en attente et jamais réglé (créé automatiquement avec la campagne) part avec elle.
    const paiementsSuperviseurRegles = await prisma.paiementSuperviseur.count({
      where: {
        id_campagne: campagneId,
        OR: [
          { statut: { in: ["PAYE", "PARTIEL"] } },
          { cash_journal_entry_id: { not: null } },
          { id_facture: { not: null } },
        ],
      },
    });
    if (paiementsSuperviseurRegles > 0) {
      throw new AppError(
        "Impossible de supprimer cette campagne car un paiement superviseur a déjà été réglé ou facturé. Annulez la campagne à la place.",
        400
      );
    }

    // Liens sans suppression en cascade : la base refuserait la suppression (erreur 500 « Erreur
    // interne »). On donne la raison exacte à la place.
    const liens = await prisma.campagne.findUnique({
      where: { id_campagne: campagneId },
      select: {
        _count: {
          select: {
            renouvellements: true,
            photos_terrain: true,
            dommages: true,
            lots_paiement: true,
          },
        },
      },
    });
    const motifsBlocage = [
      liens && liens._count.renouvellements > 0 && "des renouvellements",
      liens && liens._count.photos_terrain > 0 && "des photos terrain",
      liens && liens._count.dommages > 0 && "des constats de matériel",
      liens && liens._count.lots_paiement > 0 && "des paiements groupés",
    ].filter(Boolean);
    if (motifsBlocage.length > 0) {
      throw new AppError(
        `Impossible de supprimer cette campagne car elle a ${motifsBlocage.join(", ")} associés`,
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