import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAdmin, requireRoles } from "@/lib/middleware/authMiddleware";
import { prestataireCreateSchema, validateData } from "@/lib/validation/prestataireSchemas";
import { validateDonnees } from "@/lib/validation/champsDynamiquesSchemas";
import { ROLES } from "@/lib/permissions";
import { handleApiError, AppError } from "@/lib/utils/errorHandler";
import { verifierAbsenceDoublon } from "@/lib/business/doublonsPrestataires";
import { verifierLienSuperviseur } from "@/lib/business/lienSuperviseur";
import { Prisma, TypePanneau } from "@prisma/client";
import { conditionPrestataireActif, conditionPrestatairePassif, enrichirStatutActivite } from "@/lib/business/statutActivite";
import { preparerServicesPrestataire, regrouperDonnees, repartirDonnees, conditionPrestataireDuService } from "@/lib/business/servicesPrestataire";

async function generateNextIdOp(id_service: string, tx: Prisma.TransactionClient): Promise<string> {
  const prestataires = await tx.prestataire.findMany({
    where: { id_service },
    select: { id_verification: true }
  });

  const ids = prestataires
    .map(p => parseInt(p.id_verification || '0', 10))
    .filter(n => !isNaN(n));

  const maxId = ids.length > 0 ? Math.max(...ids) : 0;
  return (maxId + 1).toString();
}

interface PrestataireCreateInput {
  id_service: string;
  nom: string;
  prenom: string;
  contact: string;
  disponible?: boolean;
  type_panneau?: TypePanneau | null;
  couleur?: string | null;
  marque?: string | null;
  modele?: string | null;
  plaque?: string | null;
  contrat_valide?: boolean | null;
  equipe_gps?: boolean | null;
  etat_vehicule?: number | null;
  score?: number | null;
  photos?: string[];
  fichiers?: { url: string; nom: string; type: string }[];
  // PAIEMENT MOMO
  numero_momo?: string | null;
  nom_compte_momo?: string | null;
  // Compte superviseur de la même personne
  id_utilisateur?: string | null;
  // Champs personnalisés du service (champs_prestataire), validés dynamiquement — voir POST.
  donnees?: Record<string, unknown> | null;
  services_secondaires?: string[];
  confirmer_doublon?: boolean;
}

