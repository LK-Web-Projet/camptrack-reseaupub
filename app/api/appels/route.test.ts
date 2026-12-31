// @vitest-environment node
import { describe, it, expect, vi, beforeEach } from "vitest";
import { GET, POST } from "./route";
import { prisma } from "@/lib/prisma";
import { requireRoles } from "@/lib/middleware/authMiddleware";

vi.mock("@/lib/middleware/authMiddleware", () => ({ requireRoles: vi.fn() }));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    appel: { findMany: vi.fn(), count: vi.fn(), findUnique: vi.fn(), create: vi.fn() },
    prestataire: { findUnique: vi.fn() },
  },
}));

const p = prisma as any;
async function lire(q: string) {
  const res = await GET(new Request(`http://localhost/api/appels${q}`));
  if (!res) throw new Error("La route n'a renvoyé aucune réponse");
  return res;
}

describe("GET /api/appels", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(requireRoles).mockResolvedValue({ ok: true, user: { id_user: "u1" } } as any);
    p.appel.findMany.mockResolvedValue([{ id_appel: "a1" }]);
    p.appel.count.mockResolvedValue(25);
  });

  it("sans page : garde le tableau complet attendu par les autres écrans", async () => {
    const res = await lire("?prestataireId=p1");
    expect(await res.json()).toEqual([{ id_appel: "a1" }]);
    expect(p.appel.findMany.mock.calls[0][0].where.id_prestataire).toBe("p1");
    expect(p.appel.findMany.mock.calls[0][0].take).toBeUndefined();
  });

  it("avec page : une page seulement, et le total", async () => {
    const res = await lire("?page=2&limit=10");
    expect(await res.json()).toEqual({ appels: [{ id_appel: "a1" }], pagination: { page: 2, limit: 10, total: 25, totalPages: 3 } });
    expect(p.appel.findMany.mock.calls[0][0]).toMatchObject({ skip: 10, take: 10 });
  });

  it("cherche chaque mot séparément (nom et prénom)", async () => {
    await lire("?page=1&search=Dossou%20Koffi");
    expect(p.appel.findMany.mock.calls[0][0].where.AND).toHaveLength(2);
    expect(p.appel.count.mock.calls[0][0].where).toEqual(p.appel.findMany.mock.calls[0][0].where);
  });
});

describe("POST /api/appels avec id_envoi (saisie faite hors ligne)", () => {
  const ID = "11111111-2222-4333-8444-555555555555";
  const envoyer = async (plus: object = { id_envoi: ID }) => {
    const res = await POST(new Request("http://localhost/api/appels", {
      method: "POST",
      body: JSON.stringify({ id_prestataire: "p1", date_appel: "2026-12-30T10:00:00.000Z", direction: "SORTANT", motif: "Relance", ...plus }),
    }));
    if (!res) throw new Error("La route n'a renvoyé aucune réponse");
    return { statut: res.status, corps: await res.json() };
  };

  beforeEach(() => {
    vi.resetAllMocks();
    vi.mocked(requireRoles).mockResolvedValue({ ok: true, user: { id_user: "u1" } } as any);
    p.prestataire.findUnique.mockResolvedValue({ id_prestataire: "p1" });
    p.appel.create.mockImplementation(async ({ data }: any) => data);
    p.appel.findUnique.mockResolvedValue(null);
  });

  it("premier envoi : créé avec l'identifiant de l'appareil", async () => {
    expect(await envoyer()).toMatchObject({ statut: 201, corps: { id_appel: ID, id_utilisateur: "u1" } });
  });

  it("sans id_envoi : créé comme avant", async () => {
    expect((await envoyer({})).statut).toBe(201);
    expect(p.appel.create.mock.calls[0][0].data).not.toHaveProperty("id_appel");
    expect(p.appel.findUnique).not.toHaveBeenCalled();
  });

  it("déjà reçu : confirmé, pas recréé", async () => {
    p.appel.findUnique.mockResolvedValue({ id_appel: ID, id_utilisateur: "u1" });
    expect((await envoyer()).statut).toBe(200);
    expect(p.appel.create).not.toHaveBeenCalled();
  });

  it("identifiant d'un autre compte : refusé, rien n'est montré", async () => {
    p.appel.findUnique.mockResolvedValue({ id_appel: ID, id_utilisateur: "u2", motif: "secret" });
    const r = await envoyer();
    expect(r.statut).toBe(403);
    expect(JSON.stringify(r.corps)).not.toContain("secret");
  });

  it("deux envois en même temps : le second confirme l'appel du premier", async () => {
    p.appel.findUnique.mockResolvedValueOnce(null).mockResolvedValueOnce({ id_appel: ID, id_utilisateur: "u1" });
    p.appel.create.mockRejectedValue(Object.assign(new Error("unique"), { code: "P2002" }));
    expect((await envoyer()).statut).toBe(200);
  });

  it("identifiant mal formé : refusé", async () => {
    expect((await envoyer({ id_envoi: "../x" })).statut).toBe(400);
  });
});
