import { describe, it, expect } from "vitest";
import { erreursCompatibilite, fusionnerChamps, filtrerDonnees, couvreService } from "./reglesServicesPrestataire";

const velo = { id_service: "velo", nom: "Vélos", famille: "POLYVALENT" };
const moving = { id_service: "moving", nom: "Moving Board", famille: "POLYVALENT" };
const tricycle = { id_service: "tri", nom: "Tricycle", famille: "TRICYCLE" };

describe("erreursCompatibilite", () => {
  it("accepte un service de la même famille", () => {
    expect(erreursCompatibilite(velo, [moving])).toEqual([]);
  });

  it("refuse un service d'une autre famille", () => {
    expect(erreursCompatibilite(velo, [tricycle])).toHaveLength(1);
    expect(erreursCompatibilite(tricycle, [velo])).toHaveLength(1);
  });

  it("refuse le service principal en secondaire", () => {
    expect(erreursCompatibilite(velo, [velo])[0]).toContain("déjà le service principal");
  });
});

describe("fusionnerChamps", () => {
  const champ = (cle: string, obligatoire: boolean, actif = true) =>
    ({ cle, label: cle, type_champ: "TEXTE" as const, obligatoire, actif });

  it("dédoublonne par clé et garde l'obligation la plus stricte", () => {
    const r = fusionnerChamps([[champ("age", false)], [champ("age", true), champ("sexe", false)]]);
    expect(r.map((c) => [c.cle, c.obligatoire])).toEqual([["age", true], ["sexe", false]]);
  });

  it("ignore les champs inactifs", () => {
    expect(fusionnerChamps([[champ("age", true, false)]])).toEqual([]);
  });
});

describe("filtrerDonnees", () => {
  it("retire les clés qui ne correspondent à aucun champ", () => {
    expect(filtrerDonnees({ age: 30, ancien: "x" }, [{ cle: "age" }])).toEqual({ age: 30 });
    expect(filtrerDonnees(null, [{ cle: "age" }])).toEqual({});
  });
});

describe("couvreService", () => {
  it("couvre le principal et les secondaires", () => {
    const p = { id_service: "velo", services_secondaires: [{ id_service: "moving" }] };
    expect(couvreService(p, "velo")).toBe(true);
    expect(couvreService(p, "moving")).toBe(true);
    expect(couvreService(p, "tri")).toBe(false);
  });
});
