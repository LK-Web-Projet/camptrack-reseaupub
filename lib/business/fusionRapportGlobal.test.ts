import { describe, it, expect } from "vitest";
import { fusionnerRapportGlobal, fusionnerPrestataires, sansDoublon } from "./fusionRapportGlobal";
import type { DonneesRapportCampagne } from "./rapportCampagne";

type Presta = {
    id: string;
    nom: string;
    montant: number;
    statut?: string;
    photo?: string | null;
};

const presta = ({ id, nom, montant, statut = "ACTIF", photo = null }: Presta) => ({
    idPrestataire: id,
    nom,
    prenom: "Test",
    statut,
    photo,
    paiementBase: montant,
    paiementFinal: montant,
    montantAPayer: montant,
    sanction: 0,
    dateAssignation: new Date("2026-01-01"),
});

const fiche = (surcharge: Record<string, unknown> = {}) => ({
    client: "Client SA",
    lieux: ["Cotonou"],
    heureDebut: "08h00",
    heureFin: "17h00",
    superviseur: { nom: "Sup Un", contact: null },
    nbAgents: 0,
    materiel: ["Kakemono"],
    etatApres: ["Bon"],
    quantite: 100,
    itineraires: ["Étoile rouge - Ganhi"],
    photos: false,
    videos: false,
    saisie: null,
    ...surcharge,
});

const periode = (
    id: string,
    nom: string,
    debut: string,
    fin: string,
    prestataires: ReturnType<typeof presta>[],
    ficheSurcharge: Record<string, unknown> = {}
) =>
    ({
        campagne: { id, nom, description: null, objectif: null, type: null, status: "TERMINEE", dateDebut: new Date(debut), dateFin: new Date(fin), imageCouverture: null, dateGeneration: "" },
        serviceNom: "Hôtesses",
        necessiteVehicule: false,
        fiche: fiche(ficheSurcharge),
        imageCouverture: null,
        kpis: {
            totalPrestataires: prestataires.length,
            nbPrestatairesCible: 4,
            tauxCouverture: null,
            budgetTotal: prestataires.reduce((s, p) => s + p.paiementFinal, 0),
            totalPaye: 0,
            resteAPayer: 0,
            totalPenalites: 0,
            dureejours: 10,
            totalDommages: 0,
            totalFichiers: 0,
        },
        prestataires,
        visualEvidence: [],
    }) as unknown as DonneesRapportCampagne;

describe("sansDoublon", () => {
    it("retire les doublons sans tenir compte de la casse et garde le premier", () => {
        expect(sansDoublon(["Cotonou", "cotonou ", null, "", "Porto-Novo"])).toEqual(["Cotonou", "Porto-Novo"]);
    });
});

describe("fusionnerPrestataires", () => {
    it("regroupe une même personne sur plusieurs périodes et additionne ses montants", () => {
        const resultat = fusionnerPrestataires([
            { prestataires: [presta({ id: "a", nom: "AHO", montant: 10000, photo: "p1.jpg" }), presta({ id: "b", nom: "BIO", montant: 5000 })] },
            { prestataires: [presta({ id: "a", nom: "AHO", montant: 12000, photo: null })] },
        ] as never);
        const aho = resultat.find((p) => p.idPrestataire === "a")!;
        expect(resultat).toHaveLength(2);
        expect(aho.montantAPayer).toBe(22000);
        expect(aho.nbPeriodes).toBe(2);
        // Pas de photo sur la 2e période : on garde celle de la 1re
        expect(aho.photo).toBe("p1.jpg");
    });

    it("ignore les affectations annulées", () => {
        const resultat = fusionnerPrestataires([
            { prestataires: [presta({ id: "a", nom: "AHO", montant: 10000 }), presta({ id: "c", nom: "CAKPO", montant: 9000, statut: "ANNULE" })] },
            { prestataires: [presta({ id: "a", nom: "AHO", montant: 10000, statut: "ANNULE" })] },
        ] as never);
        expect(resultat.map((p) => p.idPrestataire)).toEqual(["a"]);
        expect(resultat[0].montantAPayer).toBe(10000);
        expect(resultat[0].nbPeriodes).toBe(1);
    });
});

describe("fusionnerRapportGlobal", () => {
    const origine = periode("c1", "Campagne X", "2026-01-01", "2026-01-10", [
        presta({ id: "a", nom: "AHO", montant: 10000 }),
        presta({ id: "b", nom: "BIO", montant: 5000 }),
    ]);
    const renouvellement = periode(
        "c2",
        "Campagne X (Renouvellement 1)",
        "2026-02-01",
        "2026-02-10",
        [presta({ id: "a", nom: "AHO", montant: 12000 })],
        { heureDebut: "07h30", heureFin: "18h15", lieux: ["cotonou", "Calavi"], superviseur: { nom: "Sup Deux", contact: "0102" }, photos: true }
    );
    const global = fusionnerRapportGlobal([origine, renouvellement], { flux: "ELEVE" });

    it("couvre toute la période et garde le nom de la campagne d'origine", () => {
        expect(global.campagne.nom).toBe("Campagne X");
        expect(new Date(global.campagne.dateDebut!).toISOString().slice(0, 10)).toBe("2026-01-01");
        expect(new Date(global.campagne.dateFin!).toISOString().slice(0, 10)).toBe("2026-02-10");
        expect(global.global.nbRenouvellements).toBe(1);
    });

    it("donne une ligne par période dans le récapitulatif", () => {
        expect(global.periodes.map((p) => p.libelle)).toEqual(["Campagne initiale", "Campagne X (Renouvellement 1)"]);
        expect(global.periodes.map((p) => p.montant)).toEqual([15000, 12000]);
        expect(global.periodes.map((p) => p.nbAgents)).toEqual([2, 1]);
    });

    it("compte chaque personne une seule fois et additionne les montants", () => {
        expect(global.prestataires).toHaveLength(2);
        expect(global.kpis.totalPrestataires).toBe(2);
        expect(global.kpis.budgetTotal).toBe(27000);
        expect(global.kpis.dureejours).toBe(20);
        expect(global.kpis.tauxCouverture).toBe(50);
    });

    it("réunit la fiche de suivi de toutes les périodes", () => {
        const f = global.fiche!;
        expect(f.lieux).toEqual(["Cotonou", "Calavi"]);
        expect(f.heureDebut).toBe("07h30");
        expect(f.heureFin).toBe("18h15");
        expect(f.superviseur?.nom).toBe("Sup Deux");
        expect(f.nbAgents).toBe(2);
        expect(f.quantite).toBe(200);
        expect(f.photos).toBe(true);
        expect(f.saisie).toEqual({ flux: "ELEVE" });
    });

    it("refuse une liste vide", () => {
        expect(() => fusionnerRapportGlobal([], null)).toThrow();
    });
});