// GET /api/prestataires - Lister tous les prestataires avec filtres avancés
export async function GET(request: NextRequest) {
  try {
    const authCheck = await requireRoles(request, ROLES.prestataires.lecture);
    if (!authCheck.ok) return authCheck.response;

    const { searchParams } = new URL(request.url);

    const pageParam = searchParams.get("page");
    const limitParam = searchParams.get("limit");
    const search = searchParams.get("search");
    const disponible = searchParams.get("disponible");
    const contratValide = searchParams.get("contratValide");
    const serviceId = searchParams.get("serviceId");
    const campagne = searchParams.get("campagne");
    const dateDebut = searchParams.get("dateDebut");
    const dateFin = searchParams.get("dateFin");

    // Construction du filtre
    const where: Prisma.PrestataireWhereInput = {};

    // Filtres simples
    if (disponible !== null) {
      if (disponible === "true") where.disponible = true;
      if (disponible === "false") where.disponible = false;
    }

    if (contratValide !== null) {
      if (contratValide === "true") where.contrat_valide = true;
      if (contratValide === "false") where.contrat_valide = false;
    }

    // Service principal OU secondaire : un prestataire polyvalent apparaît dans chacun de ses services.
    if (serviceId) {
      where.AND = [conditionPrestataireDuService(serviceId)];
    }

    // Prestataires qui pourraient recevoir ce service en secondaire : service principal de la même
    // famille, mais ne couvrant pas encore ce service (proposés à l'affectation d'une campagne).
    const compatiblesAvecService = searchParams.get("compatiblesAvecService");
    if (compatiblesAvecService) {
      const cible = await prisma.service.findUnique({
        where: { id_service: compatiblesAvecService },
        select: { famille: true },
      });
      if (!cible) throw new AppError("Service non trouvé", 404);
      where.AND = [
        ...(Array.isArray(where.AND) ? where.AND : []),
        { service: { famille: cible.famille } },
        { NOT: conditionPrestataireDuService(compatiblesAvecService) },
      ];
    }

    // Recherche textuelle améliorée
    if (search) {
      where.OR = [
        { nom: { contains: search, mode: "insensitive" } },
        { prenom: { contains: search, mode: "insensitive" } },
        { contact: { contains: search, mode: "insensitive" } },
        { marque: { contains: search, mode: "insensitive" } },
        { couleur: { contains: search, mode: "insensitive" } },
        { modele: { contains: search, mode: "insensitive" } },
        { plaque: { contains: search, mode: "insensitive" } },
        { id_verification: { contains: search, mode: "insensitive" } },
        { service: { nom: { contains: search, mode: "insensitive" } } },
        { services_secondaires: { some: { service: { nom: { contains: search, mode: "insensitive" } } } } },
      ];
    }

    // Filtrer par campagne spécifique
    if (campagne) {
      where.affectations = {
        some: {
          id_campagne: campagne,
        },
      };
    }

    // Filtrer par période de campagne
    if (dateDebut || dateFin) {
      where.affectations = where.affectations || { some: {} };
      // @ts-expect-error -- Complex relation filtering
      where.affectations.some.campagne = {
        AND: [
          dateDebut ? { date_debut: { gte: new Date(dateDebut) } } : {},
          dateFin ? { date_fin: { lte: new Date(dateFin) } } : {},
        ].filter(obj => Object.keys(obj).length > 0),
      };
    }

    // Règle des 3 mois (voir lib/business/statutActivite.ts)
    const statutActivite = searchParams.get("statutActivite");
    if (statutActivite === "ACTIF" || statutActivite === "PASSIF") {
      const condition = statutActivite === "ACTIF" ? conditionPrestataireActif() : conditionPrestatairePassif();
      where.AND = Array.isArray(where.AND) ? [...where.AND, condition] : where.AND ? [where.AND, condition] : [condition];
    }

    // Options Prisma dynamiques
    const prismaOptions: Prisma.PrestataireFindManyArgs = {
      where,
      select: {
        id_prestataire: true,
        id_service: true,
        nom: true,
        prenom: true,
        contact: true,
        disponible: true,
        type_panneau: true,
        couleur: true,
        marque: true,
        modele: true,
        plaque: true,
        id_verification: true,
        contrat_valide: true,
        equipe_gps: true,
        etat_vehicule: true,
        score: true,
        numero_momo: true,
        nom_compte_momo: true,
        created_at: true,

        service: {
          select: {
            id_service: true,
            code: true,
            nom: true,
          },
        },
        services_secondaires: {
          select: { service: { select: { id_service: true, code: true, nom: true } } },
          orderBy: { created_at: "asc" },
        },
        // Dernier incident GRAVE (s'il existe) — utilisé pour afficher un avertissement avant
        // d'assigner ce prestataire à une nouvelle campagne (voir DetailCampagne.tsx).
        incidents: {
          where: { gravite: "GRAVE" },
          take: 1,
          orderBy: { date_incident: "desc" },
          select: {
            id_incident: true,
            date_incident: true,
            commentaire: true,
            type_incident: { select: { nom: true } },
          },
        },
        affectations: {
          take: 1,
          orderBy: {
            date_creation: "desc",
          },
          select: {
            date_creation: true,
            date_fin: true,
            campagne: {
              select: {
                id_campagne: true,
                nom_campagne: true,
                date_debut: true,
                date_fin: true,
                status: true,
              },
            },
          },
        },
        _count: {
          select: {
            affectations: true,
            dommages: true,
          },
        },
      },
      orderBy: { nom: "asc" },
    };

    // Pagination OPTIONNELLE
    let pagination = null;
    let rawPrestataires;

    if (pageParam && limitParam) {
      const page = parseInt(pageParam);
      const limit = parseInt(limitParam);
      const skip = (page - 1) * limit;

      prismaOptions.skip = skip;
      prismaOptions.take = limit;

      const [total, fetchedPrestataires] = await Promise.all([
        prisma.prestataire.count({ where }),
        prisma.prestataire.findMany(prismaOptions),
      ]);

      rawPrestataires = fetchedPrestataires;

      pagination = {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      };
    } else {
      rawPrestataires = await prisma.prestataire.findMany(prismaOptions);
    }

    // Statut d'activité : connu d'avance si la liste est filtrée dessus, sinon une requête avec la même
    // condition que le filtre pour que badge et filtre ne puissent pas diverger.
    let idsActifs: Set<string>;
    if (statutActivite === "ACTIF" || statutActivite === "PASSIF") {
      idsActifs = new Set(statutActivite === "ACTIF" ? rawPrestataires.map((p) => p.id_prestataire) : []);
    } else {
      const actifs = await prisma.prestataire.findMany({
        where: { AND: [{ id_prestataire: { in: rawPrestataires.map((p) => p.id_prestataire) } }, conditionPrestataireActif()] },
        select: { id_prestataire: true },
      });
      idsActifs = new Set(actifs.map((p) => p.id_prestataire));
    }

    const prestataires = (rawPrestataires as any[]).map((p) =>
      enrichirStatutActivite(p, idsActifs.has(p.id_prestataire))
    );

    return NextResponse.json({
      prestataires,
      ...(pagination && { pagination }),
    });

  } catch (error) {
    return handleApiError(error);
  }
}

