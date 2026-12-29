import { describe, it, expect, vi, beforeEach } from "vitest";

const reconcilier = vi.hoisted(() => vi.fn().mockResolvedValue([]));
vi.mock("@/lib/business/cumulRoles", () => ({ reconcilierApresLien: reconcilier }));

import { relierFiche } from "./ficheSuperviseur";

let fiches: Record<string, string | null>;
const db: any = {
  $transaction: async (ops: (() => void)[]) => ops.forEach((op) => op()),
  auditLog: { create: vi.fn().mockResolvedValue({}) },
  prestataire: {
    findUnique: async ({ where }: any) => {
      const id = where.id_prestataire ?? Object.keys(fiches).find((f) => fiches[f] === where.id_utilisateur);
      return id && id in fiches ? { id_prestataire: id, id_utilisateur: fiches[id], utilisateur: { nom: "AUTRE", prenom: "Chef" } } : null;
    },
    update: ({ where, data }: any) => () => { fiches[where.id_prestataire] = data.id_utilisateur; },
  },
};

beforeEach(() => { fiches = { p1: null, p2: null, p3: "u9" }; vi.clearAllMocks(); });

describe("relierFiche", () => {
  it("relie, change de fiche, puis retire le lien", async () => {
    await relierFiche(db, "u1", "p1", "admin");
    expect(fiches.p1).toBe("u1");
    await relierFiche(db, "u1", "p2", "admin");
    expect(fiches).toMatchObject({ p1: null, p2: "u1" });
    expect(reconcilier).toHaveBeenCalledWith(db, "p1", "u1");
    await relierFiche(db, "u1", null, "admin");
    expect(fiches.p2).toBeNull();
  });

  it("ne fait rien si le lien ne change pas", async () => {
    await relierFiche(db, "u9", "p3", "admin");
    expect(reconcilier).not.toHaveBeenCalled();
    expect(db.auditLog.create).not.toHaveBeenCalled();
  });

  it("refuse une fiche introuvable ou reliée à un autre superviseur", async () => {
    await expect(relierFiche(db, "u1", "p3", "admin")).rejects.toThrow("déjà relié au superviseur AUTRE Chef");
    await expect(relierFiche(db, "u1", "inconnue", "admin")).rejects.toThrow("non trouvé");
    expect(fiches.p3).toBe("u9");
  });
});
