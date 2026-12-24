import { describe, it, expect } from "vitest";
import { classerLieux, cleNomLieu, distanceMetres, positionSerie, RAYON_LIEU_METRES } from "./capturePhotoTerrain";

// Deux points de Cotonou à ~110 m l'un de l'autre (0,001° de latitude ≈ 111 m)
const ICI = { latitude: 6.3654, longitude: 2.4183 };
const A_110M = { latitude: 6.3664, longitude: 2.4183 };
const A_1KM = { latitude: 6.3744, longitude: 2.4183 };

describe("Capture photo terrain : lieu par GPS", () => {
  it("calcule la distance en mètres", () => {
    expect(Math.round(distanceMetres(ICI, A_110M))).toBeGreaterThan(105);
    expect(Math.round(distanceMetres(ICI, A_110M))).toBeLessThan(115);
    expect(distanceMetres(ICI, ICI)).toBe(0);
  });

  it("position d'une série : moyenne des photos assez précises, null sans GPS", () => {
    expect(positionSerie([{ latitude: null, longitude: null }])).toBeNull();
    const p = positionSerie([
      { latitude: 6.0, longitude: 2.0, precision_gps: 10 },
      { latitude: 6.2, longitude: 2.2, precision_gps: null },
      { latitude: 9.0, longitude: 9.0, precision_gps: 1500 }, // imprécise : ignorée
    ]);
    expect(p?.latitude).toBeCloseTo(6.1);
    expect(p?.longitude).toBeCloseTo(2.1);
  });

  it("classe : proches d'abord (du plus proche), puis ceux de la campagne, puis les autres par nom", () => {
    const lieux = [
      { id_lieu: "z", nom: "Zogbo", ville: "Cotonou", latitude: null, longitude: null },
      { id_lieu: "loin", nom: "Akpakpa", ville: "Cotonou", ...A_1KM },
      { id_lieu: "camp", nom: "Houeyiyo", ville: "Cotonou", latitude: null, longitude: null },
      { id_lieu: "pres", nom: "Kowegbo", ville: "Cotonou", ...A_110M },
      { id_lieu: "ici", nom: "Étoile rouge", ville: "Cotonou", ...ICI },
    ];
    const r = classerLieux(lieux, ICI, new Set(["camp"]));
    expect(r.map((l) => l.id_lieu)).toEqual(["ici", "pres", "camp", "loin", "z"]);
    expect(r[0]).toMatchObject({ proche: true, distance: 0 });
    expect(r[1].distance).toBeLessThanOrEqual(RAYON_LIEU_METRES);
    expect(r.find((l) => l.id_lieu === "loin")).toMatchObject({ proche: false });
  });

  it("sans GPS : aucun lieu proche, ceux de la campagne d'abord", () => {
    const lieux = [
      { id_lieu: "b", nom: "B", ville: "Cotonou", ...ICI },
      { id_lieu: "a", nom: "A", ville: "Cotonou", latitude: null, longitude: null },
    ];
    const r = classerLieux(lieux, null, new Set(["b"]));
    expect(r.map((l) => l.id_lieu)).toEqual(["b", "a"]);
    expect(r.every((l) => !l.proche && l.distance === null)).toBe(true);
  });

  it("compare les noms écrits à la main sans casse, accents ni espaces en trop", () => {
    expect(cleNomLieu("  Étoile   Rouge ")).toBe(cleNomLieu("etoile rouge"));
  });
});
