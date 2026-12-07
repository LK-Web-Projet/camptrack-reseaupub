import { describe, it, expect } from "vitest";
import { calculerSeries, type NoeudCampagne } from "./seriesCampagnes";

const noeud = (id: string, parent: string | null, debut: string, nom = id): NoeudCampagne => ({
  id_campagne: id,
  id_campagne_parent: parent,
  nom_campagne: nom,
  date_debut: new Date(debut),
});

describe("calculerSeries", () => {
  it("campagne seule : sa propre origine, rang 0", () => {
    const s = calculerSeries([noeud("A", null, "2026-01-01", "Campagne A")]);
    expect(s.get("A")).toEqual({ id_origine: "A", nom_origine: "Campagne A", rang: 0 });
  });

  it("renouvellements frères et en chaîne : même origine, rangs dans l'ordre des dates", () => {
    const s = calculerSeries([
      noeud("R2", "R1", "2026-03-01"), // renouvellement d'un renouvellement
      noeud("M", null, "2026-01-01", "Mère"),
      noeud("R1", "M", "2026-02-01"),
      noeud("R3", "M", "2026-04-01"),
    ]);
    expect(s.get("M")).toEqual({ id_origine: "M", nom_origine: "Mère", rang: 0 });
    expect(s.get("R1")?.rang).toBe(1);
    expect(s.get("R2")).toEqual({ id_origine: "M", nom_origine: "Mère", rang: 2 });
    expect(s.get("R3")?.rang).toBe(3);
  });

  it("l'origine reste en rang 0 même si un renouvellement a une date de début antérieure", () => {
    const s = calculerSeries([noeud("M", null, "2026-05-01"), noeud("R1", "M", "2026-01-01")]);
    expect(s.get("M")?.rang).toBe(0);
    expect(s.get("R1")?.rang).toBe(1);
  });

  it("séries distinctes séparées", () => {
    const s = calculerSeries([noeud("A", null, "2026-01-01"), noeud("B", null, "2026-01-01"), noeud("B1", "B", "2026-02-01")]);
    expect(s.get("A")?.id_origine).toBe("A");
    expect(s.get("B1")?.id_origine).toBe("B");
  });

  it("boucle dans les parents : pas de blocage", () => {
    const s = calculerSeries([noeud("X", "Y", "2026-01-01"), noeud("Y", "X", "2026-02-01")]);
    expect(s.size).toBe(2);
    expect(s.get("X")?.id_origine).toBe(s.get("Y")?.id_origine);
  });
});
