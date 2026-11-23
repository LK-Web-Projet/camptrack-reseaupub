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
import { exigerPaiementModifiable, penaliteSelonEtat, synchroniserPaiementVerification } from "@/lib/business/verificationMateriel";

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

    // Paiement déjà engagé (versement, lot, facture) : on refuse avant toute écriture, une nouvelle
    // ligne changerait la sanction d'un paiement figé.
    if (id_campagne && id_prestataire) {
      await exigerPaiementModifiable(prisma, id_campagne, id_prestataire, "enregistrer cette vérification");
    }

    // Pénalité : seulement pour l'état MAUVAIS. Le montant vient du matériel configuré
    // (materiels_service) s'il y en a un, sinon de la configuration de paiement globale.
    const { montant_penalite: penaliteCalculee, penalite_appliquer: penaliteAppliquer } = penaliteSelonEtat(
      etat,
      materielConfigure ? materielConfigure.montant_penalite : configPaiement?.montant_penalite ?? null
    );

    // Enregistrement + libération éventuelle du prestataire + paiement dans une seule transaction :
    // plus de vérification enregistrée sans son paiement (ou l'inverse) si une étape échoue.
    // Relations passées via `connect` (plutôt que les scalaires bruts) : avec 3 relations optionnelles
    // sur ce modèle, le client (extension Accelerate) valide parfois les scalaires bruts contre la
    // mauvaise des deux formes possibles ("Checked"/"Unchecked") — `connect` est sans ambiguïté.
    const materiels_case = await prisma.$transaction(async (tx) => {
      const cree = await tx.materielsCase.create({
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
          campagne: { select: { id_campagne: true, nom_campagne: true } },
          prestataire: { select: { id_prestataire: true, nom: true, prenom: true, contact: true } }
        }
      });

      if (id_campagne && id_prestataire && campagne && configPaiement) {
        const affectation = await tx.prestataireCampagne.findUnique({
          where: { id_campagne_id_prestataire: { id_campagne, id_prestataire } }
        });

        if (!affectation) {
          // Paiement impossible sans affectation (clé étrangère) : la vérification reste enregistrée.
          console.warn(`Affectation non trouvée pour paiement: cmp=${id_campagne}, prest=${id_prestataire}`);
        } else {
          // Libération différée : à la clôture d'une campagne, seuls les prestataires dont la
          // vérification matérielle était déjà faite sont marqués INACTIF (voir libererPrestataires
          // dans lib/business/uninstallation.ts). Si cette vérification est celle qui manquait et que
          // la campagne est terminée, on libère maintenant.
          const campagneTerminee = campagne.status === "TERMINEE" || new Date(campagne.date_fin) < new Date();
          if (campagneTerminee && affectation.status === "ACTIF") {
            await tx.prestataireCampagne.update({
              where: { id_campagne_id_prestataire: { id_campagne, id_prestataire } },
              data: { status: "INACTIF" }
            });
            await tx.prestataire.update({ where: { id_prestataire }, data: { disponible: true } });
          }

          // Renouvellement : date_creation de l'affectation remise à la date de la vérification
          if (campagne.id_campagne_parent) {
            await tx.prestataireCampagne.update({
              where: { id_campagne_id_prestataire: { id_campagne, id_prestataire } },
              data: { date_creation: new Date() }
            });
          }

          // Paiement d'installation / renouvellement (jamais celui de désinstallation) créé ou recalculé
          await synchroniserPaiementVerification(tx, id_campagne, id_prestataire, {
            creation: {
              paiement_base: configPaiement.montant_base,
              type: campagne.id_campagne_parent ? "RENOUVELLEMENT" : "INSTALLATION"
            }
          });
        }
      }

      return cree;
    });

    return NextResponse.json({
      message: "État de matériel enregistré avec succès",
      materiels_case
    }, { status: 201 });

  } catch (error) {
    return handleApiError(error);
  }
}