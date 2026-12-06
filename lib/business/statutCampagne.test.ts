import { describe, it, expect } from "vitest";
import { statutSelonDates } from "./statutCampagne";

const debut = "2026-12-10T08:00:00+01:00";
const fin = "2026-12-12T18:00:00+01:00";
const a = (iso: string) => ({ maintenant: new Date(iso) });

describe("statutSelonDates", () => {
  it("avant le début (à l'heure près) → PLANIFIEE", () => {
    expect(statutSelonDates(debut, fin, a("2026-12-10T07:59:00+01:00"))).toBe("PLANIFIEE");
  });

  it("entre le début et la fin, bornes comprises → EN_COURS", () => {
    expect(statutSelonDates(debut, fin, a("2026-12-10T08:00:00+01:00"))).toBe("EN_COURS");
    expect(statutSelonDates(debut, fin, a("2026-12-11T12:00:00+01:00"))).toBe("EN_COURS");
    expect(statutSelonDates(debut, fin, a("2026-12-12T18:00:00+01:00"))).toBe("EN_COURS");
  });

  it("après la fin → TERMINEE", () => {
    expect(statutSelonDates(debut, fin, a("2026-12-12T18:01:00+01:00"))).toBe("TERMINEE");
  });

  it("à la création, une campagne déjà finie reste EN_COURS (affectations encore possibles)", () => {
    expect(statutSelonDates(debut, fin, { creation: true, maintenant: new Date("2026-12-20T10:00:00+01:00") })).toBe("EN_COURS");
    expect(statutSelonDates(debut, fin, { creation: true, maintenant: new Date("2026-12-01T10:00:00+01:00") })).toBe("PLANIFIEE");
  });
});
