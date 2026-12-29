// @vitest-environment node
// Photo renvoyée par le téléphone parce que la première réponse s'est perdue : jamais de doublon.
import { describe, it, expect, vi, beforeEach } from "vitest";
import { POST } from "./route";
import { prisma } from "@/lib/prisma";
import { requireRoles } from "@/lib/middleware/authMiddleware";
import { uploadToCloudinary } from "@/lib/cloudinary";

vi.mock("@/lib/middleware/authMiddleware", () => ({ requireRoles: vi.fn() }));
vi.mock("@/lib/cloudinary", () => ({ uploadToCloudinary: vi.fn() }));
vi.mock("@/lib/rbac/perimetreCampagnes", () => ({
  refusEcritureCampagne: vi.fn(async () => null),
  filtreCampagnesVisibles: vi.fn(),
  estRestreintASesCampagnes: vi.fn(),
}));
vi.mock("@/lib/prisma", () => ({
  prisma: { photoCapturee: { findUnique: vi.fn(), create: vi.fn() }, campagne: { findUnique: vi.fn() } },
}));

const p = prisma as any;
const ID = "0b5a3f0e-1111-4222-8333-444455556666";

async function envoyer() {
  const f = new FormData();
  f.append("file", new File([new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 16, 74, 70, 73, 70, 0, 1])], "p.jpg", { type: "image/jpeg" }));
  f.append("id_envoi", ID);
  f.append("id_campagne", "c1");
  f.append("type", "PHOTO_TERRAIN");
  const res = await POST(new Request("http://localhost/api/captures", { method: "POST", body: f }) as any);
  if (!res) throw new Error("La route n'a renvoyé aucune réponse");
  return res;
}

describe("POST /api/captures — identifiant d'envoi", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(requireRoles).mockResolvedValue({ ok: true, user: { id_user: "u1" } } as any);
    vi.mocked(uploadToCloudinary).mockResolvedValue("https://res.cloudinary.com/x/p.jpg");
    p.campagne.findUnique.mockResolvedValue({ status: "EN_COURS", id_campagne_parent: null, service: { necessite_vehicule: true } });
    p.photoCapturee.create.mockImplementation(async (a: any) => ({ id_capture: a.data.id_capture }));
  });

  it("première réception : la photo prend l'identifiant du téléphone", async () => {
    p.photoCapturee.findUnique.mockResolvedValue(null);
    const res = await envoyer();
    expect(res.status).toBe(201);
    expect(p.photoCapturee.create.mock.calls[0][0].data.id_capture).toBe(ID);
  });

  it("photo déjà reçue : confirmée sans nouvel enregistrement ni nouvel envoi Cloudinary", async () => {
    p.photoCapturee.findUnique.mockResolvedValue({ id_capture: ID, id_auteur: "u1", url: "x" });
    const res = await envoyer();
    expect(res.status).toBe(200);
    expect((await res.json()).capture).toEqual({ id_capture: ID, url: "x" });
    expect(p.photoCapturee.create).not.toHaveBeenCalled();
    expect(uploadToCloudinary).not.toHaveBeenCalled();
  });

  it("refuse l'identifiant d'une photo d'un autre compte", async () => {
    p.photoCapturee.findUnique.mockResolvedValue({ id_capture: ID, id_auteur: "autre", url: "x" });
    expect((await envoyer()).status).toBe(403);
  });
});
