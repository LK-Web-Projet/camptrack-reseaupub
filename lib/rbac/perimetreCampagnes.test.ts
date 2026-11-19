import { describe, it, expect, vi, beforeEach } from "vitest";

vi.mock("@/lib/prisma", () => ({
  prisma: { campagne: { findFirst: vi.fn() } },
}));

import { prisma } from "@/lib/prisma";
import {
  estRestreintASesCampagnes,
  filtreCampagnesVisibles,
  peutVoirCampagne,
} from "./perimetreCampagnes";

const superviseur = { id_user: "sup1", type_user: "SUPERVISEUR_CAMPAGNE", role: { code: "SUPERVISEUR_CAMPAGNE", restreindre_campagnes: true } };
const controleur = { id_user: "ctrl1", type_user: "CONTROLEUR", role: { code: "CONTROLEUR", restreindre_campagnes: false } };
const admin = { id_user: "adm1", type_user: "ADMIN", role: { code: "ADMIN", restreindre_campagnes: false } };

describe("périmètre des campagnes", () => {
  beforeEach(() => vi.clearAllMocks());

  it("seuls les rôles restreints sont limités à leurs campagnes", () => {
    expect(estRestreintASesCampagnes(superviseur)).toBe(true);
    expect(estRestreintASesCampagnes(controleur)).toBe(false);
    expect(estRestreintASesCampagnes(admin)).toBe(false);
    // Rôle personnalisé de profil superviseur sur lequel l'admin a décoché la restriction
    expect(estRestreintASesCampagnes({ ...superviseur, role: { code: "SUP_PLUS", restreindre_campagnes: false } })).toBe(false);
    // Sans rôle en base : repli sur le type d'utilisateur
    expect(estRestreintASesCampagnes({ id_user: "x", type_user: "SUPERVISEUR_CAMPAGNE", role: null })).toBe(true);
    // Un admin n'est jamais restreint, même si le réglage est coché par erreur
    expect(estRestreintASesCampagnes({ ...admin, role: { code: "ADMIN", restreindre_campagnes: true } })).toBe(false);
  });

  it("le filtre couvre la campagne actuelle et celles supervisées avant un changement", () => {
    expect(filtreCampagnesVisibles(controleur)).toEqual({});
    expect(filtreCampagnesVisibles(superviseur)).toEqual({
      OR: [
        { id_superviseur: "sup1" },
        { paiements_superviseur: { some: { id_superviseur: "sup1", statut: { not: "ANNULE" } } } },
      ],
    });
  });

  it("peutVoirCampagne interroge la base seulement pour un rôle restreint", async () => {
    expect(await peutVoirCampagne(controleur, "c1")).toBe(true);
    expect(prisma.campagne.findFirst).not.toHaveBeenCalled();

    vi.mocked(prisma.campagne.findFirst).mockResolvedValueOnce(null);
    expect(await peutVoirCampagne(superviseur, "c1")).toBe(false);

    vi.mocked(prisma.campagne.findFirst).mockResolvedValueOnce({ id_campagne: "c2" } as never);
    expect(await peutVoirCampagne(superviseur, "c2")).toBe(true);
  });
});
