import { describe, it, expect } from "vitest";
import { nombreEnLettres, montantEnLettres } from "./montantEnLettres";

describe("nombreEnLettres", () => {
  it.each([
    [0, "zéro"],
    [1, "un"],
    [16, "seize"],
    [17, "dix-sept"],
    [21, "vingt et un"],
    [22, "vingt-deux"],
    [70, "soixante-dix"],
    [71, "soixante et onze"],
    [77, "soixante-dix-sept"],
    [80, "quatre-vingts"],
    [81, "quatre-vingt-un"],
    [91, "quatre-vingt-onze"],
    [100, "cent"],
    [101, "cent un"],
    [200, "deux cents"],
    [250, "deux cent cinquante"],
    [1000, "mille"],
    [1500, "mille cinq cents"],
    [5000, "cinq mille"],
    [20000, "vingt mille"],
    [80000, "quatre-vingt mille"],
    [200000, "deux cent mille"],
    [1_000_000, "un million"],
    [2_500_000, "deux millions cinq cent mille"],
    [200_000_000, "deux cents millions"],
    [1_000_000_000, "un milliard"],
  ])("%i → %s", (n, attendu) => {
    expect(nombreEnLettres(n)).toBe(attendu);
  });

  it("arrondit les décimales", () => {
    expect(nombreEnLettres(4999.6)).toBe("cinq mille");
  });
});

describe("montantEnLettres", () => {
  it("écrit le montant du décompte avec majuscule et devise", () => {
    expect(montantEnLettres(20000)).toBe("Vingt mille francs CFA");
  });

  it("met « de » après un million rond", () => {
    expect(montantEnLettres(1_000_000)).toBe("Un million de francs CFA");
    expect(montantEnLettres(1_200_000)).toBe("Un million deux cent mille francs CFA");
  });

  it("singulier pour zéro et un", () => {
    expect(montantEnLettres(0)).toBe("Zéro franc CFA");
    expect(montantEnLettres(1)).toBe("Un franc CFA");
  });
});
