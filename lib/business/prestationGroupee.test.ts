import { describe, expect, it } from "vitest";
import { resumerPaiementGroupe } from "@/lib/business/prestationGroupee";

const p = (plus = {}) => ({
  nb_jours: 3, tarif_journalier: 5000, montant_prestation: 15000, sanction_montant: 1000, montant_total: 29000,
  statut: "EN_ATTENTE", date_paiement: null as Date | null, ...plus,
});

describe("paiement unique affiché dans la campagne", () => {
  it("rien tant que la prestation n'y est pas (matériel pas vérifié)", () => {
    expect(resumerPaiementGroupe([])).toBeNull();
    expect(resumerPaiementGroupe([p({ montant_prestation: 0, sanction_montant: 0, montant_total: 15000 })])).toBeNull();
  });

  it("en attente : supervision + prestation, moins les pénalités", () => {
    expect(resumerPaiementGroupe([p()])).toEqual({
      supervision: 15000, montant_prestation: 15000, sanction_montant: 1000, total: 29000, paye: 0, date_paiement: null,
    });
  });

  it("payé en cours de campagne : les jours suivants restent à payer", () => {
    const date = new Date("2026-12-20");
    const suite = p({ nb_jours: 2, montant_prestation: 0, sanction_montant: 0, montant_total: 10000 });
    expect(resumerPaiementGroupe([p({ statut: "PAYE", date_paiement: date }), suite])).toEqual({
      supervision: 25000, montant_prestation: 15000, sanction_montant: 1000, total: 39000, paye: 29000, date_paiement: date,
    });
  });

  it("un paiement annulé ne compte pas", () => {
    expect(resumerPaiementGroupe([p({ statut: "ANNULE" })])).toBeNull();
    expect(resumerPaiementGroupe([p(), p({ statut: "ANNULE" })])?.total).toBe(29000);
  });
});
