// @vitest-environment node
import { describe, it, expect, vi, beforeEach } from "vitest";
import { prisma } from "@/lib/prisma";
import {
  annulerCampagneProforma,
  joindreCampagneAProforma,
  planifierCampagne,
  recevoirCampagneProforma,
  trouverOuCreerClientProforma,
} from "./campagnesProforma";
import { envoiCampagneSchema, LIEU_A_DEFINIR_ID } from "./campagnesProformaRegles";
import { appliquerAnnulationCampagne } from "@/lib/business/annulationCampagne";

vi.mock("@/lib/prisma", () => {
  const modele = () => ({
    findUnique: vi.fn(),
    findFirst: vi.fn(),
    findMany: vi.fn(),
    create: vi.fn(),
    createMany: vi.fn(),
    update: vi.fn(),
    delete: vi.fn(),
    deleteMany: vi.fn(),
  });
  const p: Record<string, unknown> = {
    campagne: modele(),
    campagneAPlanifier: modele(),
    client: modele(),
    service: modele(),
    lieu: modele(),
    user: modele(),
    notification: modele(),
  };
  p.$transaction = vi.fn((fn: (tx: unknown) => unknown) => fn(p));
  return { prisma: p };
});

vi.mock("@/lib/business/numeroCampagne", () => ({
  genererNumeroMere: vi.fn(async () => "RP-CAMP-2027-0001"),
  creerAvecNumeroUnique: vi.fn((tenter: () => unknown) => tenter()),
}));
vi.mock("@/lib/business/annulationCampagne", () => ({ appliquerAnnulationCampagne: vi.fn(async () => ({})) }));
vi.mock("@/lib/business/paiementSuperviseur", () => ({
  recalculerPaiementsSuperviseur: vi.fn(async () => undefined),
  actualiserCumulSuperviseur: vi.fn(async () => undefined),
}));
vi.mock("@/lib/business/responsablesCampagnes", () => ({
  idsResponsablesCampagnes: vi.fn(async () => ["resp-1", "resp-2"]),
  destinatairesCampagne: vi.fn(async (c: { id_superviseur: string | null; id_gestionnaire: string | null }, r: () => Promise<string[]>) =>
    c.id_superviseur || c.id_gestionnaire ? [c.id_superviseur || c.id_gestionnaire] : r()
  ),
}));

const p = prisma as unknown as Record<string, Record<string, ReturnType<typeof vi.fn>>>;

const envoi = (extra: Record<string, unknown> = {}) =>
  envoiCampagneSchema.parse({
    cle: "pf-1:srv-1:1-MOIS",
    proforma: { id: "pf-1", numero: "PRO-2027-001" },
    client: { id: "cl-pf-1", nom: "SOBEBRA", email: "Contact@Sobebra.bj" },
    id_service: "srv-1",
    nom_campagne: "Campagne Rentrée (Tricycle publicitaire)",
    quantite_service: 10,
    nbr_prestataire: 10,
    type_campagne: "MASSE",
    duree: { valeur: 1, unite: "MOIS" },
    ...extra,
  });

const campagneCreee = {
  id_campagne: "camp-1",
  numero_campagne: "RP-CAMP-2027-0001",
  nom_campagne: "Campagne Rentrée (Tricycle publicitaire)",
  status: "PLANIFIEE",
  date_debut: new Date("2027-01-10T07:00:00Z"),
  date_fin: new Date("2027-02-10T07:00:00Z"),
};

beforeEach(() => {
  vi.clearAllMocks();
  p.service.findUnique.mockResolvedValue({ nom: "Tricycle publicitaire" });
  // Client déjà relié à Proforma, même nom.
  p.client.findUnique.mockResolvedValue({ id_client: "cl-ct-1", entreprise: "SOBEBRA" });
  p.campagne.findUnique.mockResolvedValue(null);
  p.campagneAPlanifier.findUnique.mockResolvedValue(null);
  p.notification.createMany.mockResolvedValue({ count: 1 });
});

