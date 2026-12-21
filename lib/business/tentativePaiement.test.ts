import { describe, it, expect, vi, beforeEach } from "vitest";
import { AppError } from "@/lib/utils/errorHandler";

const createCashJournalDepense = vi.fn();
vi.mock("@/lib/integrations/proformaClient", () => ({
  createCashJournalDepense: (...args: unknown[]) => createCashJournalDepense(...args),
  MODES_PAIEMENT_PROFORMA: ["MOBILE_MONEY", "VIREMENT", "ESPECES", "CHEQUE", "CARTE", "AUTRE"],
  CATEGORIE_PAIEMENTS_CAMPTRACK: "PRESTATION",
}));

const lotOuvertDuPaiement = vi.fn().mockResolvedValue(null);
vi.mock("@/lib/business/lotPaiementService", () => ({
  lotOuvertDuPaiement: (...args: unknown[]) => lotOuvertDuPaiement(...args),
}));

// Chaque test fabrique son propre tx/prisma : $transaction appelle juste la fonction avec `tx`.
let tx: Record<string, any>;
const mockPrisma: Record<string, any> = {
  $transaction: vi.fn().mockImplementation((fn: (t: typeof tx) => unknown) => fn(tx)),
  auditLog: { create: vi.fn().mockResolvedValue({}) },
  tentativePaiement: { updateMany: vi.fn().mockResolvedValue({ count: 1 }) },
};
vi.mock("@/lib/prisma", () => ({ prisma: mockPrisma }));

// Importé après les vi.mock (hissés par vitest en tête de fichier de toute façon).
const { creerTentative, executerTentative, finaliser, interpreterTentative } = await import("./tentativePaiement");

const paiementBase = {
  id_paiement: "pai-1",
  paiement_base: 10000,
  paiement_final: 10000,
  date_paiement: null,
  transactions: [] as { montant: number }[],
  affectation: {
    campagne: { nom_campagne: "Campagne X", id_proforma: "proforma-1" },
    prestataire: { nom: "DOSSOU", prenom: "Jean" },
  },
};

function txDeBase(overrides: Partial<typeof paiementBase> = {}) {
  return {
    $queryRaw: vi.fn().mockResolvedValue([]),
    paiementPrestataire: {
      findUnique: vi.fn().mockResolvedValue({ ...paiementBase, ...overrides }),
      update: vi.fn().mockImplementation(({ data }) => Promise.resolve({ ...paiementBase, ...overrides, ...data })),
    },
    tentativePaiement: {
      findFirst: vi.fn().mockResolvedValue(null),
      create: vi.fn().mockImplementation(({ data }) => Promise.resolve({ statut: "EN_ATTENTE", motif: null, id_transaction: null, cash_journal_entry_id: null, created_at: new Date(), updated_at: new Date(), ...data })),
      findUnique: vi.fn(),
      update: vi.fn().mockImplementation(({ data }) => Promise.resolve({ ...data })),
    },
    transaction: {
      create: vi.fn().mockImplementation(({ data }) => Promise.resolve({ id_transaction: "trans-1", ...data })),
      aggregate: vi.fn().mockResolvedValue({ _sum: { montant: 10000 } }),
      findUnique: vi.fn(),
    },
  };
}

beforeEach(() => {
  vi.clearAllMocks();
  mockPrisma.$transaction.mockImplementation((fn: (t: typeof tx) => unknown) => fn(tx));
  mockPrisma.tentativePaiement.updateMany.mockResolvedValue({ count: 1 });
  lotOuvertDuPaiement.mockResolvedValue(null);
});

describe("creerTentative", () => {
  it("refuse si un lot ouvert verrouille déjà le paiement", async () => {
    tx = txDeBase();
    lotOuvertDuPaiement.mockResolvedValue("LOT-123");
    await expect(
      creerTentative({ idPaiement: "pai-1", cleFormulaire: "cle-1", montant: 1000, cashRegisterId: 1, userId: "u1" })
    ).rejects.toThrow(/LOT-123/);
    expect(tx.tentativePaiement.create).not.toHaveBeenCalled();
  });

  it("refuse si le montant dépasse le reste à payer", async () => {
    tx = txDeBase();
    await expect(
      creerTentative({ idPaiement: "pai-1", cleFormulaire: "cle-1", montant: 99999, cashRegisterId: 1, userId: "u1" })
    ).rejects.toThrow(AppError);
    expect(tx.tentativePaiement.create).not.toHaveBeenCalled();
  });

  it("exige un email sur le compte quand une ligne de budget est choisie", async () => {
    tx = txDeBase();
    await expect(
      creerTentative({ idPaiement: "pai-1", cleFormulaire: "cle-1", montant: 1000, cashRegisterId: 1, ligneBudgetId: "ligne-1", userId: "u1" })
    ).rejects.toThrow(/email/);
    expect(tx.tentativePaiement.create).not.toHaveBeenCalled();
  });

  it("refuse si une tentative est déjà EN_ATTENTE sur ce paiement (garde défensive sous verrou)", async () => {
    tx = txDeBase();
    tx.tentativePaiement.findFirst.mockResolvedValue({ donnees_proforma: { montant: 777 } });
    await expect(
      creerTentative({ idPaiement: "pai-1", cleFormulaire: "cle-2", montant: 1000, cashRegisterId: 1, userId: "u1" })
    ).rejects.toThrow(/777.*vérifier/);
  });

  it("crée la tentative avec donnees_proforma exact (referencePaiement = CT- + id, pas de date_operation)", async () => {
    tx = txDeBase();
    const tentative = await creerTentative({
      idPaiement: "pai-1", cleFormulaire: "cle-1", montant: 1000, cashRegisterId: 1,
      moyenPaiement: "ESPECE", reference: "ref-x", note: "note-x", userId: "u1",
    });
    expect(tentative.statut).toBe("EN_ATTENTE");
    const donnees = tentative.donnees_proforma as any;
    expect(donnees.referencePaiement).toBe(`CT-${tentative.id_tentative}`);
    expect(donnees.proformaId).toBe("proforma-1");
    expect(donnees.modePaiement).toBe("ESPECES"); // ESPECE (local) -> ESPECES (Proforma)
    expect(donnees.montant).toBe(1000);
    expect(donnees.categorie).toBe("PRESTATION"); // « Prestation / sous-traitance » dans la caisse Proforma
    expect(donnees).not.toHaveProperty("date_operation");
  });
});

