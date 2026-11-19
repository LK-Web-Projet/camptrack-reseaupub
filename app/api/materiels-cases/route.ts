import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireRoles } from "@/lib/middleware/authMiddleware";
import { ROLES } from "@/lib/permissions";
import {
  materielsCaseCreateSchema,
  materielsCaseQuerySchema,
  validateData,
  type MaterielsCase,
  type MaterielsQueryParams
} from "@/lib/validation/materielsCaseSchemas";
import { handleApiError, AppError } from "@/lib/utils/errorHandler";
import { getConfigurationPaiement } from "@/lib/services/paiementConfig";
import { estRestreintASesCampagnes, filtreCampagnesVisibles } from "@/lib/rbac/perimetreCampagnes";

// GET /api/materiels-cases - Lister tous les états de matériel
export async function GET(request: NextRequest) {
  try {
    const authCheck = await requireRoles(request, ROLES.materiels_cases.lecture);
    if (!authCheck.ok) return authCheck.response;

    // Récupérer et valider les query params
    const { searchParams } = new URL(request.url);
    const queryParams: Record<string, string | undefined> = {
      page: searchParams.get('page') || undefined,
      limit: searchParams.get('limit') || undefined,
      id_campagne: searchParams.get('id_campagne') || undefined,
      id_prestataire: searchParams.get('id_prestataire') || undefined,
      etat: searchParams.get('etat') || undefined,
      penalite_appliquer: searchParams.get('penalite_appliquer') || undefined
    };

    // Supprimer les clés avec des valeurs nulles (paramètres non fournis)
    Object.keys(queryParams).forEach(key => {
      if (queryParams[key] === null) {
        delete queryParams[key];
      }
    });

    const validation = validateData(materielsCaseQuerySchema, queryParams);
    if (!validation.success) {
      throw new AppError(validation.error, 400);
    }

    const { page, limit, id_campagne, id_prestataire, etat, penalite_appliquer } = validation.data as MaterielsQueryParams;
    const skip = (page - 1) * limit;

    // Construire le filtre WHERE
    const where: Record<string, unknown> = {};

    if (id_campagne) where.id_campagne = id_campagne;
    // Superviseur (rôle restreint) : vérifications de ses campagnes uniquement
    if (estRestreintASesCampagnes(authCheck.user)) where.campagne = { is: filtreCampagnesVisibles(authCheck.user) };
    if (id_prestataire) where.id_prestataire = id_prestataire;
    if (etat) where.etat = etat;
    if (penalite_appliquer !== undefined) {
      where.penalite_appliquer = penalite_appliquer;
    }

    // Compter le total et récupérer les enregistrements en parallèle
    const [total, materiels_cases] = await Promise.all([
      prisma.materielsCase.count({ where }),
      prisma.materielsCase.findMany({
        where,
        include: {
          campagne: {
            select: {
              id_campagne: true,
              nom_campagne: true,
              date_debut: true,
              date_fin: true,
              status: true,
              client: {
                select: {
                  id_client: true,
                  nom: true,
                  type_client: true
                }
              }
            }
          },
          prestataire: {
            select: {
              id_prestataire: true,
              nom: true,
              prenom: true,
              contact: true,
              type_panneau: true,
              plaque: true,
              marque: true,
              modele: true
            }
          }
        },
        orderBy: { date_creation: 'desc' },
        skip,
        take: limit
      })
    ]);

    return NextResponse.json({
      materiels_cases,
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

// POST /api/materiels-cases - Créer un nouvel état de matériel
export async function POST(request: NextRequest) {
  try {
    const authCheck = await requireRoles(request, ROLES.materiels_cases.ecriture);
    if (!authCheck.ok) return authCheck.response;

    const body = await request.json();

    // Valider les données d'entrée
    const validation = validateData(materielsCaseCreateSchema, body);
    if (!validation.success) {
      throw new AppError(validation.error, 400);
    }

    const {
      id_campagne,
      id_prestataire,
      nom_materiel,
      etat,
      description,
      photo_url,
      preuve_media,
      id_materiel_service
    } = validation.data as MaterielsCase;

    // Vérifier que la campagne existe si fournie, et récupérer les infos nécessaires
    // au calcul du paiement (service + type de client + campagne parente)
    let campagne: {
      id_campagne_parent: string | null;
      id_service: string;
      status: string;
      date_fin: Date;
      id_superviseur: string | null;
      client: { type_client: "EXTERNE" | "INTERNE" };
    } | null = null;
    let configPaiement: { montant_base: number; montant_penalite: number } | null = null;

    if (id_campagne) {
      campagne = await prisma.campagne.findUnique({
        where: { id_campagne },
        select: {
          id_campagne_parent: true,
          id_service: true,
          status: true,
          date_fin: true,
          id_superviseur: true,
          client: {
            select: {
              type_client: true
            }
          }
        }
      });
      if (!campagne) {
        throw new AppError("Campagne non trouvée", 404);
      }

      // Rôle restreint (superviseur) : seulement sur la campagne qu'il supervise. Les autres rôles
      // qui ont la permission materiels_cases.ecriture (contrôleur, opérationnel…) passent.
      if (estRestreintASesCampagnes(authCheck.user)) {
        if (campagne.id_superviseur !== authCheck.user.id_user) {
          throw new AppError("Accès refusé - Vous n'êtes pas le superviseur de cette campagne", 403);
        }
      }

      // Bloque tôt si aucune configuration de paiement n'existe pour ce service + type de client
      configPaiement = await getConfigurationPaiement(campagne.id_service, campagne.client.type_client);
    } else if (estRestreintASesCampagnes(authCheck.user)) {
      throw new AppError("Une campagne est requise pour enregistrer un état de matériel", 400);
    }

    // Matériel configuré (materiels_service) : si fourni, son nom et son propre montant de pénalité
    // remplacent le nom libre envoyé et le montant global de ConfigurationPaiement — sinon
    // (id_materiel_service absent), comportement strictement inchangé pour les services qui n'ont
    // pas encore configuré de matériels.
    let materielConfigure: { nom_materiel: string; montant_penalite: number } | null = null;
    if (id_materiel_service) {
      const materiel = await prisma.materiels_service.findUnique({ where: { id_materiel_service } });
      if (!materiel) {
        throw new AppError("Matériel configuré non trouvé", 404);
      }
      if (campagne && materiel.id_service !== campagne.id_service) {
        throw new AppError("Ce matériel n'appartient pas au service de cette campagne", 400);
      }
      materielConfigure = materiel;
    }

    const nomMaterielFinal = materielConfigure?.nom_materiel ?? nom_materiel;

    // Vérifier que le prestataire existe si fourni
    if (id_prestataire) {
      const prestataire = await prisma.prestataire.findUnique({
        where: { id_prestataire }
      });
      if (!prestataire) {
        throw new AppError("Prestataire non trouvé", 404);
      }
    }

    // Vérifier si ce matériel a déjà été vérifié pour cette campagne et ce prestataire
    if (id_campagne && id_prestataire) {
      const existingCase = await prisma.materielsCase.findFirst({
        where: {
          id_campagne,
          id_prestataire,
          nom_materiel: nomMaterielFinal
        }
      });

      if (existingCase) {
        throw new AppError("Ce matériel a déjà été vérifié pour cette campagne et ce prestataire", 409);
      }
    }

    // ========================================================================
    // CALCUL AUTOMATIQUE DE LA PÉNALITÉ
    // ========================================================================
    // Si l'état est MAUVAIS, appliquer automatiquement une pénalité. Le montant vient du matériel
    // configuré (materiels_service) s'il y en a un, sinon de la configuration de paiement globale
    // (service + type de client) comme auparavant. Pour BON ou MOYEN, aucune pénalité n'est appliquée.
    // ========================================================================
    let penaliteCalculee = 0;
    let penaliteAppliquer = false;

    if (etat === 'MAUVAIS' && (materielConfigure || configPaiement)) {
      penaliteCalculee = materielConfigure ? materielConfigure.montant_penalite : configPaiement!.montant_penalite;
      penaliteAppliquer = true; // Appliquer automatiquement pour état MAUVAIS
    }

    // Créer l'enregistrement. Relations passées via `connect` (plutôt que les scalaires
    // id_campagne/id_prestataire/id_materiel_service bruts) : avec 3 relations optionnelles sur ce
    // modèle, le client (extension Accelerate) valide parfois les scalaires bruts contre la mauvaise
    // des deux formes possibles ("Checked"/"Unchecked") — `connect` est sans ambiguïté dans les deux cas.
    const materiels_case = await prisma.materielsCase.create({
      data: {
        ...(id_campagne ? { campagne: { connect: { id_campagne } } } : {}),
        ...(id_prestataire ? { prestataire: { connect: { id_prestataire } } } : {}),
        nom_materiel: nomMaterielFinal,
        etat,
        description,
        montant_penalite: penaliteCalculee,
        penalite_appliquer: penaliteAppliquer,
        photo_url: photo_url || null,
        preuve_media: preuve_media || null,
        ...(id_materiel_service ? { materiel_service: { connect: { id_materiel_service } } } : {})
      },
      include: {
        campagne: {
          select: {
            id_campagne: true,
            nom_campagne: true,
          }
        },
        prestataire: {
          select: {
            id_prestataire: true,
            nom: true,
            prenom: true,
            contact: true
          }
        }
      }
    });

    // ========================================================================
    // GESTION AUTOMATIQUE DU PAIEMENT
    // ========================================================================
    // Le paiement est créé automatiquement lors de l'enregistrement du matériel casé,
    // peu importe l'état (BON, MOYEN, MAUVAIS).
    // Les pénalités sont calculées uniquement pour l'état MAUVAIS avec penalite_appliquer = true.
    // ========================================================================
    if (id_campagne && id_prestataire) {
      try {
        // 1. Vérifier que l'affectation existe
        const affectation = await prisma.prestataireCampagne.findUnique({
          where: {
            id_campagne_id_prestataire: {
              id_campagne,
              id_prestataire
            }
          }
        });

        if (!affectation) {
          // Si pas d'affectation, on log mais on ne bloque pas (très improbable ici)
          console.warn(`Affectation non trouvée pour paiement: cmp=${id_campagne}, prest=${id_prestataire}`);
        } else {
          // Libération différée : à la clôture d'une campagne, seuls les prestataires dont la
          // vérification matérielle était déjà faite sont marqués INACTIF (voir libererPrestataires
          // dans lib/business/uninstallation.ts) — les autres restent ACTIF. Cette vérification qu'on
          // vient de créer peut donc être celle qui manquait : si la campagne est déjà terminée (ou sa
          // date de fin dépassée) et que l'affectation est encore ACTIF, on la libère maintenant.
          const campagneTerminee = campagne?.status === "TERMINEE" || (campagne && new Date(campagne.date_fin) < new Date());
          if (campagneTerminee && affectation.status === "ACTIF") {
            await prisma.prestataireCampagne.update({
              where: { id_campagne_id_prestataire: { id_campagne, id_prestataire } },
              data: { status: "INACTIF" }
            });
            await prisma.prestataire.update({
              where: { id_prestataire },
              data: { disponible: true }
            });
          }

          // Si la campagne a un parent (renouvellement), mettre à jour date_creation à la date actuelle
          if (campagne?.id_campagne_parent) {
            await prisma.prestataireCampagne.update({
              where: {
                id_campagne_id_prestataire: {
                  id_campagne,
                  id_prestataire
                }
              },
              data: {
                date_creation: new Date()
              }
            });
          }

          const paiementBase = configPaiement!.montant_base;

          // 3. Calculer la somme totale des pénalités appliquées
          const penalitesAgg = await prisma.materielsCase.aggregate({
            where: {
              id_campagne: id_campagne,
              id_prestataire: id_prestataire,
              etat: 'MAUVAIS',
              penalite_appliquer: true
            },
            _sum: { montant_penalite: true }
          });

          const totalPenalites = penalitesAgg._sum.montant_penalite ?? 0;
          const paiementFinal = Math.max(0, paiementBase - totalPenalites);

          // 4. Créer ou mettre à jour le paiement
          const existingPaiement = await prisma.paiementPrestataire.findFirst({
            where: {
              id_campagne,
              id_prestataire
            }
          });

          if (existingPaiement) {
            // Mettre à jour le paiement existant
            await prisma.paiementPrestataire.update({
              where: {
                id_paiement: existingPaiement.id_paiement
              },
              data: {
                sanction_montant: totalPenalites,
                paiement_final: paiementFinal
              }
            });
          } else {
            // Créer un nouveau paiement
            await prisma.paiementPrestataire.create({
              data: {
                id_campagne,
                id_prestataire,
                paiement_base: paiementBase,
                paiement_final: paiementFinal,
                sanction_montant: totalPenalites,
                statut_paiement: false,
                type: campagne?.id_campagne_parent ? "RENOUVELLEMENT" : "INSTALLATION"
              }
            });
          }
        }
      } catch (err) {
        // Log l'erreur mais ne pas empêcher la réponse de succès pour la création du matériel

        console.error('Erreur lors de la gestion du paiement après création MaterielsCase:', err);
      }
    }

    return NextResponse.json({
      message: "État de matériel enregistré avec succès",
      materiels_case
    }, { status: 201 });

  } catch (error) {
    return handleApiError(error);
  }
}