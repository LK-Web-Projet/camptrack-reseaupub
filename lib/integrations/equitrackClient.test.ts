// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/prisma", () => ({ prisma: { $transaction: vi.fn() } }));

import { createEquitrackLoan, listAvailableEquipment } from "./equitrackClient";
import { syncEquitrackEquipementStatus } from "@/lib/business/equitrackSync";

const delais: number[] = [];

/** EquiTrack qui ne répond jamais : la requête ne se termine que par son délai. */
const fetchMuet = (_url: unknown, init?: RequestInit) =>
  new Promise<Response>((_, reject) => {
    init?.signal?.addEventListener("abort", () => reject(init.signal!.reason));
  });

beforeEach(() => {
  delais.length = 0;
  vi.stubEnv("EQUITRACK_API_URL", "http://equitrack.test");
  // Délai demandé retenu, mais raccourci pour ne pas attendre vraiment
  vi.spyOn(AbortSignal, "timeout").mockImplementation((ms) => {
    delais.push(ms);
    const c = new AbortController();
    setTimeout(() => c.abort(new DOMException("délai", "TimeoutError")), 10);
    return c.signal;
  });
  vi.stubGlobal("fetch", vi.fn(fetchMuet));
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

const pret = {
  campagne_id: "c", prestataire_id: "p", prestataire_nom: "P", service_id: "s",
  checkout_date: "2026-12-30", checkout_time: "10:00:00", equipment_ids: ["e"],
};

describe("EquiTrack ne répond pas", () => {
  it("statut des prêts : 5 s, puis le dernier statut connu", async () => {
    const equipements = [{
      id_equipement: "1", equitrack_equipment_id: "e", equitrack_equipment_nom: "E", equitrack_loan_id: "l",
      returned_at: null, return_condition: null,
    }];
    await expect(syncEquitrackEquipementStatus(equipements)).resolves.toEqual(equipements);
    expect(delais).toEqual([5_000]);
  });

  it("liste des équipements : 15 s, puis un message clair", async () => {
    await expect(listAvailableEquipment("s")).rejects.toMatchObject({ statusCode: 504, message: expect.stringContaining("trop de temps") });
    expect(delais).toEqual([15_000]);
  });

  it("création d'un prêt : demande de vérifier avant de réessayer", async () => {
    await expect(createEquitrackLoan(pret)).rejects.toMatchObject({ statusCode: 504, message: expect.stringContaining("vérifiez dans EquiTrack") });
    expect(delais).toEqual([15_000]);
  });
});

it("refus d'EquiTrack : son message est toujours transmis", async () => {
  vi.stubGlobal("fetch", vi.fn(async () => Response.json({ error: "Équipement indisponible" }, { status: 409 })));
  await expect(createEquitrackLoan(pret)).rejects.toMatchObject({ statusCode: 409, message: "Équipement indisponible" });
});
