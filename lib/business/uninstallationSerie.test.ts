import { describe, it, expect, vi, beforeEach } from "vitest";
import { AppError } from "@/lib/utils/errorHandler";

// Série M (origine) → R1 → R2 ; prestataire P affecté sur les trois, toutes terminées.
const CAMPAGNES: Record<string, { parent: string | null; fin: string }> = {
  M: { parent: null, fin: "2026-10-01" },
  R1: { parent: "M", fin: "2026-11-01" },
  R2: { parent: "R1", fin: "2026-11-20" },
};

const ligne = (id: string) => ({
  id_campagne: id,
  status: "ACTIF",
  date_desinstallation: null,
  campagne: {
    nom_campagne: `Campagne ${id}`,
    status: "TERMINEE",
    date_debut: new Date("2026-09-01"),
    date_fin: new Date(CAMPAGNES[id].fin),
    id_service: "srv-1",
    client: { type_client: "EXTERNE" },
  },
});

const campagneClient = {
  findUnique: vi.fn(({ where }) => Promise.resolve({ id_campagne_parent: CAMPAGNES[where.id_campagne]?.parent ?? null })),
  findMany: vi.fn(({ where }) =>
    Promise.resolve(
      Object.entries(CAMPAGNES)
        .filter(([id, c]) => c.parent && where.id_campagne_parent.in.includes(c.parent) && !where.id_campagne.notIn.includes(id))
        .map(([id]) => ({ id_campagne: id }))
    )
  ),
};

let tx: Record<string, any>;
const mockPrisma: Record<string, any> = {
  campagne: campagneClient,
  prestataireCampagne: {
    findMany: vi.fn(({ where }) => Promise.resolve(where.id_campagne.in.map(ligne))),
  },
  $transaction: vi.fn((fn: (t: typeof tx) => unknown) => fn(tx)),
};
vi.mock("@/lib/prisma", () => ({ prisma: mockPrisma }));

const getConfigurationPaiement = vi.fn();
vi.mock("@/lib/services/paiementConfig", () => ({
  getConfigurationPaiement: (...a: unknown[]) => getConfigurationPaiement(...a),
}));

const { confirmUninstallationSerie } = await import("./uninstallation");

function nouveauTx({ dejaPaye = false, count = 3 } = {}) {
  return {
    campagne: campagneClient,
    prestataireCampagne: { updateMany: vi.fn().mockResolvedValue({ count }) },
    paiementPrestataire: {
      findFirst: vi.fn().mockResolvedValue(dejaPaye ? { id_paiement: "ancien" } : null),
      create: vi.fn(({ data }) => Promise.resolve({ id_paiement: "nouveau", ...data })),
    },
    prestataire: { update: vi.fn().mockResolvedValue({}) },
  };
}

describe("confirmUninstallationSerie", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    getConfigurationPaiement.mockResolvedValue({ montant_desinstallation: 5000 });
  });

  it("désinstalle les 3 campagnes et crée UN paiement, sur la dernière (R2)", async () => {
    tx = nouveauTx();
    const r = await confirmUninstallationSerie("M", "P", ["M", "R1", "R2"]);

    expect(tx.prestataireCampagne.updateMany).toHaveBeenCalledTimes(1);
    expect(tx.prestataireCampagne.updateMany.mock.calls[0][0].where.id_campagne.in).toEqual(["M", "R1", "R2"]);
    expect(tx.paiementPrestataire.create).toHaveBeenCalledTimes(1);
    expect(tx.paiementPrestataire.create.mock.calls[0][0].data).toMatchObject({
      id_campagne: "R2", id_prestataire: "P", type: "DESINSTALLATION", paiement_final: 5000,
    });
    // Le paiement existant est cherché sur toute la série
    expect(tx.paiementPrestataire.findFirst.mock.calls[0][0].where.id_campagne.in.sort()).toEqual(["M", "R1", "R2"]);
    expect(r.campagnesDesinstallees.map((c) => c.id_campagne)).toEqual(["M", "R1", "R2"]);
    expect(tx.prestataire.update).toHaveBeenCalledWith({ where: { id_prestataire: "P" }, data: { disponible: true } });
  });

  it("ne touche que les campagnes demandées", async () => {
    tx = nouveauTx({ count: 2 });
    const r = await confirmUninstallationSerie("R2", "P", ["R1", "R2"]);
    expect(tx.prestataireCampagne.updateMany.mock.calls[0][0].where.id_campagne.in).toEqual(["R1", "R2"]);
    expect(r.campagnesDesinstallees).toHaveLength(2);
  });

  it("paiement déjà fait sur la série : aucun nouveau", async () => {
    tx = nouveauTx({ dejaPaye: true });
    const r = await confirmUninstallationSerie("M", "P", ["M", "R1", "R2"]);
    expect(tx.paiementPrestataire.create).not.toHaveBeenCalled();
    expect(r.paiementDejaFaitSurLaSerie).toBe(true);
  });

  it("réassignation : aucun paiement, configuration non demandée", async () => {
    tx = nouveauTx();
    await confirmUninstallationSerie("M", "P", ["M", "R1", "R2"], "REASSIGNATION");
    expect(getConfigurationPaiement).not.toHaveBeenCalled();
    expect(tx.paiementPrestataire.create).not.toHaveBeenCalled();
  });

  it("désinstallation enregistrée entre-temps : erreur 409 (transaction annulée)", async () => {
    tx = nouveauTx({ count: 2 });
    await expect(confirmUninstallationSerie("M", "P", ["M", "R1", "R2"])).rejects.toMatchObject({ statusCode: 409 });
    expect(tx.paiementPrestataire.create).not.toHaveBeenCalled();
  });

  it("aucune campagne de la série demandée : erreur 400", async () => {
    tx = nouveauTx();
    await expect(confirmUninstallationSerie("M", "P", ["AUTRE"])).rejects.toBeInstanceOf(AppError);
  });
});
