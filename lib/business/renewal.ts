import { prisma } from "@/lib/prisma";
import { AppError } from "@/lib/utils/errorHandler";
import { Campagne } from "@prisma/client";
import { genererNumeroRenouvellement, creerAvecNumeroUnique } from "@/lib/business/numeroCampagne";
import { statutSelonDates } from "@/lib/business/statutCampagne";
import { debutAffectation, computeAssignmentEndDate } from "@/lib/business/dateAffectation";

/**
 * Paramètres pour le renouvellement d'une campagne
 */
export interface RenewCampaignParams {
    id_campagne: string;
    date_debut: Date;
    date_fin: Date;
    prestataire_ids?: string[]; // Optionnel : si non fourni, tous les prestataires sont reconduits
}

/**
 * Résultat du renouvellement
 */
export interface RenewCampaignResult {
    nouvelle_campagne: Campagne;
    nb_prestataires_affectes: number;
    prestataires_non_disponibles: Array<{
        id: string;
        nom: string;
        raison: string;
    }>;
}

/**
 * Renouvelle une campagne terminée en créant une nouvelle campagne liée
 * avec les mêmes paramètres et en reconduisant les prestataires.
 * 
 * Suit le même processus que la création initiale :
 * 1. Créer la campagne
 * 2. Affecter les prestataires (avec vérifications)
 * 3. Les paiements seront générés plus tard via le processus normal
 */

