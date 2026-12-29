// Périodes des rapports à l'heure du Bénin (audit du 2026-12-22, dates) : mêmes résultats quel que soit
// le fuseau de la machine (UTC en CI et dans le conteneur, UTC+1 sur les postes de dev).
import { describe, it, expect } from "vitest";
import { getDateRange, periode, ajouterJours, ajouterMois, versJour } from "./periodesBenin";

/** Période attendue, écrite en heure du Bénin. */
const benin = (debut: string, fin: string) => ({
  debut: new Date(`${debut}T00:00:00.000+01:00`).toISOString(),
  fin: new Date(`${fin}T23:59:59.999+01:00`).toISOString(),
});
const iso = (p: { debut: Date; fin: Date }) => ({ debut: p.debut.toISOString(), fin: p.fin.toISOString() });

describe("getDateRange", () => {
  it("journalier : de 00:00 à 23:59 au Bénin", () => {
    expect(iso(getDateRange("journalier", "2026-12-22"))).toEqual(benin("2026-12-22", "2026-12-22"));
  });

  it("une photo prise à 00:30 au Bénin (23:30 UTC la veille) tombe dans le bon jour", () => {
    const photo = new Date("2026-12-22T00:30:00+01:00");
    const jour22 = getDateRange("journalier", "2026-12-22");
    const jour21 = getDateRange("journalier", "2026-12-21");
    expect(photo >= jour22.debut && photo <= jour22.fin).toBe(true);
    expect(photo >= jour21.debut && photo <= jour21.fin).toBe(false);
  });

  it("hebdomadaire : du lundi au dimanche, y compris quand la référence est un dimanche", () => {
    expect(iso(getDateRange("hebdomadaire", "2026-12-22"))).toEqual(benin("2026-12-21", "2026-12-27"));
    expect(iso(getDateRange("hebdomadaire", "2026-12-27"))).toEqual(benin("2026-12-21", "2026-12-27"));
    expect(iso(getDateRange("hebdomadaire", "2026-12-21"))).toEqual(benin("2026-12-21", "2026-12-27"));
  });

  it("mensuel calendaire : du 1er au dernier jour, février compris", () => {
    expect(iso(getDateRange("mensuel", "2026-12-22"))).toEqual(benin("2026-12-01", "2026-12-31"));
    expect(iso(getDateRange("mensuel", "2026-02-10"))).toEqual(benin("2026-02-01", "2026-02-28"));
    expect(iso(getDateRange("mensuel", "2028-02-10"))).toEqual(benin("2028-02-01", "2028-02-29"));
  });

  it("mensuel calé sur le début d'une campagne (24/07 → périodes du 24 au 23)", () => {
    const debutCampagne = new Date("2026-07-24T08:00:00+01:00");
    expect(iso(getDateRange("mensuel", "2026-12-22", debutCampagne))).toEqual(benin("2026-11-24", "2026-12-23"));
    expect(iso(getDateRange("mensuel", "2026-12-24", debutCampagne))).toEqual(benin("2026-12-24", "2027-01-23"));
  });

  it("mensuel calé sur un 31 : fin de mois bornée comme date-fns (31/01 → 28/02 → 27/03)", () => {
    // 31/01 à 00:30 au Bénin = 30/01 23:30 UTC : l'ancre est bien le 31
    const debutCampagne = new Date("2026-01-30T23:30:00Z");
    expect(iso(getDateRange("mensuel", "2026-03-15", debutCampagne))).toEqual(benin("2026-02-28", "2026-03-27"));
  });
});

describe("outils de jours", () => {
  it("durée de 3 jours qui passe le nouvel an", () => {
    const premier = versJour("2026-12-30");
    expect(iso(periode(premier, ajouterJours(premier, 2)))).toEqual(benin("2026-12-30", "2027-01-01"));
  });

  it("ajouterMois borne la fin de mois", () => {
    expect(ajouterMois("2026-01-31", 1)).toBe("2026-02-28");
    expect(ajouterMois("2026-03-31", -1)).toBe("2026-02-28");
    expect(ajouterMois("2026-12-15", 1)).toBe("2027-01-15");
  });

  it("versJour garde un jour AAAA-MM-JJ tel quel et convertit un instant à l'heure du Bénin", () => {
    expect(versJour("2026-12-22")).toBe("2026-12-22");
    expect(versJour(new Date("2026-12-21T23:30:00Z"))).toBe("2026-12-22");
    expect(versJour("2026-12-21T23:30:00Z")).toBe("2026-12-22");
  });
});
