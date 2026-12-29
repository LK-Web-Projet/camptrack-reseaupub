import { describe, it, expect, vi } from "vitest";
import { lienApresFusion, verifierLienSuperviseur } from "./lienSuperviseur";

const db = (user: unknown) => ({ user: { findUnique: vi.fn().mockResolvedValue(user) } }) as never;
const superviseur = { type_user: "SUPERVISEUR_CAMPAGNE", is_active: true, fiche_prestataire: null };

describe("verifierLienSuperviseur", () => {
  it("accepte un superviseur actif sans fiche, ou déjà relié à la même fiche", async () => {
    await expect(verifierLienSuperviseur(db(superviseur), "u1")).resolves.toBeUndefined();
    const relie = { ...superviseur, fiche_prestataire: { id_prestataire: "p1", nom: "A", prenom: "B" } };
    await expect(verifierLienSuperviseur(db(relie), "u1", "p1")).resolves.toBeUndefined();
  });

  it("refuse un compte introuvable, non superviseur, désactivé ou relié à une autre fiche", async () => {
    await expect(verifierLienSuperviseur(db(null), "u1")).rejects.toThrow("non trouvé");
    await expect(verifierLienSuperviseur(db({ ...superviseur, type_user: "EQUIPE" }), "u1")).rejects.toThrow("pas un superviseur");
    await expect(verifierLienSuperviseur(db({ ...superviseur, is_active: false }), "u1")).rejects.toThrow("désactivé");
    const relie = { ...superviseur, fiche_prestataire: { id_prestataire: "p2", nom: "DOE", prenom: "Jo" } };
    await expect(verifierLienSuperviseur(db(relie), "u1", "p1")).rejects.toThrow("déjà relié à la fiche de DOE Jo");
  });
});

describe("lienApresFusion", () => {
  it("garde le lien existant, quelle que soit la fiche qui le porte", () => {
    expect(lienApresFusion("u1", null)).toBe("u1");
    expect(lienApresFusion(null, "u1")).toBe("u1");
    expect(lienApresFusion(null, null)).toBeNull();
  });
  it("refuse deux superviseurs différents", () => {
    expect(() => lienApresFusion("u1", "u2")).toThrow("deux superviseurs différents");
  });
});
