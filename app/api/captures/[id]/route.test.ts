// @vitest-environment node
import { describe, it, expect, vi, beforeEach } from "vitest";
import { NextRequest, NextResponse } from "next/server";
import { DELETE } from "./route";
import { prisma } from "@/lib/prisma";
import { requireRoles } from "@/lib/middleware/authMiddleware";
import { refusEcritureCampagne } from "@/lib/rbac/perimetreCampagnes";
import { MOTIF_RETRAIT_AUTEUR } from "@/lib/business/captureTraitement";

vi.mock("@/lib/middleware/authMiddleware", () => ({ requireRoles: vi.fn() }));
vi.mock("@/lib/rbac/perimetreCampagnes", () => ({ refusEcritureCampagne: vi.fn() }));
vi.mock("@/lib/prisma", () => ({ prisma: { photoCapturee: { findUnique: vi.fn(), updateMany: vi.fn() } } }));

const trouver = vi.mocked(prisma.photoCapturee.findUnique);
const modifier = vi.mocked(prisma.photoCapturee.updateMany);
const photo = (p = {}) =>
  trouver.mockResolvedValue({ id_auteur: "u1", id_campagne: "c1", type: "PHOTO_TERRAIN", motif_rejet: null, ...p } as never);
const retirer = async () => {
  const res = await DELETE(new NextRequest("http://localhost/api/captures/x", { method: "DELETE" }), {
    params: Promise.resolve({ id: "x" }),
  });
  return res!.status;
};

describe("DELETE /api/captures/[id] — retrait par l'auteur", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(requireRoles).mockResolvedValue({ ok: true, user: { id_user: "u1" } } as never);
    vi.mocked(refusEcritureCampagne).mockResolvedValue(null as never);
    modifier.mockResolvedValue({ count: 1 });
    photo();
  });

  it("rejette la photo avec le motif, seulement si elle est encore libre", async () => {
    expect(await retirer()).toBe(200);
    const { where, data } = modifier.mock.calls[0][0];
    expect(where).toMatchObject({ id_capture: "x", id_auteur: "u1", statut: "EN_ATTENTE" });
    expect(where).toHaveProperty("proposition");
    expect(data).toMatchObject({ statut: "REJETEE", motif_rejet: MOTIF_RETRAIT_AUTEUR });
  });

  it("409 si elle vient d'être validée", async () => {
    modifier.mockResolvedValue({ count: 0 });
    expect(await retirer()).toBe(409);
  });

  it("ne touche ni la photo d'un autre, ni un autre type, ni une campagne plus à soi", async () => {
    photo({ id_auteur: "u2" });
    expect(await retirer()).toBe(404);
    photo({ type: "AFFICHE_PRESTATAIRE" });
    expect(await retirer()).toBe(400);
    photo();
    vi.mocked(refusEcritureCampagne).mockResolvedValue(NextResponse.json({}, { status: 403 }) as never);
    expect(await retirer()).toBe(403);
    expect(modifier).not.toHaveBeenCalled();
  });

  it("second essai : confirmé sans nouvelle écriture", async () => {
    photo({ motif_rejet: MOTIF_RETRAIT_AUTEUR });
    expect(await retirer()).toBe(200);
    expect(modifier).not.toHaveBeenCalled();
  });
});
