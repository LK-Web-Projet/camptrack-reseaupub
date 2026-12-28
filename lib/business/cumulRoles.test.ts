import { describe, it, expect, vi, beforeEach } from "vitest";

vi.mock("@/lib/prisma", () => ({ prisma: {} }));

import { idsRegroupables, reconcilierCumulRoles, regrouperAvecSupervision } from "./cumulRoles";
import { exigerPaiementModifiable, synchroniserPaiementVerification } from "./verificationMateriel";
import { actualiserCumulSuperviseur, montantSuperviseur, payerPaiementSuperviseur } from "./paiementSuperviseur";
import { changerSuperviseurCampagne } from "./changementSuperviseur";
import { prisma as prismaGlobal } from "@/lib/prisma";

// ── Petite base en mémoire : campagne C, superviseur U (fiche P), autre superviseur V ──────────────
type Ligne = Record<string, any>;
let sup: Ligne[], prest: Ligne[], campagne: Ligne, affectation: Ligne | null, verifie: number, penalite: number, lien: string | null;
let ecritures = 0;

const correspond = (l: Ligne, w: Ligne = {}): boolean =>
  Object.entries(w).every(([k, v]) => {
    if (k === "OR") return v.some((x: Ligne) => correspond(l, x));
    if (v && typeof v === "object") {
      if ("in" in v) return v.in.includes(l[k]);
      if ("not" in v) return (l[k] ?? null) !== v.not;
      return true; // relations : une seule campagne ici
    }
    return (l[k] ?? null) === v;
  });

function table(lignes: () => Ligne[], cle: string, defauts: Ligne) {
  const joint = (l: Ligne) => ({ ...l, campagne });
  return {
    count: async ({ where }: Ligne) => lignes().filter((l) => correspond(l, where)).length,
    findMany: async ({ where }: Ligne) => lignes().filter((l) => correspond(l, where)).map(joint),
    findFirst: async ({ where }: Ligne) => lignes().filter((l) => correspond(l, where)).map(joint).at(-1) ?? null,
    updateMany: async ({ where, data }: Ligne) => {
      const cibles = lignes().filter((l) => correspond(l, where));
      cibles.forEach((l) => Object.assign(l, data));
      ecritures += cibles.length;
      return { count: cibles.length };
    },
    update: async ({ where, data }: Ligne) => {
      ecritures++;
      return Object.assign(lignes().find((l) => l[cle] === where[cle])!, data);
    },
    create: async ({ data }: Ligne) => {
      ecritures++;
      const l = { ...defauts, [cle]: `${cle}-${lignes().length + 1}-${ecritures}`, ...data };
      lignes().push(l);
      return l;
    },
    findUnique: async ({ where }: Ligne) => { const l = lignes().find((x) => x[cle] === where[cle]); return l ? joint(l) : null; },
    findUniqueOrThrow: async ({ where }: Ligne) => joint(lignes().find((x) => x[cle] === where[cle])!),
    delete: async ({ where }: Ligne) => {
      ecritures++;
      lignes().splice(lignes().findIndex((l) => l[cle] === where[cle]), 1);
    },
  };
}

const db: any = {
  $queryRaw: async () => [],
  $transaction: async (f: (tx: unknown) => unknown) => f(db),
  campagne: {
    findUnique: async () => ({
      ...campagne,
      affectations: affectation && lien ? [{ id_prestataire: "P", prestataire: { id_utilisateur: lien } }] : [],
    }),
    update: async ({ data }: Ligne) => Object.assign(campagne, data),
  },
  user: { findUnique: async () => ({ type_user: "SUPERVISEUR_CAMPAGNE", is_active: true, tarif_journalier: null }) },
  prestataireCampagne: {
    findUnique: async () => affectation && { ...affectation, prestataire: { id_utilisateur: lien }, campagne },
    findFirst: async ({ where }: Ligne) => (affectation && lien === where.prestataire.id_utilisateur ? { id_prestataire: "P" } : null),
    count: async () => (affectation ? 1 : 0),
  },
  materielsCase: { count: async () => verifie, aggregate: async () => ({ _sum: { montant_penalite: penalite } }) },
  paiementSuperviseur: table(() => sup, "id_paiement_superviseur", { type: "JOURNALIER", id_facture: null, description: null, montant_prestation: 0, sanction_montant: 0 }),
  paiementPrestataire: table(() => prest, "id_paiement", {
    statut: "EN_ATTENTE", id_facture: null, _count: { transactions: 0 }, lignes_lot: [], tentatives: [],
  }),
};

