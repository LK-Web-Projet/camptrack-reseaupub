import { describe, it, expect } from "vitest";
import { erreurSelection } from "./captureTraitement";

const photo = (id: string, campagne = "c1", statut = "EN_ATTENTE") => ({ id_capture: id, id_campagne: campagne, statut });

describe("traitement des photos capturées : sélection", () => {
  it("accepte plusieurs photos d'une même campagne pour une photo terrain", () => {
    expect(erreurSelection(["a", "b"], [photo("a"), photo("b", "c1", "A_VERIFIER")], "PHOTO_TERRAIN")).toBeNull();
  });

  it("refuse une sélection vide, une photo introuvable ou déjà traitée", () => {
    expect(erreurSelection([], [], "REJETER")).toMatch(/Aucune/);
    expect(erreurSelection(["a", "x"], [photo("a")], "REJETER")).toMatch(/introuvables/);
    expect(erreurSelection(["a"], [photo("a", "c1", "TRAITEE")], "REJETER")).toMatch(/déjà été traitées/);
  });

  it("refuse de mélanger deux campagnes dans une même saisie", () => {
    expect(erreurSelection(["a", "b"], [photo("a"), photo("b", "c2")], "PHOTO_TERRAIN")).toMatch(/même campagne/);
  });

  it("autorise le rejet de photos de campagnes différentes", () => {
    expect(erreurSelection(["a", "b"], [photo("a"), photo("b", "c2")], "REJETER")).toBeNull();
    expect(erreurSelection(["a", "b"], [photo("a"), photo("b", "c2")], "DEJA_SAISIE")).toBeNull();
  });

  it("traite une affiche de prestataire photo par photo", () => {
    expect(erreurSelection(["a", "b"], [photo("a"), photo("b")], "AFFICHE_PRESTATAIRE")).toMatch(/une seule photo/);
    expect(erreurSelection(["a"], [photo("a")], "AFFICHE_PRESTATAIRE")).toBeNull();
  });
});
