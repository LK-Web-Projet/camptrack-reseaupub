// @vitest-environment node
import { describe, it, expect } from "vitest";
import { estRefusDefinitif, garderEnvoi, listerEnvois, type EnvoiGarde } from "./envoiCapture";

describe("photos gardées sur le téléphone", () => {
  it("ne réessaie pas seul une photo que le serveur refuse", () => {
    for (const s of [400, 403, 404, 413]) expect(estRefusDefinitif(s)).toBe(true);
  });

  it("réessaie après une session expirée, un conflit, trop de requêtes ou une panne", () => {
    for (const s of [401, 408, 409, 429, 500, 502, 503, 504]) expect(estRefusDefinitif(s)).toBe(false);
  });

  it("n'échoue pas si le téléphone n'a pas de mémoire disponible", async () => {
    // Node n'a pas IndexedDB : même cas qu'une navigation privée qui le refuse
    expect(await garderEnvoi({ id: "a" } as EnvoiGarde)).toBe(false);
    expect(await listerEnvois("u1")).toEqual([]);
  });
});
