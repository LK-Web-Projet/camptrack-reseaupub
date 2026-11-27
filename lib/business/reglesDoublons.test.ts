import { describe, it, expect } from "vitest";
import { normaliserTelephone, normaliserNomComplet } from "./reglesDoublons";

describe("normaliserTelephone", () => {
  it("ignore séparateurs et espaces", () => {
    expect(normaliserTelephone("01-44-97-46-36")).toBe("0144974636");
    expect(normaliserTelephone("01 44 97 46 36")).toBe("0144974636");
  });

  it("retire l'indicatif du Bénin", () => {
    expect(normaliserTelephone("+229 01 44 97 46 36")).toBe("0144974636");
    expect(normaliserTelephone("0022901449746 36")).toBe("0144974636");
  });

  it("aligne les anciens numéros à 8 chiffres", () => {
    expect(normaliserTelephone("97 11 12 49")).toBe("0197111249");
    expect(normaliserTelephone("+229 97111249")).toBe("0197111249");
  });

  it("ignore les contacts trop courts ou vides", () => {
    expect(normaliserTelephone("000")).toBeNull();
    expect(normaliserTelephone("")).toBeNull();
    expect(normaliserTelephone(null)).toBeNull();
  });
});

describe("normaliserNomComplet", () => {
  it("ignore casse, accents, tirets et ordre nom/prénom", () => {
    expect(normaliserNomComplet("KOFFI", "Jean-Marc")).toBe("jean koffi marc");
    expect(normaliserNomComplet("Jean Marc", "Koffi")).toBe("jean koffi marc");
    expect(normaliserNomComplet("AKOTOGNON", "Élodie")).toBe(normaliserNomComplet("akotognon", "Elodie"));
  });

  it("ignore les noms trop courts pour identifier quelqu'un", () => {
    expect(normaliserNomComplet("Test", "")).toBeNull();
    expect(normaliserNomComplet("A", "B")).toBeNull();
    expect(normaliserNomComplet(null, undefined)).toBeNull();
  });
});
