import { describe, it, expect } from "vitest";
import {
  construireLigneRapport,
  construireRapportPaiements,
  nomRacine,
  type CampagneRapportData,
} from "./rapportPaiements";

function campagne(overrides: Partial<CampagneRapportData> & Pick<CampagneRapportData, "id_campagne" | "nom_campagne">): CampagneRapportData {
  return {
    id_campagne_parent: null,
    date_debut: new Date("2026-11-01"),
    superviseur: null,
    affectations: [],
    montant_paye_prestataires: 0,
    paiements_superviseur: [],
    ...overrides,
  };
}

describe("nomRacine", () => {
  it("retire le suffixe (Jour N) / (Vague N)", () => {
    expect(nomRacine("Journée verte – Moving board (Jour 2)")).toBe("Journée verte – Moving board");
    expect(nomRacine("Tricycles – BATIMAT (Vague 3)")).toBe("Tricycles – BATIMAT");
  });

  it("laisse un nom sans suffixe inchangé", () => {
    expect(nomRacine("Foire du Livre")).toBe("Foire du Livre");
  });
});

describe("construireLigneRapport", () => {
  it("compte les prestataires payés : tous leurs paiements non annulés doivent être PAYE", () => {
    const c = campagne({
      id_campagne: "c1",
      nom_campagne: "Campagne A",
      affectations: [
        { status: "TERMINE", paiements: [{ statut: "PAYE" }] },
        { status: "TERMINE", paiements: [{ statut: "PAYE" }, { statut: "EN_ATTENTE" }] },
        { status: "ACTIF", paiements: [] },
        { status: "ANNULE", paiements: [{ statut: "PAYE" }] },
      ],
    });
    const ligne = construireLigneRapport(c);
    // ANNULE exclu : 3 prestataires actifs, 1 payé (tous ses paiements PAYE)
    expect(ligne.nb_prestataires).toBe(3);
    expect(ligne.nb_payes).toBe(1);
    expect(ligne.nb_restants).toBe(2);
  });

  it("additionne les paiements superviseur non annulés, et seuls les PAYE comptent comme versés", () => {
    const c = campagne({
      id_campagne: "c1",
      nom_campagne: "Campagne A",
      superviseur: { id_user: "u1", nom: "TOSSOUDAN", prenom: "Sédric" },
      paiements_superviseur: [
        { montant_total: 3500, statut: "PAYE" },
        { montant_total: 3500, statut: "EN_ATTENTE" },
        { montant_total: 1000, statut: "ANNULE" },
      ],
    });
    const ligne = construireLigneRapport(c);
    expect(ligne.montant_a_payer_superviseur).toBe(7000);
    expect(ligne.montant_paye_superviseur).toBe(3500);
  });

  it("statut PAYE seulement si plus personne ne reste à payer et le superviseur est réglé", () => {
    const toutPaye = campagne({
      id_campagne: "c1",
      nom_campagne: "A",
      affectations: [{ status: "ACTIF", paiements: [{ statut: "PAYE" }] }],
      paiements_superviseur: [{ montant_total: 1000, statut: "PAYE" }],
    });
    expect(construireLigneRapport(toutPaye).statut).toBe("PAYE");

    const partiel = campagne({
      id_campagne: "c2",
      nom_campagne: "B",
      affectations: [
        { status: "ACTIF", paiements: [{ statut: "PAYE" }] },
        { status: "ACTIF", paiements: [{ statut: "EN_ATTENTE" }] },
      ],
      montant_paye_prestataires: 2500,
    });
    expect(construireLigneRapport(partiel).statut).toBe("PARTIEL");

    const rien = campagne({
      id_campagne: "c3",
      nom_campagne: "C",
      affectations: [{ status: "ACTIF", paiements: [{ statut: "EN_ATTENTE" }] }],
    });
    expect(construireLigneRapport(rien).statut).toBe("EN_ATTENTE");
  });

  it("une campagne sans aucun superviseur n'est jamais bloquée par le statut superviseur", () => {
    const c = campagne({
      id_campagne: "c1",
      nom_campagne: "A",
      affectations: [{ status: "ACTIF", paiements: [{ statut: "PAYE" }] }],
    });
    expect(construireLigneRapport(c).statut).toBe("PAYE");
  });

  it("un paiement prestataire annulé ne bloque pas le statut payé", () => {
    const c = campagne({
      id_campagne: "c1",
      nom_campagne: "A",
      affectations: [
        { status: "ACTIF", paiements: [{ statut: "PAYE" }, { statut: "ANNULE" }] },
        { status: "ACTIF", paiements: [{ statut: "ANNULE" }] },
      ],
    });
    const ligne = construireLigneRapport(c);
    // Le 2e n'a que des paiements annulés : il reste à payer.
    expect(ligne.nb_payes).toBe(1);
    expect(ligne.nb_restants).toBe(1);
  });

  it("paiements superviseur : seuls ceux de la période comptent dans les montants", () => {
    const c = campagne({
      id_campagne: "c1",
      nom_campagne: "A",
      paiements_superviseur: [
        { montant_total: 3000, statut: "PAYE", dans_periode: true, paye_dans_periode: true },
        { montant_total: 2000, statut: "PAYE", dans_periode: false, paye_dans_periode: false },
        { montant_total: 1500, statut: "PAYE", dans_periode: true, paye_dans_periode: false },
        { montant_total: 1000, statut: "EN_ATTENTE", dans_periode: false, paye_dans_periode: false },
      ],
    });
    const ligne = construireLigneRapport(c);
    expect(ligne.montant_a_payer_superviseur).toBe(4500);
    expect(ligne.montant_paye_superviseur).toBe(3000);
    expect(ligne.total).toBe(3000);
  });

  it("le badge suit la situation réelle : superviseur réglé hors période → pas Partiel", () => {
    const c = campagne({
      id_campagne: "c1",
      nom_campagne: "A",
      affectations: [{ status: "ACTIF", paiements: [{ statut: "PAYE" }] }],
      paiements_superviseur: [{ montant_total: 3000, statut: "PAYE", dans_periode: true, paye_dans_periode: false }],
    });
    expect(construireLigneRapport(c).statut).toBe("PAYE");

    const nonRegle = campagne({
      id_campagne: "c2",
      nom_campagne: "B",
      affectations: [{ status: "ACTIF", paiements: [{ statut: "PAYE" }] }],
      paiements_superviseur: [{ montant_total: 3000, statut: "EN_ATTENTE", dans_periode: false, paye_dans_periode: false }],
    });
    expect(construireLigneRapport(nonRegle).statut).toBe("PARTIEL");
  });

  it("une campagne sans rien à payer n'est pas marquée Payé", () => {
    const vide = campagne({ id_campagne: "c1", nom_campagne: "A" });
    expect(construireLigneRapport(vide).statut).toBe("EN_ATTENTE");

    const seulementAnnules = campagne({
      id_campagne: "c2",
      nom_campagne: "B",
      affectations: [{ status: "ANNULE", paiements: [{ statut: "PAYE" }] }],
      paiements_superviseur: [{ montant_total: 1000, statut: "ANNULE" }],
    });
    expect(construireLigneRapport(seulementAnnules).statut).toBe("EN_ATTENTE");
  });
});

