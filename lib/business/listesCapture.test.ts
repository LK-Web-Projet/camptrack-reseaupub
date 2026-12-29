import { beforeEach, describe, expect, it } from "vitest";
import { chargerListe, nomListePrestataires, oublierAutresCampagnes, RefusListe } from "./listesCapture";

const reponse = (corps: unknown, status = 200) => async () => new Response(JSON.stringify(corps), { status });
const coupure = async (): Promise<Response> => { throw new TypeError("Failed to fetch"); };
const charger = (demander: () => Promise<Response>, compte = "u1", nom = "campagnes") =>
  chargerListe<string>(compte, nom, demander, (d) => d.liste as string[]);

describe("listes de l'écran Capture gardées sur le téléphone", () => {
  beforeEach(async () => {
    // Un refus efface aussi le repli en mémoire
    for (const [u, n] of [["u1", "campagnes"], ["u2", "campagnes"]]) await charger(reponse({}, 403), u, n).catch(() => {});
    localStorage.clear();
  });

  it("rend la dernière liste, avec sa date, sans réseau ou si le serveur est en panne", async () => {
    expect(await charger(reponse({ liste: ["a"] }))).toEqual({ valeurs: ["a"], gardeeLe: null });
    for (const demander of [coupure, reponse({}, 503)]) {
      const r = await charger(demander);
      expect(r.valeurs).toEqual(["a"]);
      expect(r.gardeeLe).not.toBeNull();
    }
  });

  it("échoue si rien n'est gardé, au lieu de rendre une liste vide", async () => {
    await expect(charger(coupure)).rejects.toThrow();
  });

  it("ne donne pas la liste d'un autre compte du même téléphone", async () => {
    await charger(reponse({ liste: ["a"] }));
    await expect(charger(coupure, "u2")).rejects.toThrow();
  });

  it("efface la liste quand le serveur refuse l'accès", async () => {
    await charger(reponse({ liste: ["a"] }));
    await expect(charger(reponse({ message: "Non" }, 403))).rejects.toBeInstanceOf(RefusListe);
    await expect(charger(coupure)).rejects.not.toBeInstanceOf(RefusListe);
  });

  it("oublie les prestataires des campagnes qui ne sont plus proposées", async () => {
    const [c1, c2] = [nomListePrestataires("c1", "T"), nomListePrestataires("c2", "T")];
    await charger(reponse({ liste: ["a"] }), "u1", c1);
    await charger(reponse({ liste: ["b"] }), "u1", c2);
    oublierAutresCampagnes("u1", ["c1"]);
    expect((await charger(coupure, "u1", c1)).valeurs).toEqual(["a"]);
    await expect(charger(coupure, "u1", c2)).rejects.toThrow();
  });
});