const JOUR = 86_400_000;
const supervision = (plus: Ligne = {}): Ligne => ({
  id_paiement_superviseur: "s1", id_campagne: "C", id_superviseur: "U", type: "JOURNALIER", statut: "EN_ATTENTE", id_facture: null,
  tarif_journalier: 2000, nb_jours: 4, montant_total: 8000, montant_prestation: 0, sanction_montant: 0, date_debut: campagne.date_debut, date_fin: campagne.date_fin, description: null, ...plus,
});
const prestation = (plus: Ligne = {}): Ligne => ({
  id_paiement: "p1", id_campagne: "C", id_prestataire: "P", type: "INSTALLATION", paiement_base: 15000, statut: "EN_ATTENTE", statut_paiement: false,
  id_facture: null, _count: { transactions: 0 }, lignes_lot: [], tentatives: [], ...plus,
});
const actifs = () => ({ sup: sup.filter((s) => s.statut !== "ANNULE"), prest });

beforeEach(() => {
  Object.assign(prismaGlobal, db);
  const maintenant = Date.now();
  campagne = {
    id_campagne: "C", id_superviseur: "U", id_campagne_parent: null, id_service: "S", status: "EN_COURS",
    date_debut: new Date(maintenant - 4 * JOUR), date_fin: new Date(maintenant + 5 * JOUR),
    client: { type_client: "EXTERNE" }, superviseur: { tarif_journalier: null },
    service: { necessite_vehicule: false, tarif_journalier_superviseur: 2000 },
  };
  affectation = { id_campagne: "C", id_prestataire: "P" };
  lien = "U"; verifie = 1; penalite = 1000; ecritures = 0;
  sup = [supervision()];
  prest = [prestation()];
});

const creation = { creation: { paiement_base: 15000, type: "INSTALLATION" as const } };

describe("calcul", () => {
  it("supervision + prestation − pénalités ; la pénalité n'entame jamais la supervision", () => {
    expect(montantSuperviseur({ nb_jours: 10, tarif_journalier: 2000 })).toBe(20000);
    expect(montantSuperviseur({ nb_jours: 10, tarif_journalier: 2000, montant_prestation: 15000, sanction_montant: 1000 })).toBe(34000);
    expect(montantSuperviseur({ nb_jours: 10, tarif_journalier: 0, montant_prestation: 15000, sanction_montant: 0 })).toBe(15000);
    expect(montantSuperviseur({ nb_jours: 10, tarif_journalier: 2000, montant_prestation: 500, sanction_montant: 1000 })).toBe(20000);
  });
});

