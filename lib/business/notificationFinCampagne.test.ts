// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";
import { prisma } from "@/lib/prisma";
import { autoTerminateCampaigns } from "@/lib/utils/campaignAutoTermination";
import { notifierCampagnesTerminees } from "./notificationFinCampagne";

vi.mock("@/lib/prisma", () => ({
  prisma: {
    campagne: { findMany: vi.fn(), updateManyAndReturn: vi.fn() },
    prestataireCampagne: { findMany: vi.fn(), updateMany: vi.fn() },
    prestataire: { updateMany: vi.fn() },
    user: { findMany: vi.fn() },
    notification: { createMany: vi.fn() },
    $transaction: vi.fn(),
  },
}));

const p = prisma as any;
const campagne = (id: string, id_superviseur: string | null, id_gestionnaire: string | null) => ({
  id_campagne: id, nom_campagne: `Campagne ${id}`, id_superviseur, id_gestionnaire,
});

beforeEach(() => {
  vi.resetAllMocks();
  p.$transaction.mockImplementation((f: (tx: unknown) => unknown) => f(p));
  p.prestataireCampagne.findMany.mockResolvedValue([]);
});

describe("notifierCampagnesTerminees", () => {
  it("prévient le superviseur, sinon le gestionnaire, sinon les responsables", async () => {
    p.campagne.findMany.mockResolvedValue([campagne("c1", "s1", "g1"), campagne("c2", null, "g2"), campagne("c3", null, null)]);
    p.user.findMany.mockResolvedValue([{ id_user: "a1" }]);

    await notifierCampagnesTerminees(["c1", "c2", "c3"]);

    const data = p.notification.createMany.mock.calls[0][0].data;
    expect(data.map((n: { user_id: string }) => n.user_id)).toEqual(["s1", "g2", "a1"]);
    expect(data[0]).toMatchObject({ type: "CAMPAGNE_TERMINEE", action_url: "/dashboard/campagnes/c1" });
  });

  it("n'échoue pas si l'envoi échoue", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    p.campagne.findMany.mockResolvedValue([campagne("c1", "s1", null)]);
    p.notification.createMany.mockRejectedValue(new Error("base"));
    await expect(notifierCampagnesTerminees(["c1"])).resolves.toBeUndefined();
  });
});

describe("autoTerminateCampaigns", () => {
  it("ne notifie que les campagnes réellement clôturées par cette exécution", async () => {
    p.campagne.findMany
      .mockResolvedValueOnce([campagne("c1", "s1", null), campagne("c2", "s2", null)])
      .mockResolvedValueOnce([campagne("c1", "s1", null)]);
    p.campagne.updateManyAndReturn.mockResolvedValue([{ id_campagne: "c1" }]);

    const res = await autoTerminateCampaigns(p);

    expect(res.success).toBe(true);
    expect(p.campagne.findMany.mock.calls[1][0].where).toEqual({ id_campagne: { in: ["c1"] } });
    expect(p.notification.createMany).toHaveBeenCalledTimes(1);
  });
});
