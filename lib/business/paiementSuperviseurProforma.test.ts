import { describe, it, expect, vi, beforeEach } from "vitest";

const createCashJournalDepense = vi.fn();
vi.mock("@/lib/integrations/proformaClient", () => ({
  createCashJournalDepense: (...args: unknown[]) => createCashJournalDepense(...args),
  MODES_PAIEMENT_PROFORMA: ["MOBILE_MONEY", "VIREMENT", "ESPECES", "CHEQUE", "CARTE", "AUTRE"],
  CATEGORIE_PAIEMENTS_CAMPTRACK: "PRESTATION",
}));

const { payerPaiementSuperviseurViaProforma } = await import("./paiementSuperviseurProforma");

const MAINTENANT = new Date("2026-12-06T10:00:00Z"); // bien après la fin de la période : tout acquis

const paiementEnAttente = {
  id_paiement_superviseur: "ps-1",
  id_campagne: "camp-fille",
  id_superviseur: "sup-1",
  tarif_journalier: 5000,
  nb_jours: 0,
  montant_total: 0,
  date_debut: new Date("2026-12-01T00:00:00+01:00"),
  date_fin: new Date("2026-12-03T00:00:00+01:00"),
  statut: "EN_ATTENTE",
  description: null,
  campagne: { date_fin: new Date("2026-12-03T00:00:00+01:00") },
};

function construirePrisma(overrides: { campagneRacineId?: string | null; idProformaRacine?: string | null } = {}) {
  const tx = {
    paiementSuperviseur: {
      updateMany: vi.fn().mockResolvedValue({ count: 1 }),
      create: vi.fn().mockImplementation(({ data }: any) => Promise.resolve({ id_paiement_superviseur: "ps-suite", ...data })),
      findUniqueOrThrow: vi.fn().mockResolvedValue({ id_paiement_superviseur: "ps-1", statut: "PAYE" }),
    },
  };
  return {
    tx,
    $transaction: vi.fn().mockImplementation((fn: (t: typeof tx) => unknown) => fn(tx)),
    paiementSuperviseur: {
      findMany: vi.fn().mockResolvedValue([]), // actualiserCumulSuperviseur : rien EN_ATTENTE à ajuster ailleurs
      findUnique: vi.fn().mockResolvedValue(paiementEnAttente),
      findUniqueOrThrow: vi.fn().mockResolvedValue({
        superviseur: { nom: "TOSSOUDAN", prenom: "Sédric" },
        campagne: { id_campagne: "camp-fille", nom_campagne: "Campagne X (Jour 1)" },
      }),
      updateMany: vi.fn().mockResolvedValue({ count: 1 }),
    },
    campagne: {
      findUnique: vi.fn().mockImplementation(({ where }: { where: { id_campagne: string } }) => {
        if (where.id_campagne === "camp-fille") {
          return Promise.resolve({ id_campagne_parent: "camp-mere", id_proforma: "proforma-perimee" });
        }
        return Promise.resolve({ id_campagne_parent: null, id_proforma: overrides.idProformaRacine ?? "proforma-mere" });
      }),
    },
  } as any;
}

const input = {
  idPaiement: "ps-1",
  datePaiement: new Date("2026-12-06"),
  cashRegisterId: 3,
  comptableEmail: "comptable@reseaupub.bj",
  maintenant: MAINTENANT,
};

beforeEach(() => {
  createCashJournalDepense.mockReset();
});

