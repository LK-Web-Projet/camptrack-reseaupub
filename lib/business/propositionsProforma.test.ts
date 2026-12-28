import { describe, it, expect, vi } from "vitest";
import { cleCoherente, marquerPropositionsExistantes, type PropositionProforma } from "./propositionsProforma";

const proposition = (cle: string, service = "tri"): PropositionProforma => ({
  cle,
  service: { id: service, nom: "Tricycle" },
  nomCampagne: "Lancement (Tricycle)",
  duree: { valeur: 1, unite: "MOIS" },
  quantite: 10,
  nbPrestataires: 10,
  typeCampagne: "MASSE",
  dateDebut: null,
  dateFin: null,
});

describe("Campagnes proposées par Proforma à la création d'une campagne", () => {
  it("la clé doit correspondre à la proforma et au service choisis", () => {
    expect(cleCoherente("pf1:tri:1-MOIS", "pf1", "tri")).toBe(true);
    expect(cleCoherente("pf1:tri:sans-duree", "pf1", "tri")).toBe(true);
    expect(cleCoherente("pf1:tri:1-MOIS", "pf1", "fly")).toBe(false);
    expect(cleCoherente("pf2:tri:1-MOIS", "pf1", "tri")).toBe(false);
    expect(cleCoherente("pf1:trieur:1-MOIS", "pf1", "tri")).toBe(false);
    expect(cleCoherente(null, "pf1", "tri")).toBe(false);
    expect(cleCoherente("", "pf1", "tri")).toBe(false);
  });

  it("marque les campagnes déjà créées ou à planifier", async () => {
    const db = {
      campagne: { findMany: vi.fn(async () => [{ cle_integration: "pf1:tri:1-MOIS", numero_campagne: "CAMP-2027-001" }]) },
      campagneAPlanifier: { findMany: vi.fn(async () => [{ cle_integration: "pf1:tri:2-SEMAINE" }]) },
    };
    const [p1, p2] = await marquerPropositionsExistantes(db as never, [
      { id: "pf1", campagnesProposees: [proposition("pf1:tri:1-MOIS"), proposition("pf1:tri:2-SEMAINE"), proposition("pf1:fly:sans-duree", "fly")] },
      { id: "pf2" },
    ]);
    const marques = (p1.campagnesProposees as PropositionProforma[]).map((c) => c.existante);
    expect(marques).toEqual([{ type: "CAMPAGNE", numero: "CAMP-2027-001" }, { type: "A_PLANIFIER" }, null]);
    expect(p2).toEqual({ id: "pf2" });
    expect(db.campagne.findMany).toHaveBeenCalledTimes(1);
  });

  it("sans campagne proposée (ancienne version de Proforma) : aucune requête", async () => {
    const db = { campagne: { findMany: vi.fn() }, campagneAPlanifier: { findMany: vi.fn() } };
    const liste = [{ id: "pf1" }];
    expect(await marquerPropositionsExistantes(db as never, liste)).toBe(liste);
    expect(db.campagne.findMany).not.toHaveBeenCalled();
  });
});