describe("vérification du matériel", () => {
  beforeEach(() => { prest = []; });

  it("supervise et participe : la prestation s'ajoute à la supervision, aucun paiement séparé", async () => {
    await synchroniserPaiementVerification(db, "C", "P", creation);
    expect(prest).toHaveLength(0);
    expect(sup).toMatchObject([{ montant_prestation: 15000, sanction_montant: 1000, montant_total: 8000 + 14000 }]);
  });

  it("vérification modifiée puis supprimée : la pénalité suit, puis la prestation est retirée", async () => {
    await synchroniserPaiementVerification(db, "C", "P", creation);
    penalite = 3000;
    await synchroniserPaiementVerification(db, "C", "P", creation);
    expect(sup[0].montant_total).toBe(8000 + 12000);
    verifie = 0;
    expect(await synchroniserPaiementVerification(db, "C", "P", { supprimerSiVide: true })).toBe("supprime");
    expect(sup[0]).toMatchObject({ montant_prestation: 0, sanction_montant: 0, montant_total: 8000 });
  });

  it.each([
    ["prestataire qui ne supervise pas", () => { lien = null; }],
    ["campagne avec véhicule", () => { campagne.service.necessite_vehicule = true; }],
    ["supervision déjà entièrement payée", () => { sup[0].statut = "PAYE"; }],
  ])("%s : prestation séparée, supervision inchangée", async (_nom, preparer) => {
    preparer();
    await synchroniserPaiementVerification(db, "C", "P", creation);
    expect(prest).toMatchObject([{ paiement_base: 15000, paiement_final: 14000 }]);
    expect(sup[0].montant_total).toBe(8000);
  });

  it("superviseur qui ne participe pas : seulement ses jours", async () => {
    affectation = null;
    await actualiserCumulSuperviseur(db, { idCampagne: "C" });
    expect(sup[0].montant_total).toBe(8000);
  });
});

describe("règlement", () => {
  it("payé en cours de campagne : prestation une seule fois, la suite ne contient que les jours", async () => {
    prest = [];
    await synchroniserPaiementVerification(db, "C", "P", creation);
    const { paye, suite } = await payerPaiementSuperviseur(db, "s1", new Date());
    expect(paye.montant_total).toBe(22000);
    expect(suite).toMatchObject({ montant_total: 0, statut: "EN_ATTENTE" });
    expect(suite!.montant_prestation ?? 0).toBe(0);

    // Plus rien ne peut rajouter la prestation, ni changer la vérification déjà payée
    await reconcilierCumulRoles(db, "C");
    expect(prest).toHaveLength(0);
    expect(sup.reduce((s, p) => s + p.montant_prestation, 0)).toBe(15000);
    await expect(exigerPaiementModifiable(db, "C", "P", "modifier cette vérification")).rejects.toThrow("déjà été payée avec sa supervision");
  });

  it("matériel vérifié après un premier règlement : la prestation va sur la suite", async () => {
    prest = [];
    await payerPaiementSuperviseur(db, "s1", new Date());
    await synchroniserPaiementVerification(db, "C", "P", creation);
    expect(prest).toHaveLength(0);
    expect(sup.find((p) => p.statut === "EN_ATTENTE")).toMatchObject({ montant_prestation: 15000, montant_total: 14000 });
  });
});

describe("reconcilierCumulRoles", () => {
  it("regroupe un paiement séparé déjà créé ; relancée, n'écrit plus rien", async () => {
    await reconcilierCumulRoles(db, "C");
    expect(prest).toHaveLength(0);
    expect(actifs().sup).toMatchObject([{ montant_prestation: 15000, montant_total: 22000 }]);
    ecritures = 0;
    await reconcilierCumulRoles(db, "C");
    expect(ecritures).toBe(0);
  });

  it.each([["payé", { statut: "PAYE" }], ["facturé", { id_facture: "f1" }]])("prestation %s : inchangée, avertissement", async (_n, etat) => {
    prest = [prestation(etat)];
    expect((await reconcilierCumulRoles(db, "C"))[0]).toMatch(/restent séparés/);
    expect(prest).toHaveLength(1);
    expect(sup[0].montant_total).toBe(8000);
  });

  it.each([
    ["avec véhicule", () => { campagne.service.necessite_vehicule = true; }],
    ["sans lien", () => { lien = null; }],
    ["terminée", () => { campagne.status = "TERMINEE"; }],
    ["annulée", () => { campagne.status = "ANNULEE"; }],
  ])("campagne %s : inchangée", async (_nom, preparer) => {
    preparer();
    await reconcilierCumulRoles(db, "C");
    expect(ecritures).toBe(0);
  });

  it("lien retiré, ou service passé avec véhicule : les deux paiements sont séparés à nouveau", async () => {
    await reconcilierCumulRoles(db, "C");
    lien = null;
    await reconcilierCumulRoles(db, "C", { ancienLien: { id_prestataire: "P", id_utilisateur: "U" } });
    expect(prest).toMatchObject([{ paiement_base: 15000, paiement_final: 14000 }]);
    expect(sup[0].montant_total).toBe(8000);

    lien = "U";
    await reconcilierCumulRoles(db, "C");
    expect(prest).toHaveLength(0);
    campagne.service.necessite_vehicule = true;
    await reconcilierCumulRoles(db, "C");
    expect(prest).toHaveLength(1);
    expect(sup[0].montant_total).toBe(8000);
  });
});

