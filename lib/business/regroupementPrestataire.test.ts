import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/prisma", () => ({ prisma: {} }));
const { actualiser } = vi.hoisted(() => ({ actualiser: vi.fn() }));
vi.mock("@/lib/business/paiementSuperviseur", async (original) => ({
  ...(await original<typeof import("@/lib/business/paiementSuperviseur")>()),
  actualiserCumulSuperviseur: actualiser,
}));

import { listerRegroupements } from "./regroupementPrestataire";

type Ligne = Record<string, any>;
let prest: Ligne[], sup: Ligne[], lien: string | null, penalite: number;
const db: any = {
  prestataire: { findUnique: async () => ({ id_utilisateur: lien }) },
  paiementPrestataire: { findMany: async () => prest },
  paiementSuperviseur: { findMany: async () => sup },
  materielsCase: { aggregate: async () => ({ _sum: { montant_penalite: penalite } }) },
};
const p = (c: string, plus: Ligne = {}, vehicule = false): Ligne => ({
  id_paiement: `p-${c}`, id_campagne: c, paiement_base: 15000, statut: "EN_ATTENTE", statut_paiement: false, id_facture: null,
  _count: { transactions: 0 }, lignes_lot: [], tentatives: [],
  affectation: { campagne: { nom_campagne: c, service: { necessite_vehicule: vehicule } } }, ...plus,
});
const s = (c: string, plus: Ligne = {}): Ligne => ({
  id_campagne: c, statut: "EN_ATTENTE", id_facture: null, nb_jours: 3, tarif_journalier: 5000, montant_prestation: 0, sanction_montant: 0, ...plus,
});

beforeEach(() => { lien = "U"; penalite = 0; prest = []; sup = []; actualiser.mockClear(); });

describe("liste de « Tout regrouper »", () => {
  it("campagnes regroupables, avec leurs montants", async () => {
    penalite = 1000;
    prest = [p("A"), p("B")];
    sup = [s("A"), s("B", { nb_jours: 1 })];
    const r = await listerRegroupements(db, "P");
    expect(r.regroupables).toEqual([
      { id_paiement: "p-A", campagne: "A", supervision: 15000, prestation: 15000, penalite: 1000, total: 29000 },
      { id_paiement: "p-B", campagne: "B", supervision: 5000, prestation: 15000, penalite: 1000, total: 19000 },
    ]);
    expect(r.impossibles).toEqual([]);
    expect(actualiser).toHaveBeenCalledWith(db, { idSuperviseur: "U" });
  });

  it.each([
    ["prestation payée", p("A", { statut: "PAYE" }), s("A"), "prestation déjà payée"],
    ["supervision payée", p("A"), s("A", { statut: "PAYE" }), "supervision déjà payée"],
    ["dans un lot", p("A", { lignes_lot: [{ lot: { reference: "LOT-1", statut: "EN_ATTENTE" } }] }), s("A"), "LOT-1"],
    ["supervision facturée", p("A"), s("A", { id_facture: "f" }), "facture"],
    ["avec véhicule", p("A", {}, true), s("A"), "avec véhicule"],
  ])("%s : listée avec la raison", async (_n, pp, ss, raison) => {
    prest = [pp]; sup = [ss];
    const r = await listerRegroupements(db, "P");
    expect(r.regroupables).toEqual([]);
    expect(r.impossibles).toHaveLength(1);
    expect(r.impossibles[0].raison).toContain(raison);
  });

  it("rien à montrer : tout payé, déjà regroupé, pas superviseur de la campagne, ou personne sans lien", async () => {
    prest = [p("A", { statut: "PAYE" }), p("B"), p("C")];
    sup = [s("A", { statut: "PAYE" }), s("B", { montant_prestation: 15000 })];
    const vide = { regroupables: [], impossibles: [] };
    expect(await listerRegroupements(db, "P")).toEqual(vide);
    lien = null; prest = [p("D")]; sup = [s("D")];
    expect(await listerRegroupements(db, "P")).toEqual(vide);
  });
});