describe("construireRapportPaiements", () => {
  it("regroupe une campagne mère et ses renouvellements sous un même groupe, triés par date", () => {
    const jour2 = campagne({
      id_campagne: "j2",
      nom_campagne: "Journée verte (Jour 2)",
      id_campagne_parent: "mere",
      date_debut: new Date("2026-11-11"),
    });
    const mere = campagne({
      id_campagne: "mere",
      nom_campagne: "Journée verte",
      date_debut: new Date("2026-11-09"),
    });
    const jour3 = campagne({
      id_campagne: "j3",
      nom_campagne: "Journée verte (Jour 3)",
      id_campagne_parent: "mere",
      date_debut: new Date("2026-11-13"),
    });
    const autre = campagne({ id_campagne: "x", nom_campagne: "Foire du Livre", date_debut: new Date("2026-11-10") });

    const rapport = construireRapportPaiements([jour2, mere, jour3, autre], { debut: "2026-11-09", fin: "2026-11-27" });

    expect(rapport.groupes).toHaveLength(2);
    const groupeJourneeVerte = rapport.groupes.find((g) => g.nom_campagne === "Journée verte")!;
    // La mère n'a aucune activité propre (0 prestataire, rien à payer) : elle ne s'affiche pas en plus
    // de ses deux renouvellements, triés par date.
    expect(groupeJourneeVerte.lignes.map((l) => l.id_campagne)).toEqual(["j2", "j3"]);
  });

  it("affiche quand même une campagne mère sans renouvellement, même si rien n'est encore payé", () => {
    const seule = campagne({ id_campagne: "seule", nom_campagne: "Foire du Livre" });
    const rapport = construireRapportPaiements([seule], { debut: "2026-11-01", fin: "2026-11-30" });
    expect(rapport.groupes[0].lignes.map((l) => l.id_campagne)).toEqual(["seule"]);
  });

  it("affiche la mère si elle a eu une activité propre en plus de ses renouvellements", () => {
    const mere = campagne({
      id_campagne: "mere",
      nom_campagne: "Campagne X",
      affectations: [{ status: "ACTIF", paiements: [{ statut: "PAYE" }] }],
    });
    const fille = campagne({ id_campagne: "fille", nom_campagne: "Campagne X (Jour 1)", id_campagne_parent: "mere", date_debut: new Date("2026-11-05") });
    const rapport = construireRapportPaiements([mere, fille], { debut: "2026-11-01", fin: "2026-11-30" });
    expect(rapport.groupes[0].lignes.map((l) => l.id_campagne)).toEqual(["mere", "fille"]);
  });

  it("calcule le sous-total d'un groupe et le total général en sommant toutes les lignes", () => {
    const a = campagne({
      id_campagne: "a",
      nom_campagne: "Campagne A",
      affectations: [{ status: "ACTIF", paiements: [{ statut: "PAYE" }] }],
      montant_paye_prestataires: 2500,
      paiements_superviseur: [{ montant_total: 3500, statut: "PAYE" }],
    });
    const b = campagne({
      id_campagne: "b",
      nom_campagne: "Campagne B",
      affectations: [
        { status: "ACTIF", paiements: [{ statut: "PAYE" }] },
        { status: "ACTIF", paiements: [{ statut: "EN_ATTENTE" }] },
      ],
      montant_paye_prestataires: 5000,
    });

    const rapport = construireRapportPaiements([a, b], { debut: "2026-11-01", fin: "2026-11-30" });

    const groupeA = rapport.groupes.find((g) => g.nom_campagne === "Campagne A")!;
    expect(groupeA.sous_total).toEqual({
      nb_prestataires: 1,
      nb_payes: 1,
      nb_restants: 0,
      montant_a_payer_superviseur: 3500,
      montant_paye_superviseur: 3500,
      montant_paye_prestataires: 2500,
      total: 6000,
    });

    expect(rapport.total_general).toEqual({
      nb_prestataires: 3,
      nb_payes: 2,
      nb_restants: 1,
      montant_a_payer_superviseur: 3500,
      montant_paye_superviseur: 3500,
      montant_paye_prestataires: 7500,
      total: 11000,
    });
  });

  it("sans aucune campagne, renvoie un rapport vide (pas d'erreur)", () => {
    const rapport = construireRapportPaiements([], { debut: "2026-11-01", fin: "2026-11-30" });
    expect(rapport.groupes).toEqual([]);
    expect(rapport.total_general.total).toBe(0);
  });
});
