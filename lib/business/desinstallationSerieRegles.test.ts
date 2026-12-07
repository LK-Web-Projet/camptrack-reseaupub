import { describe, it, expect } from "vitest";
import { planDesinstallationSerie, type AffectationSerie } from "./desinstallationSerieRegles";

const maintenant = new Date("2026-12-07T12:00:00Z");

const aff = (id: string, fin: string, extra: Partial<AffectationSerie> = {}): AffectationSerie => ({
  id_campagne: id,
  nom_campagne: `Campagne ${id}`,
  status_campagne: "TERMINEE",
  date_debut: new Date(new Date(fin).getTime() - 7 * 86400000),
  date_fin: new Date(fin),
  status_affectation: "ACTIF",
  date_desinstallation: null,
  ...extra,
});

describe("planDesinstallationSerie", () => {
  it("garde les campagnes terminées, triées par date de fin, paiement sur la dernière", () => {
    const plan = planDesinstallationSerie(
      [aff("R2", "2026-11-20"), aff("M", "2026-10-01"), aff("R1", "2026-11-01")],
      maintenant
    );
    expect(plan.aDesinstaller.map((a) => a.id_campagne)).toEqual(["M", "R1", "R2"]);
    expect(plan.id_campagne_paiement).toBe("R2");
    expect(plan.ignorees).toEqual([]);
  });

  it("date de fin passée suffit même si le statut n'est pas encore TERMINEE", () => {
    const plan = planDesinstallationSerie([aff("M", "2026-12-01", { status_campagne: "EN_COURS" })], maintenant);
    expect(plan.aDesinstaller).toHaveLength(1);
  });

  it("écarte en cours, annulées et déjà désinstallées, avec la raison", () => {
    const plan = planDesinstallationSerie(
      [
        aff("M", "2026-10-01"),
        aff("FAIT", "2026-10-15", { date_desinstallation: new Date("2026-10-16") }),
        aff("ANN", "2026-11-01", { status_campagne: "ANNULEE" }),
        aff("AFF_ANN", "2026-11-05", { status_affectation: "ANNULE" }),
        aff("ENCOURS", "2026-12-20", { status_campagne: "EN_COURS" }),
      ],
      maintenant
    );
    expect(plan.aDesinstaller.map((a) => a.id_campagne)).toEqual(["M"]);
    expect(plan.id_campagne_paiement).toBe("M"); // le renouvellement en cours ne porte pas le paiement
    expect(Object.fromEntries(plan.ignorees.map((i) => [i.affectation.id_campagne, i.raison]))).toEqual({
      FAIT: "DEJA_DESINSTALLEE",
      ANN: "CAMPAGNE_ANNULEE",
      AFF_ANN: "AFFECTATION_ANNULEE",
      ENCOURS: "CAMPAGNE_EN_COURS",
    });
  });

  it("rien à faire : pas de campagne de paiement", () => {
    const plan = planDesinstallationSerie([aff("ENCOURS", "2026-12-20", { status_campagne: "EN_COURS" })], maintenant);
    expect(plan.aDesinstaller).toEqual([]);
    expect(plan.id_campagne_paiement).toBeNull();
  });
});
