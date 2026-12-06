import { describe, it, expect } from "vitest";
import { confirmationAnnulationValide, normaliserNom } from "./annulationCampagneRegles";

describe("confirmation d'annulation (nom de la campagne retapé)", () => {
  const nom = "Journée verte – Moving board (Jour 2)";

  it("accepte le nom exact, et les différences de forme (majuscules, accents, tirets, espaces)", () => {
    expect(confirmationAnnulationValide(nom, nom)).toBe(true);
    expect(confirmationAnnulationValide(nom, "  JOURNEE VERTE - moving board (jour 2) ")).toBe(true);
  });

  it("refuse un nom vide, absent, partiel ou différent", () => {
    expect(confirmationAnnulationValide(nom, "")).toBe(false);
    expect(confirmationAnnulationValide(nom, undefined)).toBe(false);
    expect(confirmationAnnulationValide(nom, "Journée verte")).toBe(false);
    expect(confirmationAnnulationValide(nom, "Journée verte – Moving board (Jour 3)")).toBe(false);
    expect(confirmationAnnulationValide(nom, "oui")).toBe(false);
  });

  it("normaliserNom ne garde que lettres et chiffres en minuscules", () => {
    expect(normaliserNom("Foire du Livre — 2026 !")).toBe("foire du livre 2026");
  });
});