describe("recevoirCampagneProforma", () => {
  it("sans date : met la campagne « à planifier » et prévient les responsables", async () => {
    p.campagneAPlanifier.create.mockResolvedValue({ id_a_planifier: "ap-1" });

    const r = await recevoirCampagneProforma(envoi());

    expect(r).toEqual({ resultat: "A_PLANIFIER", a_planifier: { id: "ap-1" } });
    expect(p.campagneAPlanifier.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ cle_integration: "pf-1:srv-1:1-MOIS", id_client: "cl-ct-1", duree_prevue: 1, unite_duree: "MOIS", type_campagne: "MASSE" }),
      })
    );
    expect(p.campagne.create).not.toHaveBeenCalled();
    const notif = p.notification.createMany.mock.calls[0][0].data;
    expect(notif.map((n: { user_id: string }) => n.user_id)).toEqual(["resp-1", "resp-2"]);
    expect(notif[0].type).toBe("CAMPAGNE_A_PLANIFIER");
  });

  it("avec une date de début et une durée en mois : crée la campagne, lieu « À définir », sans gestionnaire", async () => {
    p.campagne.create.mockResolvedValue(campagneCreee);

    const r = await recevoirCampagneProforma(envoi({ date_debut: "2027-01-10T08:00:00+01:00" }));

    expect(r.resultat).toBe("CREEE");
    const data = p.campagne.create.mock.calls[0][0].data;
    expect(data).toMatchObject({ id_lieu: LIEU_A_DEFINIR_ID, id_gestionnaire: null, id_proforma: "pf-1", cle_integration: "pf-1:srv-1:1-MOIS", numero_campagne: "RP-CAMP-2027-0001" });
    expect(data.date_fin.toISOString()).toBe(new Date("2027-02-10T08:00:00+01:00").toISOString());
  });

  it("durée en jours sans fin : reste à planifier même avec une date de début", async () => {
    p.campagneAPlanifier.create.mockResolvedValue({ id_a_planifier: "ap-2" });
    const r = await recevoirCampagneProforma(envoi({ duree: { valeur: 5, unite: "JOUR" }, date_debut: "2027-01-10T08:00:00+01:00" }));
    expect(r.resultat).toBe("A_PLANIFIER");
  });

  it("même clé reçue deux fois, rien de changé : renvoie la campagne existante sans en créer", async () => {
    p.campagne.findUnique.mockResolvedValue({
      ...campagneCreee,
      quantite_service: 10,
      nbr_prestataire: 10,
      type_campagne: "MASSE",
      duree_prevue: 1,
      unite_duree: "MOIS",
      id_client: "cl-ct-1",
      id_superviseur: null,
      id_gestionnaire: null,
    });

    const r = await recevoirCampagneProforma(envoi());

    expect(r.resultat).toBe("INCHANGEE");
    expect(p.campagne.create).not.toHaveBeenCalled();
    expect(p.campagne.update).not.toHaveBeenCalled();
  });

  it("campagne encore « Planifiée » : la quantité suit la proforma, jamais les dates", async () => {
    p.campagne.findUnique.mockResolvedValue({
      ...campagneCreee,
      quantite_service: 10,
      nbr_prestataire: 10,
      type_campagne: "MASSE",
      duree_prevue: 1,
      unite_duree: "MOIS",
      id_client: "cl-ct-1",
      id_superviseur: null,
      id_gestionnaire: null,
    });
    p.campagne.update.mockResolvedValue(campagneCreee);

    const r = await recevoirCampagneProforma(envoi({ quantite_service: 12, date_debut: "2027-03-01T08:00:00+01:00" }));

    expect(r.resultat).toBe("MISE_A_JOUR");
    const data = p.campagne.update.mock.calls[0][0].data;
    expect(data.quantite_service).toBe(12);
    expect(data).not.toHaveProperty("date_debut");
    expect(data).not.toHaveProperty("id_lieu");
    expect(data).not.toHaveProperty("id_gestionnaire");
  });

  it("campagne déjà en cours : rien ne change, le superviseur est prévenu", async () => {
    p.campagne.findUnique.mockResolvedValue({
      ...campagneCreee,
      status: "EN_COURS",
      quantite_service: 10,
      nbr_prestataire: 10,
      type_campagne: "MASSE",
      duree_prevue: 1,
      unite_duree: "MOIS",
      id_client: "cl-ct-1",
      id_superviseur: "sup-1",
      id_gestionnaire: null,
    });

    const r = await recevoirCampagneProforma(envoi({ quantite_service: 12 }));

    expect(r.resultat).toBe("NON_APPLIQUEE");
    expect(p.campagne.update).not.toHaveBeenCalled();
    const notif = p.notification.createMany.mock.calls[0][0].data;
    expect(notif).toHaveLength(1);
    expect(notif[0]).toMatchObject({ user_id: "sup-1", type: "CAMPAGNE_PROFORMA_MODIFIEE" });
  });

  it("à planifier puis renvoyée avec une date : la ligne est remplacée par la vraie campagne", async () => {
    p.campagneAPlanifier.findUnique.mockResolvedValue({ id_a_planifier: "ap-1" });
    p.campagne.create.mockResolvedValue(campagneCreee);

    const r = await recevoirCampagneProforma(envoi({ date_debut: "2027-01-10T08:00:00+01:00" }));

    expect(r.resultat).toBe("CREEE");
    expect(p.campagneAPlanifier.delete).toHaveBeenCalledWith({ where: { id_a_planifier: "ap-1" } });
  });

  it("service inconnu : refus clair", async () => {
    p.service.findUnique.mockResolvedValue(null);
    await expect(recevoirCampagneProforma(envoi())).rejects.toThrow(/Service inconnu/);
  });
});