describe("payerPaiementSuperviseurViaProforma", () => {
  it("résout la proforma de la campagne RACINE (jamais celle de la fille) et envoie la référence stable CT-SUP-<id>", async () => {
    createCashJournalDepense.mockResolvedValue({
      statut: "enregistre",
      deja: false,
      cashJournalEntry: { id: 777, montant: 10000, solde: 50000 },
    });
    const prisma = construirePrisma();

    await payerPaiementSuperviseurViaProforma(prisma, input);

    expect(createCashJournalDepense).toHaveBeenCalledTimes(1);
    const payload = createCashJournalDepense.mock.calls[0][0];
    expect(payload.referencePaiement).toBe("CT-SUP-ps-1");
    expect(payload.proformaId).toBe("proforma-mere");
    expect(payload.cashRegisterId).toBe(3);
    expect(payload.libelle).toContain("TOSSOUDAN Sédric");
    expect(payload.libelle).toContain("Campagne X (Jour 1)");
    // Catégorie de la sortie dans la caisse Proforma : « Prestation / sous-traitance »
    expect(payload.categorie).toBe("PRESTATION");
  });

  it("enregistre : commite localement avec les infos de caisse et le montant déjà calculé", async () => {
    createCashJournalDepense.mockResolvedValue({
      statut: "enregistre",
      deja: false,
      cashJournalEntry: { id: 777, montant: 10000, solde: 50000 },
    });
    const prisma = construirePrisma();

    const { paye } = await payerPaiementSuperviseurViaProforma(prisma, { ...input, reference: "MOMO-229841", moyenPaiement: "MOBILE_MONEY" });

    expect(paye).toMatchObject({ id_paiement_superviseur: "ps-1", statut: "PAYE" });
    const data = prisma.tx.paiementSuperviseur.updateMany.mock.calls[0][0].data;
    expect(data).toMatchObject({
      statut: "PAYE",
      cash_register_id: 3,
      cash_journal_entry_id: "777",
      moyen_paiement: "MOBILE_MONEY",
      reference: "MOMO-229841",
    });
  });

  it("refuse : lève une erreur et n'écrit rien en local", async () => {
    createCashJournalDepense.mockResolvedValue({ statut: "refuse", motif: "Budget de la ligne atteint" });
    const prisma = construirePrisma();

    await expect(payerPaiementSuperviseurViaProforma(prisma, input)).rejects.toThrow(/Budget de la ligne atteint/);
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });

  it("annule : marque le paiement ANNULE en local et lève une erreur", async () => {
    createCashJournalDepense.mockResolvedValue({ statut: "annule", motif: "Paiement annulé dans Proforma" });
    const prisma = construirePrisma();

    await expect(payerPaiementSuperviseurViaProforma(prisma, input)).rejects.toThrow(/annulé/i);
    expect(prisma.paiementSuperviseur.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({ data: expect.objectContaining({ statut: "ANNULE" }) })
    );
  });

  it("données différentes : lève une erreur explicite, n'écrit rien en local", async () => {
    createCashJournalDepense.mockResolvedValue({ statut: "donnees_differentes", motif: "montant différent" });
    const prisma = construirePrisma();

    await expect(payerPaiementSuperviseurViaProforma(prisma, input)).rejects.toThrow(/données différentes|montant différent/i);
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });

  it("paiement tiers : envoie le montant fixe et un libellé « Paiement tiers » avec le motif", async () => {
    createCashJournalDepense.mockResolvedValue({
      statut: "enregistre",
      deja: false,
      cashJournalEntry: { id: 778, montant: 12000, solde: 38000 },
    });
    const prisma = construirePrisma();
    prisma.paiementSuperviseur.findUnique.mockResolvedValue({
      ...paiementEnAttente,
      type: "TIERS",
      tarif_journalier: 0,
      montant_total: 12000,
      description: "Frais de déplacement",
    });

    await payerPaiementSuperviseurViaProforma(prisma, input);

    const payload = createCashJournalDepense.mock.calls[0][0];
    expect(payload.montant).toBe(12000);
    expect(payload.libelle).toMatch(/^Paiement tiers superviseur TOSSOUDAN Sédric/);
    expect(payload.libelle).toContain("Frais de déplacement");
    expect(prisma.tx.paiementSuperviseur.create).not.toHaveBeenCalled();
  });

  it("résultat inconnu : lève une erreur sûre invitant à réessayer, n'écrit rien en local", async () => {
    createCashJournalDepense.mockResolvedValue({ statut: "inconnu", motif: "Pas de réponse de l'app Proforma dans le délai." });
    const prisma = construirePrisma();

    await expect(payerPaiementSuperviseurViaProforma(prisma, input)).rejects.toThrow(/Réessayez/);
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });
});
