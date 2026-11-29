import { describe, it, expect } from "vitest";
import { etatLigneBudget, versModePaiementProforma, type InfosBudget } from "./budgetPaiement";

const budget = (aBudget: boolean, nbLignes: number): InfosBudget => ({
  proforma: { id: "p1", numero: "RP-PRO-26/01-0001" },
  aBudget,
  lignes: Array.from({ length: nbLignes }, (_, i) => ({
    id: `ligne-${i}`,
    budgetNumero: "DB-2026-0001",
    designation: "Ligne test",
    categorie: "FRAIS",
    reste: 10_000,
  })),
});

describe("etatLigneBudget", () => {
  it("pas de données budget (null) : pas de champ, pas de blocage", () => {
    expect(etatLigneBudget(null)).toEqual({ ligneObligatoire: false, blocage: null });
  });

  it("proforma sans budget géré : pas de champ, pas de blocage", () => {
    expect(etatLigneBudget(budget(false, 0))).toEqual({ ligneObligatoire: false, blocage: null });
  });

  it("budget géré sans ligne utilisable : bloqué, pas de champ affiché", () => {
    const { ligneObligatoire, blocage } = etatLigneBudget(budget(true, 0));
    expect(ligneObligatoire).toBe(false);
    expect(blocage).toMatch(/pas encore validé|clôturé/);
  });

  it("budget géré avec des lignes : champ obligatoire, pas de blocage", () => {
    expect(etatLigneBudget(budget(true, 2))).toEqual({ ligneObligatoire: true, blocage: null });
  });
});

describe("versModePaiementProforma", () => {
  it("convertit ESPECE (singulier local) en ESPECES (pluriel Proforma)", () => {
    expect(versModePaiementProforma("ESPECE")).toBe("ESPECES");
  });

  it("laisse passer les codes déjà communs aux deux systèmes", () => {
    expect(versModePaiementProforma("MOBILE_MONEY")).toBe("MOBILE_MONEY");
    expect(versModePaiementProforma("VIREMENT")).toBe("VIREMENT");
    expect(versModePaiementProforma("CHEQUE")).toBe("CHEQUE");
    expect(versModePaiementProforma("AUTRE")).toBe("AUTRE");
  });

  it("replie sur MOBILE_MONEY si vide, absent ou inconnu", () => {
    expect(versModePaiementProforma("")).toBe("MOBILE_MONEY");
    expect(versModePaiementProforma(undefined)).toBe("MOBILE_MONEY");
    expect(versModePaiementProforma("XYZ")).toBe("MOBILE_MONEY");
  });
});
