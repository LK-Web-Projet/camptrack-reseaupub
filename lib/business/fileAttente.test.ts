import { describe, it, expect, vi, beforeEach } from "vitest";
import { ErreurReseau } from "@/lib/erreurReseau";
import {
  envoyerFile, envoyerOuGarder, EVENEMENT_FILE_ENVOYEE, listerActions, relancerAction, type ActionGardee,
} from "./fileAttente";

// jsdom n'a pas IndexedDB : une table en mémoire à la place
const table = new Map<string, ActionGardee>();
let memoireRefusee = false;
vi.mock("@/lib/business/envoiCapture", () => ({
  operation: async (_mode: string, action: (t: unknown) => { result: unknown }) => {
    if (memoireRefusee) throw new Error("QuotaExceededError");
    return action({
      put: (a: ActionGardee) => { table.set(a.id, a); return { result: a.id }; },
      delete: (id: string) => { table.delete(id); return { result: undefined }; },
      getAll: () => ({ result: [...table.values()] }),
    }).result;
  },
}));

const rep = (statut: number, corps: unknown = {}) => new Response(JSON.stringify(corps), { status: statut });
const moi = (id = "u1") => rep(200, { user: { id_user: id } });
const saisie = (motif = "Relance", idUtilisateur = "u1") => ({
  idUtilisateur, type: "appel" as const, libelle: "Appel à Dossou", detail: motif, corps: { motif },
});
const coupure = async (): Promise<Response> => { throw new ErreurReseau("Pas de connexion"); };

/** Garde des saisies, dans l'ordre donné. */
async function garder(...motifs: string[]) {
  for (const motif of motifs) {
    await envoyerOuGarder(coupure, saisie(motif));
    await new Promise((r) => setTimeout(r, 2));
  }
}
/** Serveur : `/me` répond, puis une réponse par saisie. */
function serveur(...reponses: (Response | Error)[]) {
  return vi.fn(async (url: string, _options?: RequestInit) => {
    if (url === "/api/auth/me") return moi();
    const r = reponses.shift()!;
    if (r instanceof Error) throw r;
    return r;
  });
}
const envois = (api: ReturnType<typeof serveur>) =>
  api.mock.calls.filter(([url]) => url === "/api/appels").map(([, o]) => JSON.parse(String(o?.body)));

beforeEach(() => {
  table.clear();
  memoireRefusee = false;
});

describe("envoyerOuGarder", () => {
  it("avec du réseau : envoie tout de suite, ne garde rien", async () => {
    const api = vi.fn(async () => rep(201));
    expect((await envoyerOuGarder(api, saisie()))?.status).toBe(201);
    expect(table.size).toBe(0);
  });

  it("refus du serveur : rendu à l'écran, pas gardé", async () => {
    expect((await envoyerOuGarder(async () => rep(400), saisie()))?.status).toBe(400);
    expect(table.size).toBe(0);
  });

  it.each([
    ["coupure", coupure],
    ["réseau trop lent", async () => { throw new DOMException("délai", "TimeoutError"); }],
    ["serveur éteint", async () => rep(502)],
  ])("%s : gardée", async (_nom, api) => {
    expect(await envoyerOuGarder(api as typeof coupure, saisie())).toBeNull();
    expect(await listerActions("u1")).toHaveLength(1);
  });

  it("session expirée : erreur, pas gardée", async () => {
    await expect(envoyerOuGarder(async () => { throw new Error("Session expirée"); }, saisie())).rejects.toThrow("Session expirée");
    expect(table.size).toBe(0);
  });

  it("appareil qui refuse de garder : erreur, pour que le formulaire reste rempli", async () => {
    memoireRefusee = true;
    await expect(envoyerOuGarder(coupure, saisie())).rejects.toThrow("refuse de garder");
  });
});

describe("envoyerFile", () => {
  it("envoie dans l'ordre, avec l'identifiant du premier essai, et prévient les écrans", async () => {
    await garder("un", "deux");
    const ids = (await listerActions("u1")).map((a) => a.id);
    const prevenu = vi.fn();
    window.addEventListener(EVENEMENT_FILE_ENVOYEE, prevenu, { once: true });
    const api = serveur(rep(201), rep(200));
    expect(await envoyerFile("u1", api)).toEqual({ envoyees: 2, refusees: 0 });
    expect(envois(api)).toEqual([{ motif: "un", id_envoi: ids[0] }, { motif: "deux", id_envoi: ids[1] }]);
    expect(table.size).toBe(0);
    expect(prevenu).toHaveBeenCalledOnce();
  });

  it("coupure au milieu : le reste est gardé et repart au prochain essai", async () => {
    await garder("un", "deux", "trois");
    const api = serveur(rep(201), new ErreurReseau("coupure"));
    expect(await envoyerFile("u1", api)).toEqual({ envoyees: 1, refusees: 0 });
    expect((await listerActions("u1")).map((a) => a.detail)).toEqual(["deux", "trois"]);
    expect((await envoyerFile("u1", serveur(rep(201), rep(201)))).envoyees).toBe(2);
  });

  it("refus : gardée avec le motif, ne repart que sur demande, n'arrête pas les suivantes", async () => {
    await garder("un", "deux");
    expect(await envoyerFile("u1", serveur(rep(404, { message: "Prestataire introuvable" }), rep(201)))).toEqual({ envoyees: 1, refusees: 1 });
    const [refusee] = await listerActions("u1");
    expect(refusee).toMatchObject({ detail: "un", refus: "Prestataire introuvable" });

    const api = serveur(rep(201));
    await envoyerFile("u1", api);
    expect(api).not.toHaveBeenCalled();
    await relancerAction(refusee);
    expect((await envoyerFile("u1", api)).envoyees).toBe(1);
  });

  it.each([429, 500, 503])("erreur passagère %s : reste en attente, sans refus", async (statut) => {
    await garder("un");
    expect(await envoyerFile("u1", serveur(rep(statut)))).toEqual({ envoyees: 0, refusees: 0 });
    expect((await listerActions("u1"))[0].refus).toBeUndefined();
  });

  it("n'envoie jamais la saisie d'un autre compte", async () => {
    await garder("un");
    const autre = serveur();
    await envoyerFile("u2", autre);
    expect(autre).not.toHaveBeenCalled();
    // Écran encore sur u1, mais session passée à u2 dans un autre onglet
    const bascule = vi.fn(async () => moi("u2"));
    await envoyerFile("u1", bascule);
    expect(bascule).toHaveBeenCalledOnce();
    expect(await listerActions("u1")).toHaveLength(1);
  });

  it("deux déclenchements en même temps : un seul envoi", async () => {
    await garder("un");
    const api = serveur(rep(201));
    await Promise.all([envoyerFile("u1", api), envoyerFile("u1", api)]);
    expect(envois(api)).toHaveLength(1);
  });
});