describe("trouverOuCreerClientProforma", () => {
  const client = { id: "cl-pf-9", nom: "Société Béninoise", email: "info@sb.bj", telephone: "+229 01 00 00 00", adresse: null };

  it("relie une fiche non reliée qui a le même e-mail", async () => {
    p.client.findUnique.mockResolvedValue(null);
    p.client.findFirst.mockResolvedValueOnce({ id_client: "cl-ancien" });

    const id = await trouverOuCreerClientProforma(prisma as never, client);

    expect(id).toBe("cl-ancien");
    expect(p.client.update).toHaveBeenCalledWith({ where: { id_client: "cl-ancien" }, data: { id_client_proforma: "cl-pf-9", entreprise: "Société Béninoise" } });
  });

  it("relie une fiche au même nom (sans accents ni majuscules) s'il n'y en a qu'une", async () => {
    p.client.findUnique.mockResolvedValue(null);
    p.client.findFirst.mockResolvedValueOnce(null);
    p.client.findMany.mockResolvedValue([{ id_client: "cl-nom", entreprise: "SOCIETE BENINOISE" }, { id_client: "autre", entreprise: "MTN" }]);

    expect(await trouverOuCreerClientProforma(prisma as never, client)).toBe("cl-nom");
  });

  it("crée une fiche sinon, sans reprendre un e-mail déjà pris", async () => {
    p.client.findUnique.mockResolvedValue(null);
    p.client.findFirst.mockResolvedValueOnce(null).mockResolvedValueOnce({ id_client: "a-deja-cet-email" });
    p.client.findMany.mockResolvedValue([]);
    p.client.create.mockResolvedValue({ id_client: "cl-nouveau" });

    expect(await trouverOuCreerClientProforma(prisma as never, client)).toBe("cl-nouveau");
    expect(p.client.create.mock.calls[0][0].data).toMatchObject({ entreprise: "Société Béninoise", mail: null, type_client: "EXTERNE", id_client_proforma: "cl-pf-9" });
  });
});

describe("annulerCampagneProforma", () => {
  it("retire une campagne encore à planifier", async () => {
    p.campagneAPlanifier.findUnique.mockResolvedValue({ id_a_planifier: "ap-1" });
    expect(await annulerCampagneProforma("pf-1:srv-1:1-MOIS")).toEqual({ resultat: "RETIREE" });
  });

  it("annule une campagne « Planifiée » sans prestataire", async () => {
    p.campagne.findUnique.mockResolvedValue({ id_campagne: "camp-1", nom_campagne: "X", status: "PLANIFIEE", id_superviseur: null, id_gestionnaire: null, _count: { affectations: 0 } });
    expect(await annulerCampagneProforma("cle-assez-longue")).toEqual({ resultat: "ANNULEE" });
    expect(appliquerAnnulationCampagne).toHaveBeenCalledWith(expect.anything(), "camp-1", "X");
    expect(p.campagne.update).toHaveBeenCalledWith({ where: { id_campagne: "camp-1" }, data: { status: "ANNULEE" } });
  });

  it("n'annule pas une campagne qui a des prestataires : prévient seulement", async () => {
    p.campagne.findUnique.mockResolvedValue({ id_campagne: "camp-1", nom_campagne: "X", status: "PLANIFIEE", id_superviseur: null, id_gestionnaire: "g-1", _count: { affectations: 3 } });
    const r = await annulerCampagneProforma("cle-assez-longue");
    expect(r.resultat).toBe("NON_APPLIQUEE");
    expect(p.campagne.update).not.toHaveBeenCalled();
    expect(p.notification.createMany.mock.calls[0][0].data[0].user_id).toBe("g-1");
  });

  it("clé inconnue : sans erreur", async () => {
    expect(await annulerCampagneProforma("cle-inconnue")).toEqual({ resultat: "INTROUVABLE" });
  });
});