describe("bouton « Regrouper avec la supervision »", () => {
  const ligne = (plus: Ligne = {}) => ({
    ...prestation(), transactions: [], affectation: { id_campagne: "C", id_prestataire: "P" }, ...plus,
  }) as any;
  beforeEach(() => {
    db.prestataire = { findMany: async () => (lien ? [{ id_prestataire: "P", id_utilisateur: lien }] : []) };
    campagne.status = "TERMINEE";
  });

  it("campagne terminée : proposé, puis regroupe en un seul paiement", async () => {
    expect(await idsRegroupables(db, [ligne()])).toEqual(new Set(["p1"]));
    const r = await regrouperAvecSupervision(db, "p1");
    expect(r).toMatchObject({ prestation: 15000, montant_total: 22000 });
    expect(prest).toHaveLength(0);
    expect(sup[0].montant_total).toBe(22000);
  });

  it.each([
    ["supervision déjà payée", () => { sup[0].statut = "PAYE"; }],
    ["supervision facturée", () => { sup[0].id_facture = "f1"; }],
    ["personne sans lien", () => { lien = null; }],
  ])("%s : pas proposé, et refusé sans rien changer", async (_n, preparer) => {
    preparer();
    expect((await idsRegroupables(db, [ligne()])).size).toBe(0);
    await expect(regrouperAvecSupervision(db, "p1")).rejects.toThrow("Regroupement impossible");
    expect(prest).toHaveLength(1);
    expect(sup[0].montant_total).toBe(8000);
  });

  it("prestation dans un lot : pas proposée, et refusée avec la raison", async () => {
    prest = [prestation({ lignes_lot: [{ lot: { reference: "LOT-1", statut: "EN_ATTENTE" } }] })];
    expect((await idsRegroupables(db, [ligne({ lignes_lot: [{}] })])).size).toBe(0);
    await expect(regrouperAvecSupervision(db, "p1")).rejects.toThrow("LOT-1");
    expect(prest).toHaveLength(1);
  });
});

describe("remplacement du superviseur", () => {
  it("en cours de campagne : ses jours faits + sa prestation, en un seul paiement", async () => {
    await reconcilierCumulRoles(db, "C");
    await changerSuperviseurCampagne("C", "V");
    expect(prest).toHaveLength(0);
    expect(actifs().sup.filter((s) => s.id_superviseur === "U")).toMatchObject([{ nb_jours: 4, montant_total: 22000 }]);
    expect(actifs().sup.filter((s) => s.id_superviseur === "V")).toMatchObject([{ montant_prestation: 0 }]);
  });

  it("avant le début : il n'a pas supervisé, il est payé pour sa prestation seule", async () => {
    campagne.date_debut = new Date(Date.now() + 2 * JOUR);
    sup = [supervision({ nb_jours: 0, montant_total: 0 })];
    await reconcilierCumulRoles(db, "C");
    await changerSuperviseurCampagne("C", "V");
    expect(actifs().sup.filter((s) => s.id_superviseur === "U")).toHaveLength(0);
    expect(prest).toMatchObject([{ paiement_final: 14000 }]);
  });
});