// POST /api/prestataires - Créer un nouveau prestataire
export async function POST(request: NextRequest) {
  try {
    const authCheck = await requireRoles(request, ROLES.prestataires.ecriture);
    if (!authCheck.ok) return authCheck.response;

    const body = await request.json();

    const validation = validateData<PrestataireCreateInput>(prestataireCreateSchema, body);
    if (!validation.success) {
      throw new AppError(validation.error, 400);
    }

    const data = validation.data;

    const {
      id_service,
      nom,
      prenom,
      contact,
      disponible,
      type_panneau,
      couleur,
      marque,
      modele,
      plaque,
      // id_verification, // Retiré de la validation
      contrat_valide,
      equipe_gps,
      etat_vehicule,
      score,
    } = data;


    // Vérifications avant la transaction : avec une base lente, elles dépassaient sa durée maximale
    // (P2028) et rien n'était enregistré.
    // Service principal + services secondaires (même famille), et champs personnalisés actifs de
    // l'ensemble pour valider `donnees`.
    const idsSecondaires = data.services_secondaires ?? [];
    const { principal: service, champs } = await preparerServicesPrestataire(prisma, id_service, idsSecondaires);

    // Champs véhicule ignorés silencieusement (pas rejetés) si le service n'en a pas besoin —
    // évite de casser les formulaires qui enverraient encore ces champs par erreur/habitude.
    // Seul le service principal compte : un service secondaire n'exige jamais de véhicule.
    const necessiteVehicule = service.necessite_vehicule;

    // Champs personnalisés : validés/coercés dynamiquement à partir des champs actifs.
    const donneesSaisies = regrouperDonnees(champs, data.donnees);
    const donneesValidation = validateDonnees(champs, donneesSaisies);
    if (!donneesValidation.success) {
      throw new AppError(donneesValidation.error, 400);
    }

    // Pas de deuxième fiche pour la même personne (même téléphone, ou même nom sans confirmation).
    await verifierAbsenceDoublon(prisma, { contact, nom, prenom, famille: service.famille }, data.confirmer_doublon === true);

    // Vérifier l'unicité de la plaque si fournie (uniquement pertinent si véhicule requis)
    if (necessiteVehicule && plaque) {
      const plaqueExistante = await prisma.prestataire.findFirst({
        where: { plaque }
      });
      if (plaqueExistante) {
        throw new AppError("Un prestataire avec cette plaque existe déjà", 409);
      }
    }

    if (data.id_utilisateur) await verifierLienSuperviseur(prisma, data.id_utilisateur);

    // Transaction : seulement le numéro suivant et la création (le couple service + numéro est unique en base)
    const prestataire = await prisma.$transaction(async (tx) => {
      // Générer l'ID de vérification
      const id_verification = await generateNextIdOp(id_service, tx);

      // Créer le prestataire
      return tx.prestataire.create({
        data: {
          service: { connect: { id_service } },
          nom,
          prenom,
          contact,
          disponible: disponible !== undefined ? disponible : true,
          // CHAMPS VÉHICULE INTÉGRÉS — ignorés si le service n'a pas besoin de véhicule
          type_panneau: necessiteVehicule ? (type_panneau || null) : null,
          couleur: necessiteVehicule ? (couleur || null) : null,
          marque: necessiteVehicule ? (marque || null) : null,
          modele: necessiteVehicule ? (modele || null) : null,
          plaque: necessiteVehicule ? (plaque || null) : null,
          id_verification, // Génération auto sécurisée
          contrat_valide: contrat_valide !== undefined ? contrat_valide : null,
          equipe_gps: necessiteVehicule ? (equipe_gps !== undefined ? equipe_gps : null) : null,
          etat_vehicule: necessiteVehicule ? (etat_vehicule !== undefined ? etat_vehicule : null) : null,
          score: score !== undefined ? score : null,
          // CHAMPS PAIEMENT MOMO
          numero_momo: data.numero_momo || null,
          nom_compte_momo: data.nom_compte_momo || null,
          ...(data.id_utilisateur ? { utilisateur: { connect: { id_user: data.id_utilisateur } } } : {}),
          // Champs personnalisés du service
          donnees: repartirDonnees(champs, null, donneesValidation.data, Object.keys(donneesSaisies)) as Prisma.InputJsonValue,
          ...(idsSecondaires.length > 0 ? {
            services_secondaires: {
              create: [...new Set(idsSecondaires)].map((id) => ({ id_service: id }))
            }
          } : {}),
          ...(data.photos && data.photos.length > 0 ? {
            photos: {
              create: data.photos.map((url) => ({ url }))
            }
          } : {}),
          ...(data.fichiers && data.fichiers.length > 0 ? {
            fichiers: {
              create: data.fichiers.map((file) => ({
                url: file.url,
                nom: file.nom,
                type: file.type
              }))
            }
          } : {})
        },
        select: {
          id_prestataire: true,
          nom: true,
          prenom: true,
          contact: true,
          disponible: true,
          // Afficher aussi les infos véhicule
          type_panneau: true,
          plaque: true,
          couleur: true,
          marque: true,
          modele: true,
          id_verification: true,
          contrat_valide: true,
          equipe_gps: true,
          etat_vehicule: true,
          score: true,
          numero_momo: true,
          nom_compte_momo: true,
          donnees: true,
          utilisateur: { select: { id_user: true, nom: true, prenom: true } },
          created_at: true,
          service: {
            select: {
              nom: true
            }
          },
          services_secondaires: {
            select: { service: { select: { id_service: true, code: true, nom: true } } }
          }
        }
      });
    }, { maxWait: 10000, timeout: 30000 });

    return NextResponse.json({
      message: "Prestataire créé avec succès",
      prestataire
    }, { status: 201 });

  } catch (error) {
    return handleApiError(error);
  }
}