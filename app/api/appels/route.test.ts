// @vitest-environment node
import { describe, it, expect, vi, beforeEach } from "vitest";
import { GET } from "./route";
import { prisma } from "@/lib/prisma";
import { requireRoles } from "@/lib/middleware/authMiddleware";

vi.mock("@/lib/middleware/authMiddleware", () => ({ requireRoles: vi.fn() }));
vi.mock("@/lib/prisma", () => ({ prisma: { appel: { findMany: vi.fn(), count: vi.fn() } } }));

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