describe("planifierCampagne", () => {
  const ligne = {
    id_a_planifier: "ap-1",
    cle_integration: "pf-1:srv-1:1-JOUR",
    id_proforma: "pf-1",
    id_client: "cl-ct-1",
    id_service: "srv-1",
    nom_campagne: "Flyers (Distribution)",
    quantite_service: 1000,
    nbr_prestataire: 2,
    type_campagne: "PROXIMITE",
    duree_prevue: 5,
    unite_duree: "JOUR",
  };

  it("durée en jours : la date de fin est exigée", async () => {
    p.campagneAPlanifier.findUnique.mockResolvedValue(ligne);
    await expect(planifierCampagne("ap-1", { date_debut: new Date("2027-01-10T07:00:00Z") })).rejects.toThrow(/date de fin/);
  });

  it("crée la campagne avec le lieu et le gestionnaire choisis, et retire la ligne", async () => {
    p.campagneAPlanifier.findUnique.mockResolvedValue(ligne);
    p.lieu.findUnique.mockResolvedValue({ id_lieu: "lieu-1" });
    p.user.findUnique.mockResolvedValue({ is_active: true });
    p.campagne.create.mockResolvedValue(campagneCreee);

    const r = await planifierCampagne("ap-1", {
      date_debut: new Date("2027-01-10T07:00:00Z"),
      date_fin: new Date("2027-01-31T17:00:00Z"),
      id_lieu: "lieu-1",
      id_gestionnaire: "g-1",
    });

    expect(r.numero).toBe("RP-CAMP-2027-0001");
    expect(p.campagneAPlanifier.delete).toHaveBeenCalledWith({ where: { id_a_planifier: "ap-1" } });
    expect(p.campagne.create.mock.calls[0][0].data).toMatchObject({ id_lieu: "lieu-1", id_gestionnaire: "g-1", nbr_prestataire: 2, duree_prevue: 5, unite_duree: "JOUR", cle_integration: "pf-1:srv-1:1-JOUR" });
  });
});

describe("joindreCampagneAProforma", () => {
  it("relie la campagne et sa fiche client non reliée", async () => {
    p.campagne.findUnique.mockResolvedValue({ id_proforma: null, status: "EN_COURS", client: { id_client: "cl-ct-1", id_client_proforma: null } });
    p.client.findUnique.mockResolvedValue(null);
    p.campagne.update.mockResolvedValue(campagneCreee);

    const r = await joindreCampagneAProforma("camp-1", { id_proforma: "pf-2", client: { id: "cl-pf-1", nom: "SOBEBRA", email: null, telephone: null, adresse: null } });

    expect(r.id_proforma_precedente).toBeNull();
    expect(p.client.update).toHaveBeenCalledWith({ where: { id_client: "cl-ct-1" }, data: { id_client_proforma: "cl-pf-1" } });
    expect(p.campagne.update).toHaveBeenCalledWith(expect.objectContaining({ data: { id_proforma: "pf-2" } }));
  });

  it("refuse une campagne annulée", async () => {
    p.campagne.findUnique.mockResolvedValue({ id_proforma: null, status: "ANNULEE", client: { id_client: "c", id_client_proforma: null } });
    await expect(joindreCampagneAProforma("camp-1", { id_proforma: "pf-2" })).rejects.toThrow(/annulée/);
  });
});
