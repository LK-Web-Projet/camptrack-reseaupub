import { describe, it, expect } from "vitest";
import {
  champsChanges,
  champsDepuisEnvoi,
  envoiCampagneSchema,
  finSelonDuree,
  libelleDuree,
  modifiableParProforma,
  normaliserTexte,
  periodeEnvoi,
} from "./campagnesProformaRegles";

const envoiDeBase = {
  cle: "proforma-1:service-1:1",
  proforma: { id: "pf-1", numero: "PRO-2027-001" },
  client: { id: "cl-1", nom: "SOBEBRA" },
  id_service: "srv-1",
  nom_campagne: "Campagne Rentrée (Tricycle publicitaire)",
  quantite_service: 10,
  nbr_prestataire: 10,
  type_campagne: "MASSE",
  duree: { valeur: 1, unite: "MOIS" },
};

describe("finSelonDuree", () => {
  const debut = new Date("2027-01-10T08:00:00+01:00");

  it("1 mois : même jour, même heure le mois suivant (heure du Bénin)", () => {
    expect(finSelonDuree(debut, 1, "MOIS")?.toISOString()).toBe(new Date("2027-02-10T08:00:00+01:00").toISOString());
  });

  it("3 mois passe l'année si besoin", () => {
    const d = new Date("2027-11-15T09:30:00+01:00");
    expect(finSelonDuree(d, 3, "MOIS")?.toISOString()).toBe(new Date("2028-02-15T09:30:00+01:00").toISOString());
  });

  it("31 janvier + 1 mois → dernier jour de février", () => {
    const d = new Date("2027-01-31T08:00:00+01:00");
    expect(finSelonDuree(d, 1, "MOIS")?.toISOString()).toBe(new Date("2027-02-28T08:00:00+01:00").toISOString());
  });

  it("un début à 00:30 au Bénin (veille en UTC) garde le bon jour", () => {
    const d = new Date("2027-03-01T00:30:00+01:00");
    expect(finSelonDuree(d, 1, "MOIS")?.toISOString()).toBe(new Date("2027-04-01T00:30:00+01:00").toISOString());
  });

  it("2 semaines = 14 jours de calendrier", () => {
    expect(finSelonDuree(debut, 2, "SEMAINE")?.toISOString()).toBe(new Date("2027-01-24T08:00:00+01:00").toISOString());
  });

  it("en jours (déploiement non successif) ou sans durée : pas de fin calculée", () => {
    expect(finSelonDuree(debut, 5, "JOUR")).toBeNull();
    expect(finSelonDuree(debut, null, "MOIS")).toBeNull();
    expect(finSelonDuree(debut, 2, null)).toBeNull();
  });
});

describe("libelleDuree", () => {
  it("accorde au pluriel", () => {
    expect(libelleDuree(1, "JOUR")).toBe("1 jour");
    expect(libelleDuree(5, "JOUR")).toBe("5 jours");
    expect(libelleDuree(2, "SEMAINE")).toBe("2 semaines");
    expect(libelleDuree(3, "MOIS")).toBe("3 mois");
    expect(libelleDuree(null, "MOIS")).toBe("");
  });
});

describe("periodeEnvoi", () => {
  const debut = new Date("2027-01-10T08:00:00+01:00");

  it("sans date de début : à planifier", () => {
    expect(periodeEnvoi({ date_debut: null, date_fin: null, duree: { valeur: 1, unite: "MOIS" } })).toBeNull();
  });

  it("début + durée en mois : fin déduite", () => {
    const p = periodeEnvoi({ date_debut: debut, date_fin: null, duree: { valeur: 1, unite: "MOIS" } });
    expect(p?.fin.toISOString()).toBe(new Date("2027-02-10T08:00:00+01:00").toISOString());
  });

  it("durée en jours sans fin : à planifier ; avec une fin : datée", () => {
    expect(periodeEnvoi({ date_debut: debut, date_fin: null, duree: { valeur: 5, unite: "JOUR" } })).toBeNull();
    const fin = new Date("2027-01-31T18:00:00+01:00");
    expect(periodeEnvoi({ date_debut: debut, date_fin: fin, duree: { valeur: 5, unite: "JOUR" } })?.fin).toBe(fin);
  });
});

describe("envoiCampagneSchema", () => {
  it("accepte un envoi sans date", () => {
    const r = envoiCampagneSchema.safeParse(envoiDeBase);
    expect(r.success).toBe(true);
    if (r.success) {
      expect(r.data.date_debut).toBeNull();
      expect(r.data.client.email).toBeNull();
    }
  });

  it("exige le type (masse ou proximité)", () => {
    const { type_campagne: _, ...sansType } = envoiDeBase;
    expect(envoiCampagneSchema.safeParse(sansType).success).toBe(false);
  });

  it("refuse une fin avant le début", () => {
    const r = envoiCampagneSchema.safeParse({ ...envoiDeBase, date_debut: "2027-01-10T08:00:00+01:00", date_fin: "2027-01-09T08:00:00+01:00" });
    expect(r.success).toBe(false);
  });

  it("refuse une clé trop courte", () => {
    expect(envoiCampagneSchema.safeParse({ ...envoiDeBase, cle: "abc" }).success).toBe(false);
  });
});

describe("champsChanges / modifiableParProforma", () => {
  it("ne signale que ce qui change", () => {
    const envoi = envoiCampagneSchema.parse(envoiDeBase);
    const actuel = champsDepuisEnvoi(envoi);
    expect(champsChanges(actuel, champsDepuisEnvoi(envoi))).toEqual([]);
    const voulu = champsDepuisEnvoi(envoiCampagneSchema.parse({ ...envoiDeBase, quantite_service: 12 }));
    expect(champsChanges(actuel, voulu)).toEqual(["quantite_service"]);
  });

  it("seule une campagne « Planifiée » suit encore la proforma", () => {
    expect(modifiableParProforma("PLANIFIEE")).toBe(true);
    expect(modifiableParProforma("EN_COURS")).toBe(false);
    expect(modifiableParProforma("TERMINEE")).toBe(false);
    expect(modifiableParProforma("ANNULEE")).toBe(false);
  });
});

describe("normaliserTexte", () => {
  it("ignore accents, majuscules et espaces en trop", () => {
    expect(normaliserTexte("  Société  Béninoise ")).toBe("societe beninoise");
  });
});