export async function renewCampaign(
    params: RenewCampaignParams
): Promise<RenewCampaignResult> {
    const { id_campagne, date_debut, date_fin, prestataire_ids } = params;

    // 1. VALIDATION DE LA CAMPAGNE ORIGINALE
    const campagneOriginale = await prisma.campagne.findUnique({
        where: { id_campagne },
        include: {
            affectations: {
                select: {
                    id_prestataire: true,
                    status: true,
                    date_fin: true,
                    date_desinstallation: true,
                    prestataire: {
                        include: {
                            service: true
                        }
                    }
                }
            },
            client: true,
            lieu: true,
            service: true
        }
    });

    if (!campagneOriginale) {
        throw new AppError("Campagne non trouvée", 404);
    }

    if (campagneOriginale.status === "ANNULEE") {
        throw new AppError("Impossible de renouveler une campagne annulée", 400);
    }

    // 2. DÉTERMINER LES PRESTATAIRES ÈLIGIBLES
    // On récupère uniquement les prestataires qui étaient encore actifs à la fin de la campagne.
    // Un prestataire est considéré comme actif s'il n'a pas été désinstallé prématurément
    // (pas de date_desinstallation ou date_desinstallation >= campagneOriginale.date_fin).
    const affectationsActives = campagneOriginale.affectations.filter(a => {
        if (!a.date_desinstallation) return true;
        const dateDesinstallation = new Date(a.date_desinstallation);
        const dateFinCampagne = new Date(campagneOriginale.date_fin);
        return dateDesinstallation >= dateFinCampagne;
    });


    let prestatairesToRenew = affectationsActives.map(a => a.prestataire);

    // Filtrer selon la sélection du frontend
    if (prestataire_ids && prestataire_ids.length > 0) {
        prestatairesToRenew = prestatairesToRenew.filter(p =>
            prestataire_ids.includes(p.id_prestataire)
        );
    }

    if (prestatairesToRenew.length === 0) {
        throw new AppError("Aucun prestataire actif sélectionné pour le renouvellement", 400);
    }

    // 3. VÉRIFICATIONS PAR PRESTATAIRE
    const prestataireValides: string[] = [];
    const prestataireInvalides: Array<{ id: string; nom: string; raison: string }> = [];

    // Récupérer les campagnes de renouvellement déjà créées à partir de cette campagne originale
    const renouvellementsDeja = await prisma.campagne.findMany({
        where: { id_campagne_parent: id_campagne },
        select: { id_campagne: true }
    });
    const idsExclus = [id_campagne, ...renouvellementsDeja.map(r => r.id_campagne)];

    for (const p of prestatairesToRenew) {
        // Vérification 1 : Service compatible
        if (p.id_service !== campagneOriginale.id_service) {
            prestataireInvalides.push({
                id: p.id_prestataire,
                nom: `${p.nom} ${p.prenom}`,
                raison: "Service incompatible"
            });
            continue;
        }

        // Vérification 2 : Pas d'affectation active ailleurs
        // NOTE IMPORTANTE : On ne vérifie PAS `!p.disponible` ici.
        // Pourquoi ? Parce que si la campagne précédente s'est terminée automatiquement, 
        // le flag `disponible` peut être resté à `false` par erreur ou design.
        // On vérifie donc la VRAIE disponibilité : est-ce qu'ils sont sur une AUTRE campagne active ?
        const affectationActive = await prisma.prestataireCampagne.findFirst({
            where: {
                id_prestataire: p.id_prestataire,
                id_campagne: { notIn: idsExclus }, // Exclure la campagne originale et ses autres renouvellements
                status: {
                    in: ["ACTIF", "INACTIF"]
                },
                campagne: {
                    status: { notIn: ["TERMINEE", "ANNULEE"] }
                }
            },
            include: { campagne: true }
        });

        if (affectationActive) {
            prestataireInvalides.push({
                id: p.id_prestataire,
                nom: `${p.nom} ${p.prenom}`,
                raison: `Déjà en mission active (${affectationActive.campagne.nom_campagne})`
            });
            continue;
        }

        // Si tout est bon, on l'ajoute
        prestataireValides.push(p.id_prestataire);
    }

    // 4. TRANSACTION : CRÉATION CAMPAGNE + AFFECTATIONS (+ retry si collision sur numero_campagne)
    const result = await creerAvecNumeroUnique(() => prisma.$transaction(async (tx) => {
        // 4.1 Créer la nouvelle campagne
        // Mot configurable par service (ex. "Renouvellement", "Jours"), repli "Renouvellement" si non
        // configuré.
        const motRenouvellement = (campagneOriginale.service?.mot_renouvellement || "Renouvellement").trim();

        // Avec le mot par défaut "Renouvellement", seuls les renouvellements portent ce mot — la
        // campagne d'origine n'EST pas un renouvellement, donc le premier s'appelle "Renouvellement 1"
        // (pas de décalage). Avec un mot différent (ex. "Jours"), la campagne d'origine compte comme
        // le "1" de la série continue (ex. "Jours 1" = la campagne de base elle-même), donc le premier
        // renouvellement est "Jours 2" (décalage de +1).
        const decalage = motRenouvellement === "Renouvellement" ? 0 : 1;

        // Numéro (-R{n}, inchangé) + index d'affichage du renouvellement (le numero_campagne lui-même
        // n'est PAS décalé, seul le libellé affiché dans nom_campagne l'est). Repli sur le nombre de
        // renouvellements directs déjà créés si la campagne d'origine n'a pas de numero_campagne (cas
        // legacy, avant l'introduction de ce champ).
        let numero_campagne: string | null = null;
        let renewalLabelIndex: number;
        if (campagneOriginale.numero_campagne) {
            const resultatNumero = await genererNumeroRenouvellement(tx, campagneOriginale.numero_campagne);
            numero_campagne = resultatNumero.numero;
            renewalLabelIndex = resultatNumero.index + decalage;
        } else {
            renewalLabelIndex = renouvellementsDeja.length + 1 + decalage;
        }

        // Un éventuel suffixe "(Mot N)" déjà présent (renouvellement d'un renouvellement) est retiré
        // avant d'ajouter le nouveau, pour éviter un empilement du type "Campagne (Jours 1) (Jours 1)".
        const nomBase = campagneOriginale.nom_campagne.replace(/\s*\([^()]+\s\d+\)$/, "");
        const nom_campagne = `${nomBase} (${motRenouvellement} ${renewalLabelIndex})`;

        const nouvelleCampagne = await tx.campagne.create({
            data: {
                id_client: campagneOriginale.id_client,
                id_lieu: campagneOriginale.id_lieu,
                id_service: campagneOriginale.id_service,
                id_gestionnaire: campagneOriginale.id_gestionnaire,
                id_superviseur: campagneOriginale.id_superviseur,
                id_proforma: campagneOriginale.id_proforma,
                numero_campagne,
                nom_campagne,
                description: campagneOriginale.description,
                objectif: campagneOriginale.objectif,
                quantite_service: campagneOriginale.quantite_service,
                nbr_prestataire: prestataireValides.length, // Ajusté au nombre réel
                type_campagne: campagneOriginale.type_campagne,
                // Même durée prévue que la campagne d'origine (jamais sa clé d'envoi Proforma, unique).
                duree_prevue: campagneOriginale.duree_prevue,
                unite_duree: campagneOriginale.unite_duree,
                date_debut: new Date(date_debut),
                date_fin: new Date(date_fin),
                status: statutSelonDates(date_debut, date_fin, { creation: true }),
                id_campagne_parent: id_campagne // LIEN AVEC LA CAMPAGNE PARENT
            }
        });

        // Même règle que l'affectation normale (lib/business/dateAffectation.ts) : début = début du
        // renouvellement s'il n'a pas encore commencé, sinon maintenant ; fin = début + durée du
        // renouvellement. Avant : début du renouvellement + nombre de jours du mois, sans rapport avec
        // sa durée réelle.
        const debutTravail = debutAffectation(nouvelleCampagne.date_debut);
        const dateFinPrestataire = computeAssignmentEndDate(nouvelleCampagne.date_debut, nouvelleCampagne.date_fin, debutTravail) ?? nouvelleCampagne.date_fin;

        // 4.3 Créer les affectations
        if (prestataireValides.length > 0) {
            await tx.prestataireCampagne.createMany({
                data: prestataireValides.map(pid => ({
                    id_campagne: nouvelleCampagne.id_campagne,
                    id_prestataire: pid,
                    status: "ACTIF",
                    // Début de travail : jamais avant le début du renouvellement
                    date_creation: debutTravail,
                    date_fin: dateFinPrestataire
                }))
            });

            // 4.4 Marquer les prestataires comme non disponibles
            await tx.prestataire.updateMany({
                where: { id_prestataire: { in: prestataireValides } },
                data: { disponible: false }
            });
        }

        return { nouvelleCampagne, nb_affectes: prestataireValides.length };
    }));

    return {
        nouvelle_campagne: result.nouvelleCampagne,
        nb_prestataires_affectes: result.nb_affectes,
        prestataires_non_disponibles: prestataireInvalides
    };
}
