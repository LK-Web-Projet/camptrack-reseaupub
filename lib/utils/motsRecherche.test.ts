// @vitest-environment node
import { describe, it, expect } from "vitest";
import { motsRecherche } from "./motsRecherche";

describe("motsRecherche", () => {
  it("sépare les mots et ignore les espaces en trop", () => {
    expect(motsRecherche("  Dossou   Koffi ")).toEqual(["Dossou", "Koffi"]);
  });
  it("renvoie une liste vide sans recherche", () => {
    expect(motsRecherche(null)).toEqual([]);
    expect(motsRecherche("   ")).toEqual([]);
  });
});
