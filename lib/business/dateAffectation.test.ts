import { describe, it, expect } from "vitest";
import { debutAffectation, computeAssignmentEndDate } from "./dateAffectation";

const debutCampagne = new Date("2026-12-10T08:00:00+01:00");

describe("debutAffectation", () => {
  it("affecté avant le début de la campagne → début de la campagne", () => {
    const maintenant = new Date("2026-12-04T15:30:00+01:00");
    expect(debutAffectation(debutCampagne, maintenant).toISOString()).toBe(debutCampagne.toISOString());
  });

  it("affecté après le début → moment de l'affectation", () => {
    const maintenant = new Date("2026-12-11T09:15:00+01:00");
    expect(debutAffectation(debutCampagne, maintenant).toISOString()).toBe(maintenant.toISOString());
  });

  it("affecté pile au début → début de la campagne", () => {
    expect(debutAffectation(debutCampagne, new Date(debutCampagne)).toISOString()).toBe(debutCampagne.toISOString());
  });
});

describe("date de fin = début de l'affectation + durée de la campagne", () => {
  // Campagne du 10/12 au 14/12 : 5 jours (bornes incluses)
  const campDebut = "2026-12-10T08:00:00Z";
  const campFin = "2026-12-14T18:00:00Z";
  const jours = (a: Date, b: Date) => Math.round((b.getTime() - a.getTime()) / 86_400_000);

  it("affecté avant le début → fin = début de la campagne + 5 jours, quel que soit le jour du clic", () => {
    const depart = debutAffectation(campDebut, new Date("2026-12-04T10:00:00Z"));
    const fin = new Date(computeAssignmentEndDate(campDebut, campFin, depart)!);
    expect(depart.toISOString()).toBe(new Date(campDebut).toISOString());
    expect(jours(new Date(campDebut), fin)).toBe(5);
  });

  it("affecté après le début → fin = jour de l'affectation + 5 jours", () => {
    const clic = new Date("2026-12-11T09:00:00Z");
    const depart = debutAffectation(campDebut, clic);
    const fin = new Date(computeAssignmentEndDate(campDebut, campFin, depart)!);
    expect(depart.toISOString()).toBe(clic.toISOString());
    expect(jours(clic, fin)).toBe(5);
  });
});

describe("durée de la campagne comptée en jours du Bénin (indépendant du fuseau du serveur)", () => {
  const jours = (a: Date, b: Date) => Math.round((b.getTime() - a.getTime()) / 86_400_000);
  const depart = new Date("2026-12-01T09:00:00+01:00");

  it("campagne à l'heure près sur une même journée → 1 jour", () => {
    const fin = new Date(computeAssignmentEndDate("2026-11-24T08:00:00+01:00", "2026-11-24T17:00:00+01:00", depart)!);
    expect(jours(depart, fin)).toBe(1);
  });

  it("fin pile à minuit (heure du Bénin) → le jour qui commence ne compte pas", () => {
    // 24/11 08:00 → 01/12 00:00 : du 24 au 30/11 = 7 jours
    const fin = new Date(computeAssignmentEndDate("2026-11-24T08:00:00+01:00", "2026-12-01T00:00:00+01:00", depart)!);
    expect(jours(depart, fin)).toBe(7);
  });

  it("fin à 00:30 (heure du Bénin, 23:30 UTC la veille) → ce jour compte", () => {
    // 24/11 08:00 → 01/12 00:30 : du 24/11 au 01/12 = 8 jours (en UTC on n'en comptait que 7)
    const fin = new Date(computeAssignmentEndDate("2026-11-24T08:00:00+01:00", "2026-12-01T00:30:00+01:00", depart)!);
    expect(jours(depart, fin)).toBe(8);
  });

  it("début à 00:30 (heure du Bénin, 23:30 UTC la veille) → compte à partir de ce jour", () => {
    // 24/11 00:30 → 26/11 17:00 : 3 jours (en UTC, le début tombait le 23/11 : 4 jours)
    const fin = new Date(computeAssignmentEndDate("2026-11-24T00:30:00+01:00", "2026-11-26T17:00:00+01:00", depart)!);
    expect(jours(depart, fin)).toBe(3);
  });

  it("fin avant le début → date de fin de la campagne, comme avant", () => {
    expect(computeAssignmentEndDate("2026-11-26T08:00:00+01:00", "2026-11-24T08:00:00+01:00", depart))
      .toBe(new Date("2026-11-24T08:00:00+01:00").toISOString());
  });
});