describe("executerTentative", () => {
  const tentativeEnAttente = {
    id_tentative: "tent-1", id_paiement: "pai-1", statut: "EN_ATTENTE" as const,
    donnees_proforma: { cashRegisterId: 1, montant: 1000, libelle: "x", referencePaiement: "CT-tent-1" },
    moyen_paiement: "ESPECE", reference: null, note: null, created_by: "u1",
  };

  it("rejoue EXACTEMENT donnees_proforma, sans rien recalculer", async () => {
    tx = txDeBase();
    tx.tentativePaiement.findUnique.mockResolvedValue({ ...tentativeEnAttente });
    createCashJournalDepense.mockResolvedValue({ statut: "enregistre", deja: false, cashJournalEntry: { id: "cje-1", montant: 1000, solde: 5000 } });
    await executerTentative(tentativeEnAttente as any, "u2");
    expect(createCashJournalDepense).toHaveBeenCalledWith(tentativeEnAttente.donnees_proforma);
  });

  it("201/200 deja:true -> finalise (une seule transaction créée)", async () => {
    tx = txDeBase();
    tx.tentativePaiement.findUnique.mockResolvedValue({ ...tentativeEnAttente });
    createCashJournalDepense.mockResolvedValue({ statut: "enregistre", deja: true, cashJournalEntry: { id: "cje-1", montant: 1000, solde: 5000 } });
    const resultat = await executerTentative(tentativeEnAttente as any, "u2");
    expect(resultat.dejaFinalisee).toBe(false);
    expect(tx.transaction.create).toHaveBeenCalledOnce();
    expect(tx.tentativePaiement.update).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({ statut: "ENREGISTREE" }),
    }));
  });

  it("400 enregistre:false -> REFUSEE, lance avec le motif de Proforma", async () => {
    tx = txDeBase();
    createCashJournalDepense.mockResolvedValue({ statut: "refuse", motif: "Solde de caisse insuffisant" });
    await expect(executerTentative(tentativeEnAttente as any, "u2")).rejects.toThrow("Solde de caisse insuffisant");
    expect(mockPrisma.tentativePaiement.updateMany).toHaveBeenCalledWith({
      where: { id_tentative: "tent-1", statut: "EN_ATTENTE" },
      data: { statut: "REFUSEE", motif: "Solde de caisse insuffisant" },
    });
    expect(tx.transaction.create).not.toHaveBeenCalled();
  });

  it("409 PAIEMENT_ANNULE -> ANNULEE, aucune transaction créée", async () => {
    tx = txDeBase();
    createCashJournalDepense.mockResolvedValue({ statut: "annule", motif: "Paiement annulé dans Proforma" });
    await expect(executerTentative(tentativeEnAttente as any, "u2")).rejects.toThrow("Paiement annulé dans Proforma");
    expect(mockPrisma.tentativePaiement.updateMany).toHaveBeenCalledWith(expect.objectContaining({ data: { statut: "ANNULEE", motif: "Paiement annulé dans Proforma" } }));
    expect(tx.transaction.create).not.toHaveBeenCalled();
  });

  it("409 DONNEES_DIFFERENTES -> reste EN_ATTENTE, aucune transaction, trace un AuditLog", async () => {
    tx = txDeBase();
    createCashJournalDepense.mockResolvedValue({ statut: "donnees_differentes", motif: "Le montant a changé" });
    await expect(executerTentative(tentativeEnAttente as any, "u2")).rejects.toThrow(/Le montant a changé.*administrateur/);
    const appel = mockPrisma.tentativePaiement.updateMany.mock.calls[0][0];
    expect(appel.data.statut).toBeUndefined(); // pas de changement de statut, seulement le motif
    expect(appel.data.motif).toBe("Le montant a changé");
    expect(mockPrisma.auditLog.create).toHaveBeenCalledOnce();
    expect(tx.transaction.create).not.toHaveBeenCalled();
  });

  it.each(["inconnu"] as const)("résultat non sûr (délai/401/500/404 sans enregistre/JSON illisible) -> reste EN_ATTENTE, ne touche pas le statut", async () => {
    tx = txDeBase();
    createCashJournalDepense.mockResolvedValue({ statut: "inconnu", motif: "Pas de réponse" });
    await expect(executerTentative(tentativeEnAttente as any, "u2")).rejects.toThrow(/Reprendre ce paiement/);
    expect(mockPrisma.tentativePaiement.updateMany).not.toHaveBeenCalled();
    expect(tx.transaction.create).not.toHaveBeenCalled();
  });
});

