import { describe, it, expect } from "vitest";
import {
  joursTravailles,
  nbJoursTravailles,
  versSaisieBenin,
  depuisSaisieBenin,
  combinerJourHeureBenin,
  formaterDateHeureBenin,
  jourBenin,
  bornesJourBenin,
} from "./dateHeureBenin";

// Saisie en heure du Bénin → Date
const b = (saisie: string) => new Date(depuisSaisieBenin(saisie)!);

describe("nbJoursTravailles (chaque jour touché compte)", () => {
  it("campagne de quelques heures dans la journée = 1 jour", () => {
    expect(nbJoursTravailles(b("2026-11-24T08:00"), b("2026-11-24T17:00"))).toBe(1);
  });

  it("24/11 8h → 26/11 12h = 3 jours", () => {
    expect(nbJoursTravailles(b("2026-11-24T08:00"), b("2026-11-26T12:00"))).toBe(3);
  });

  it("campagne de nuit 24/11 20h → 25/11 02h = 2 jours", () => {
    expect(nbJoursTravailles(b("2026-11-24T20:00"), b("2026-11-25T02:00"))).toBe(2);
  });

  it("une fin pile à minuit ne compte pas le jour suivant", () => {
    expect(nbJoursTravailles(b("2026-11-24T08:00"), b("2026-11-25T00:00"))).toBe(1);
  });

  it("une heure seulement compte quand même pour un jour", () => {
    expect(nbJoursTravailles(b("2026-11-24T23:00"), b("2026-11-25T01:00"))).toBe(2);
  });

  it("ancienne campagne enregistrée à minuit UTC (01:00 au Bénin) : comptage inchangé", () => {
    // Avant les heures : 10/11 → 15/11 = 6 jours
    expect(nbJoursTravailles(new Date("2026-11-10T00:00:00Z"), new Date("2026-11-15T00:00:00Z"))).toBe(6);
  });
});

describe("joursTravailles avec seuil", () => {
  it("retire un premier / dernier jour plus court que le seuil", () => {
    const r = joursTravailles(b("2026-11-24T23:00"), b("2026-11-26T01:00"), 120);
    expect(r.nbJours).toBe(1); // seul le 25 dure plus de 2 h
  });

  it("garde toujours au moins un jour", () => {
    expect(joursTravailles(b("2026-11-24T08:00"), b("2026-11-24T09:00"), 120).nbJours).toBe(1);
  });
});

describe("saisie en heure du Bénin", () => {
  it("convertit dans les deux sens, quel que soit le fuseau du navigateur", () => {
    expect(depuisSaisieBenin("2026-11-24T08:00")).toBe("2026-11-24T07:00:00.000Z");
    expect(versSaisieBenin("2026-11-24T07:00:00.000Z")).toBe("2026-11-24T08:00");
    expect(combinerJourHeureBenin("2026-11-24", "17:30")).toBe("2026-11-24T16:30:00.000Z");
  });

  it("refuse une saisie incomplète", () => {
    expect(depuisSaisieBenin("2026-11-24")).toBeNull();
    expect(depuisSaisieBenin("")).toBeNull();
  });

  it("jour du Bénin : entre 00:00 et 01:00 au Bénin, c'est déjà le lendemain de l'UTC", () => {
    expect(jourBenin("2026-11-24T23:30:00.000Z")).toBe("2026-11-25");
    expect(jourBenin("2026-11-24T22:59:00.000Z")).toBe("2026-11-24");
  });

  it("bornes d'un jour à l'heure du Bénin", () => {
    const b = bornesJourBenin("2026-11-24")!;
    expect(b.debut.toISOString()).toBe("2026-11-23T23:00:00.000Z");
    expect(b.fin.toISOString()).toBe("2026-11-24T22:59:59.999Z");
    expect(bornesJourBenin("24/11/2026")).toBeNull();
  });

  it("formate en heure du Bénin", () => {
    expect(formaterDateHeureBenin("2026-11-24T07:00:00.000Z")).toBe("24/11/2026 08:00");
    expect(formaterDateHeureBenin("2026-11-24T07:00:00.000Z", false)).toBe("24/11/2026");
  });
});
