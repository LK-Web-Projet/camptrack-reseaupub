/**
 * Script de correction de la disponibilité des prestataires
 *
 * Problème : Suite à un bug, des prestataires peuvent être marqués `disponible: true`
 * alors qu'ils ont une affectation ACTIF ou INACTIF sur une campagne en cours.
 *
 * Ce script corrige ces incohérences en remettant `disponible: false` pour tous
 * les prestataires qui ont au moins une affectation active.
 *
 * Usage : pnpm exec tsx scripts/fix-provider-availability.ts
 */

import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

async function main() {
    console.log("=== Correction de la disponibilité des prestataires ===\n");

    // 1. Trouver les prestataires marqués disponible: true
    //    mais qui ont une affectation ACTIF ou INACTIF
    const prestatairesMalMarques = await prisma.prestataire.findMany({
        where: {
            disponible: true,
            affectations: {
                some: {
                    status: { in: ["ACTIF", "INACTIF"] },
                    campagne: {
                        status: { notIn: ["TERMINEE", "ANNULEE"] }
                    }
                }
            }
        },
        select: {
            id_prestataire: true,
            nom: true,
            prenom: true,
            disponible: true,
            affectations: {
                where: {
                    status: { in: ["ACTIF", "INACTIF"] },
                    campagne: {
                        status: { notIn: ["TERMINEE", "ANNULEE"] }
                    }
                },
                select: {
                    status: true,
                    id_campagne: true,
                    campagne: {
                        select: {
                            nom_campagne: true,
                            status: true
                        }
                    }
                }
            }
        }
    });

    if (prestatairesMalMarques.length === 0) {
        console.log("✅ Aucune incohérence détectée. Tous les prestataires sont correctement marqués.\n");
        return;
    }

    console.log(`⚠️  ${prestatairesMalMarques.length} prestataire(s) avec une incohérence détectée :\n`);

    for (const p of prestatairesMalMarques) {
        console.log(`  - ${p.nom} ${p.prenom} (${p.id_prestataire})`);
        for (const a of p.affectations) {
            console.log(`      → Affectation ACTIVE sur : "${a.campagne.nom_campagne}" (statut campagne: ${a.campagne.status}, statut affectation: ${a.status})`);
        }
    }

    console.log(`\n🔧 Correction en cours...`);

    // 2. Mettre à jour tous les prestataires concernés → disponible: false
    const ids = prestatairesMalMarques.map(p => p.id_prestataire);
    const result = await prisma.prestataire.updateMany({
        where: { id_prestataire: { in: ids } },
        data: { disponible: false }
    });

    console.log(`\n✅ ${result.count} prestataire(s) corrigé(s) → disponible: false`);
    console.log("\n=== Correction terminée ===");
}

main()
    .catch((e) => {
        console.error("❌ Erreur lors de la correction :", e);
        process.exit(1);
    })
    .finally(async () => {
        await prisma.$disconnect();
    });
