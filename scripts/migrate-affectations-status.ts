/**
 * Script de migration des statuts d'affectation des prestataires (PrestataireCampagne)
 *
 * Problème : Avant la mise en place de la gestion des statuts d'affectation (ACTIF/INACTIF),
 * le champ `status` était facultatif et potentiellement nul (null) dans la base de données.
 * Cela causait des incohérences de comptage (ex: 0/X) pour les anciennes campagnes.
 *
 * Solution : Ce script parcourt toutes les affectations ayant un statut nul (null),
 * et leur attribue un statut cohérent en fonction de l'état actuel de leur campagne :
 * - Si la campagne est TERMINEE ou ANNULEE -> status = "INACTIF"
 * - Si la campagne est PLANIFIEE ou EN_COURS -> status = "ACTIF"
 *
 * Usage : pnpm exec tsx scripts/migrate-affectations-status.ts
 */

import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

async function main() {
    console.log("=== Migration des statuts d'affectation des prestataires ===\n");

    // 1. Récupérer toutes les affectations sans statut
    const affectations = await prisma.prestataireCampagne.findMany({
        where: {
            status: null
        },
        include: {
            campagne: {
                select: {
                    status: true,
                    nom_campagne: true
                }
            }
        }
    });

    if (affectations.length === 0) {
        console.log("✅ Toutes les affectations ont déjà un statut défini.");
        return;
    }

    console.log(`⚠️  ${affectations.length} affectation(s) sans statut détectée(s). Début de la migration...\n`);

    let actifs = 0;
    let inactifs = 0;

    for (const aff of affectations) {
        const campaignStatus = aff.campagne?.status;
        
        // Déterminer le statut de destination cohérent :
        // Si la campagne est terminée ou annulée, l'affectation est marquée INACTIF.
        // Sinon (PLANIFIEE, EN_COURS), l'affectation est marquée ACTIF.
        const targetStatus = (campaignStatus === "TERMINEE" || campaignStatus === "ANNULEE") 
            ? "INACTIF" 
            : "ACTIF";

        await prisma.prestataireCampagne.update({
            where: {
                id_campagne_id_prestataire: {
                    id_campagne: aff.id_campagne,
                    id_prestataire: aff.id_prestataire
                }
            },
            data: {
                status: targetStatus
            }
        });

        if (targetStatus === "ACTIF") {
            actifs++;
        } else {
            inactifs++;
        }

        console.log(`  - Prestataire ID: ${aff.id_prestataire} | Campagne: "${aff.campagne?.nom_campagne}" (${campaignStatus}) -> Statut affectation fixé à : ${targetStatus}`);
    }

    console.log(`\n✅ Migration terminée avec succès !`);
    console.log(`  - Affectations migrées à ACTIF : ${actifs}`);
    console.log(`  - Affectations migrées à INACTIF : ${inactifs}`);
}

main()
    .catch((e) => {
        console.error("❌ Erreur lors de la migration :", e);
        process.exit(1);
    })
    .finally(async () => {
        await prisma.$disconnect();
    });
