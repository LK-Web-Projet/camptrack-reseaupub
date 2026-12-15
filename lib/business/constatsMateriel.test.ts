import { describe, it, expect } from "vitest";
import { basculerConstat, descriptionConstats, etatSelonConstats } from "./constatsMateriel";

describe("constats de la vérification du matériel", () => {
  it("« Tout bon » et les problèmes s'excluent, et sans problème on revient à « Tout bon »", () => {
    expect(basculerConstat(["tout_bon"], "cadran_casse")).toEqual(["cadran_casse"]);
    expect(basculerConstat(["cadran_casse"], "panneau_casse")).toEqual(["cadran_casse", "panneau_casse"]);
    expect(basculerConstat(["cadran_casse", "panneau_casse"], "tout_bon")).toEqual(["tout_bon"]);
    expect(basculerConstat(["cadran_casse"], "cadran_casse")).toEqual(["tout_bon"]);
  });

  it("retient l'état le plus grave", () => {
    expect(etatSelonConstats(["tout_bon"])).toBe("BON");
    expect(etatSelonConstats(["materiel_sale", "cadran_casse"])).toBe("MOYEN");
    expect(etatSelonConstats(["materiel_sale", "panneau_casse"])).toBe("MAUVAIS");
  });

  it("écrit la description comme le formulaire classique", () => {
    expect(descriptionConstats(["tout_bon"], "")).toBe("TOUT BON");
    expect(descriptionConstats(["panneau_casse", "cadran_casse"], "  coin gauche ")).toBe(
      "Panneau Cassé, Cadran Cassé - Observations: coin gauche"
    );
  });
});
