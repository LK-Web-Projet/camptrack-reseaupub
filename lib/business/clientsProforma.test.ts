import { describe, it, expect, vi, beforeEach } from "vitest";
import { chercherClientPourProforma, creerClientDepuisProforma, nomsProches, relierClientProforma } from "./clientsProforma";

const fiche = (id: string, entreprise: string, extra: Record<string, unknown> = {}) => ({
  id_client: id,
  nom: null,
  prenom: null,
  entreprise,
  mail: null,
  contact: null,
  type_client: "EXTERNE",
  id_client_proforma: null,
  ...extra,
});

const db = {
  client: {
    findUnique: vi.fn(),
    findMany: vi.fn(),
    findFirst: vi.fn(),
    update: vi.fn(async ({ where, data }) => ({ ...fiche(where.id_client, data.entreprise), ...data })),
    create: vi.fn(async ({ data }) => ({ ...fiche("nouvelle", data.entreprise), ...data })),
  },
};
const tx = db as never;
const clientProforma = { id: "pf-cl-1", nom: "SOBEBRA", email: "contact@sobebra.bj", telephone: "+229 01", adresse: null };

describe("Client d'une proforma choisie à la création d'une campagne", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    db.client.findUnique.mockResolvedValue(null);
    db.client.findMany.mockResolvedValue([]);
    db.client.findFirst.mockResolvedValue(null);
  });

  it("noms proches : identiques sans accents ni majuscules, ou l'un contient l'autre (4 lettres au moins)", () => {
    expect(nomsProches("Sobébra", "SOBEBRA")).toBe(true);
    expect(nomsProches("SOBEBRA Bénin", "sobebra")).toBe(true);
    expect(nomsProches("MTN", "MTN Bénin")).toBe(false);
    expect(nomsProches("Moov Africa", "SOBEBRA")).toBe(false);
  });

  it("fiche déjà reliée : prise directement, sans question", async () => {
    db.client.findUnique.mockResolvedValueOnce(fiche("c1", "SOBEBRA", { id_client_proforma: "pf-cl-1" }));
    const r = await chercherClientPourProforma(tx, clientProforma);
    expect(r.relie?.id_client).toBe("c1");
    expect(r.candidats).toEqual([]);
  });

  it("sinon : fiches au même e-mail, puis au nom proche (nom identique en tête), sans doublon", async () => {
    db.client.findMany
      .mockResolvedValueOnce([fiche("c-mail", "Brasserie SB", { mail: "contact@sobebra.bj" })])
      .mockResolvedValueOnce([fiche("c-mail", "Brasserie SB"), fiche("c-proche", "SOBEBRA Cotonou"), fiche("c-meme", "Sobébra"), fiche("c-autre", "MTN")]);
    const r = await chercherClientPourProforma(tx, clientProforma);
    expect(r.relie).toBeNull();
    expect(r.candidats.map((c) => [c.id_client, c.raison])).toEqual([
      ["c-mail", "EMAIL"],
      ["c-meme", "NOM"],
      ["c-proche", "NOM"],
    ]);
  });

  it("relier : la fiche confirmée prend l'identifiant Proforma et son nom", async () => {
    db.client.findUnique.mockResolvedValueOnce(fiche("c1", "Sobébra")).mockResolvedValueOnce(null);
    const r = await relierClientProforma(tx, "c1", clientProforma);
    expect(db.client.update).toHaveBeenCalledWith(expect.objectContaining({ where: { id_client: "c1" }, data: { id_client_proforma: "pf-cl-1", entreprise: "SOBEBRA" } }));
    expect(r.id_client_proforma).toBe("pf-cl-1");
  });

  it("relier : refusé si le client Proforma est déjà relié à une autre fiche", async () => {
    db.client.findUnique.mockResolvedValueOnce(fiche("c1", "Sobébra")).mockResolvedValueOnce({ id_client: "c2", entreprise: "SOBEBRA SA" });
    await expect(relierClientProforma(tx, "c1", clientProforma)).rejects.toThrow(/déjà relié/);
    expect(db.client.update).not.toHaveBeenCalled();
  });

  it("relier : refusé si la fiche est reliée à un autre client Proforma", async () => {
    db.client.findUnique.mockResolvedValueOnce(fiche("c1", "Sobébra", { id_client_proforma: "autre" }));
    await expect(relierClientProforma(tx, "c1", clientProforma)).rejects.toThrow(/autre client/);
  });

  it("créer : fiche externe reliée ; e-mail déjà pris → pas repris", async () => {
    db.client.findFirst.mockResolvedValueOnce({ id_client: "x" });
    await creerClientDepuisProforma(tx, clientProforma);
    expect(db.client.create).toHaveBeenCalledWith(
      expect.objectContaining({ data: expect.objectContaining({ entreprise: "SOBEBRA", mail: null, contact: "+229 01", type_client: "EXTERNE", id_client_proforma: "pf-cl-1" }) })
    );
  });

  it("créer : si une fiche est déjà reliée (deux clics), elle est renvoyée sans doublon", async () => {
    db.client.findUnique.mockResolvedValueOnce(fiche("c1", "SOBEBRA", { id_client_proforma: "pf-cl-1" }));
    const r = await creerClientDepuisProforma(tx, clientProforma);
    expect(r.id_client).toBe("c1");
    expect(db.client.create).not.toHaveBeenCalled();
  });
});
