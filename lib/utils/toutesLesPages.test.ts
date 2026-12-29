// @vitest-environment node
import { describe, it, expect, vi } from "vitest";
import { chargerToutesLesPages } from "./toutesLesPages";

/** API simulée : `total` éléments, plafonnée à 200 par page comme les vraies routes. */
function api(total: number, pageRefusee?: number) {
  return vi.fn(async (url: string) => {
    const p = new URL(url, "http://localhost").searchParams;
    const page = Number(p.get("page"));
    const limit = Math.min(200, Number(p.get("limit")));
    if (page === pageRefusee) return new Response("{}", { status: 500 });
    const lieux = Array.from({ length: total }, (_, i) => i).slice((page - 1) * limit, page * limit);
    return Response.json({ lieux, pagination: { totalPages: Math.ceil(total / limit) } });
  });
}

describe("chargerToutesLesPages", () => {
  it("renvoie aussi les éléments au-delà du 200e", async () => {
    const client = api(450);
    const lieux = await chargerToutesLesPages<number>(client, "/api/lieux", "lieux");
    expect(lieux).toHaveLength(450);
    expect(new Set(lieux).size).toBe(450);
    expect(client).toHaveBeenCalledTimes(3);
  });

  it("ne fait qu'un appel quand tout tient sur une page", async () => {
    const client = api(12);
    expect(await chargerToutesLesPages(client, "/api/lieux", "lieux")).toHaveLength(12);
    expect(client).toHaveBeenCalledTimes(1);
  });

  it("garde les filtres déjà présents dans l'adresse", async () => {
    const client = api(1);
    await chargerToutesLesPages(client, "/api/lieux?search=a", "lieux");
    expect(client).toHaveBeenCalledWith("/api/lieux?search=a&page=1&limit=200");
  });

  it("renvoie null plutôt qu'une liste incomplète si une page échoue", async () => {
    expect(await chargerToutesLesPages(api(450, 2), "/api/lieux", "lieux")).toBeNull();
  });
});