describe("finaliser", () => {
  const resultatEnregistre = { statut: "enregistre" as const, deja: false, cashJournalEntry: { id: "cje-1", montant: 1000, solde: 5000 } };

  it("déjà ENREGISTREE (réponse perdue puis reprise) -> renvoie la transaction existante, n'en crée pas une autre", async () => {
    tx = txDeBase();
    tx.tentativePaiement.findUnique.mockResolvedValue({ id_tentative: "tent-1", statut: "ENREGISTREE", id_transaction: "trans-1" });
    tx.transaction.findUnique.mockResolvedValue({ id_transaction: "trans-1", montant: 1000 });
    const resultat = await finaliser("tent-1", "pai-1", resultatEnregistre);
    expect(resultat.dejaFinalisee).toBe(true);
    expect(resultat.transaction).toMatchObject({ id_transaction: "trans-1" });
    expect(tx.transaction.create).not.toHaveBeenCalled();
  });

  it("l'écriture locale échoue -> la tentative reste EN_ATTENTE (pas de tentativePaiement.update), une reprise créera la transaction manquante", async () => {
    tx = txDeBase();
    tx.tentativePaiement.findUnique.mockResolvedValue({
      id_tentative: "tent-1", id_paiement: "pai-1", statut: "EN_ATTENTE", created_by: "u1",
      moyen_paiement: "ESPECE", reference: null, note: null,
      donnees_proforma: { cashRegisterId: 1, montant: 1000 },
    });
    tx.transaction.create.mockRejectedValue(new Error("DB indisponible"));
    await expect(finaliser("tent-1", "pai-1", resultatEnregistre)).rejects.toThrow(/Reprendre ce paiement/);
    expect(tx.tentativePaiement.update).not.toHaveBeenCalled();
    expect(mockPrisma.auditLog.create).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ action: "TRANSACTION_ORPHELINE" }) }));

    // La reprise : même tentative encore EN_ATTENTE, l'écriture locale réussit cette fois.
    tx = txDeBase();
    tx.tentativePaiement.findUnique.mockResolvedValue({
      id_tentative: "tent-1", id_paiement: "pai-1", statut: "EN_ATTENTE", created_by: "u1",
      moyen_paiement: "ESPECE", reference: null, note: null,
      donnees_proforma: { cashRegisterId: 1, montant: 1000 },
    });
    const resultat = await finaliser("tent-1", "pai-1", resultatEnregistre);
    expect(resultat.dejaFinalisee).toBe(false);
    expect(tx.transaction.create).toHaveBeenCalledOnce();
  });

  it("REFUSEE/ANNULEE -> ne crée pas de transaction, trace un AuditLog", async () => {
    tx = txDeBase();
    tx.tentativePaiement.findUnique.mockResolvedValue({ id_tentative: "tent-1", statut: "REFUSEE", created_by: "u1" });
    await expect(finaliser("tent-1", "pai-1", resultatEnregistre)).rejects.toThrow(/administrateur/);
    expect(tx.transaction.create).not.toHaveBeenCalled();
    expect(mockPrisma.auditLog.create).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ action: "TENTATIVE_INCOHERENTE" }) }));
  });
});

describe("interpreterTentative", () => {
  it("ENREGISTREE -> deja_enregistree avec id_transaction", () => {
    expect(interpreterTentative({ statut: "ENREGISTREE", id_transaction: "t1" } as any)).toEqual({ action: "deja_enregistree", id_transaction: "t1" });
  });
  it("REFUSEE / ANNULEE -> refusee_ou_annulee avec le motif", () => {
    expect(interpreterTentative({ statut: "REFUSEE", motif: "m" } as any)).toEqual({ action: "refusee_ou_annulee", statut: "REFUSEE", motif: "m" });
    expect(interpreterTentative({ statut: "ANNULEE", motif: null } as any)).toEqual({ action: "refusee_ou_annulee", statut: "ANNULEE", motif: null });
  });
  it("EN_ATTENTE -> executer", () => {
    expect(interpreterTentative({ statut: "EN_ATTENTE" } as any)).toEqual({ action: "executer" });
  });
});
