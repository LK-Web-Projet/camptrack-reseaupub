// Script temporaire de vérification (LECTURE SEULE) — à supprimer.
import "dotenv/config";
import { prisma } from "@/lib/prisma";
import { construireRapportGlobal, idsRenouvellements } from "@/lib/business/rapportCampagneGlobal";
import { construireRapportCampagne } from "@/lib/business/rapportCampagne";
import { renderToFile } from "@react-pdf/renderer";
import { createElement } from "react";
import CampaignReport, { type ReportData } from "@/components/reports/CampaignReport";

const ADMIN = { id_user: "verif", type_user: "ADMIN", role: { code: "ADMIN", restreindre_campagnes: false } } as never;
const BASE = "http://localhost:3000";

async function erreur(libelle: string, f: () => Promise<unknown>) {
    try {
        await f();
        console.log(`  ✗ ${libelle} : AUCUNE erreur (inattendu)`);
    } catch (e) {
        const err = e as { message?: string; statusCode?: number; status?: number };
        console.log(`  ✓ ${libelle} : ${err.statusCode ?? err.status ?? "?"} « ${err.message} »`);
    }
}

async function main() {
    const origines = ["cmqmgiwyr0005v66supdnjudj", "cms33er1y0007cgv83ymcttex"];
    const dossier = process.argv[2];

    for (const id of origines) {
        const enfants = await idsRenouvellements(id);
        const r = await construireRapportGlobal(id, BASE, ADMIN);
        console.log(`\n=== ${r.campagne.nom} (${id})`);
        console.log(`  descendants trouvés : ${enfants.length}, périodes dans le rapport : ${r.periodes.length}`);
        for (const p of r.periodes) {
            console.log(`   • ${p.libelle} | ${p.dateDebut ? new Date(p.dateDebut).toLocaleDateString("fr-FR") : "-"} → ${p.dateFin ? new Date(p.dateFin).toLocaleDateString("fr-FR") : "-"} | ${p.dureeJours} j | agents=${p.nbAgents} | ${p.montant} F | ${p.statut}`);
        }
        console.log(`  période globale : ${new Date(r.campagne.dateDebut!).toLocaleDateString("fr-FR")} → ${new Date(r.campagne.dateFin!).toLocaleDateString("fr-FR")}`);
        console.log(`  prestataires fusionnés : ${r.prestataires.map((p) => `${p.nom} ${p.prenom} (${p.nbPeriodes} pér., ${p.montantAPayer} F, photo=${p.photo ? "oui" : "non"})`).join(" ; ")}`);
        console.log(`  fiche : lieux=${JSON.stringify(r.fiche?.lieux)} heures=${r.fiche?.heureDebut}-${r.fiche?.heureFin} superviseur=${r.fiche?.superviseur?.nom ?? "-"} agents=${r.fiche?.nbAgents}`);
        // Cohérence : somme des périodes = total du tableau par personne
        const totalPeriodes = r.periodes.reduce((s, p) => s + p.montant, 0);
        const totalPersonnes = r.prestataires.reduce((s, p) => s + (p.montantAPayer ?? 0), 0);
        console.log(`  cohérence montants : périodes=${totalPeriodes} / personnes=${totalPersonnes} → ${totalPeriodes === totalPersonnes ? "OK" : "ÉCART"}`);

        // Rendu PDF réel (photos laissées en URL : react-pdf les télécharge directement)
        const fichier = `${dossier}/global-${id}.pdf`;
        await renderToFile(createElement(CampaignReport, { data: r as unknown as ReportData }) as never, fichier);
        console.log(`  PDF : ${fichier}`);
    }

    // Rapport d'une seule période : toujours fonctionnel
    const simple = await construireRapportCampagne(origines[0], BASE);
    console.log(`\nRapport simple (période seule) : ${simple.campagne.nom}, ${simple.prestataires.length} prestataire(s), fiche=${simple.fiche ? "oui" : "non"}`);

    console.log("\nCas refusés :");
    const unRenouvellement = (await idsRenouvellements(origines[0]))[0];
    await erreur("depuis un renouvellement", () => construireRapportGlobal(unRenouvellement, BASE, ADMIN));
    const avecVehicule = await prisma.campagne.findFirst({ where: { id_campagne_parent: null, service: { necessite_vehicule: true } }, select: { id_campagne: true } });
    if (avecVehicule) await erreur("service avec véhicule", () => construireRapportGlobal(avecVehicule.id_campagne, BASE, ADMIN));
    const sansRenouv = await prisma.campagne.findFirst({ where: { id_campagne_parent: null, service: { necessite_vehicule: false }, renouvellements: { none: {} } }, select: { id_campagne: true } });
    if (sansRenouv) await erreur("sans renouvellement", () => construireRapportGlobal(sansRenouv.id_campagne, BASE, ADMIN));
    await erreur("campagne inexistante", () => construireRapportGlobal("inexistante", BASE, ADMIN));

    // Superviseur sans lien avec ces campagnes : ne voit aucun renouvellement → refus explicite
    const SUP = { id_user: "superviseur-inconnu", type_user: "SUPERVISEUR_CAMPAGNE", role: { code: "SUPERVISEUR", restreindre_campagnes: true } } as never;
    await erreur("superviseur hors périmètre (renouvellements masqués)", () => construireRapportGlobal(origines[0], BASE, SUP));
}

main().finally(() => prisma.$disconnect());
