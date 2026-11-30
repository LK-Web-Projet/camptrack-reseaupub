import { describe, it, expect } from "vitest";
import { champsACompleter, type ChampDynamiqueLike } from "./champsDynamiquesSchemas";
import { buildDonneesPayload } from "@/lib/prestataires/donneesPayload";
import type { ServiceChampPrestataire } from "@/components/services/ServiceChampPrestataireFormModal";

const champ = (cle: string, label: string, extra: Partial<ChampDynamiqueLike> = {}): ChampDynamiqueLike =>
  ({ cle, label, type_champ: "TEXTE", obligatoire: true, actif: true, ...extra });

describe("champsACompleter", () => {
  it("ne renvoie que les champs obligatoires absents", () => {
    const champs = [champ("date", "Date"), champ("lieu", "Lieu"), champ("note", "Note", { obligatoire: false })];
    expect(champsACompleter(champs, { date: "01/01/2000" }).map((c) => c.champ.cle)).toEqual(["lieu"]);
    expect(champsACompleter(champs, { date: "01/01/2000", lieu: "Cotonou" })).toEqual([]);
  });

  it("renvoie un champ à null ou dont la valeur n'est plus dans la liste", () => {
    const niveau = champ("niveau", "Niveau", { type_champ: "LISTE_CHOIX", options: ["BAC"] });
    expect(champsACompleter([niveau], { niveau: "CEP" })).toHaveLength(1);
    expect(champsACompleter([niveau], { niveau: null })).toHaveLength(1);
    expect(champsACompleter([niveau], { niveau: "BAC" })).toEqual([]);
  });

  it("propose la valeur saisie sous une autre clé de même libellé et de même type", () => {
    const champs = [champ("date_de_naissance", "Date de naissance"), champ("date_naiss", "DATE DE NAISSANCE ")];
    const [manquant] = champsACompleter(champs, { date_de_naissance: "01/01/2000" });
    expect(manquant.champ.cle).toBe("date_naiss");
    expect(manquant.valeur_proposee).toBe("01/01/2000");
  });

  it("reconnaît le même libellé au singulier et au pluriel", () => {
    const liste = { type_champ: "LISTE_CHOIX" as const, options: ["BEPC", "BAC"] };
    const champs = [champ("niveaux_d_etude", "Niveaux d'étude", { ...liste, obligatoire: false }), champ("niveau_etudes", "Niveau d'études", liste)];
    expect(champsACompleter(champs, { niveaux_d_etude: "BAC" })[0]).toMatchObject({ champ: { cle: "niveau_etudes" }, valeur_proposee: "BAC" });
  });

  it("ne propose pas une valeur d'un autre type ou invalide pour le champ visé", () => {
    const texte = champ("niveau_a", "Niveau");
    expect(champsACompleter([texte, champ("niveau_b", "Niveau", { type_champ: "NOMBRE" })], { niveau_a: "3" })[0].valeur_proposee).toBeNull();
    const listeA = champ("a", "Niveau", { type_champ: "LISTE_CHOIX", options: ["CEP"] });
    const listeB = champ("b", "Niveau", { type_champ: "LISTE_CHOIX", options: ["BAC"] });
    expect(champsACompleter([listeA, listeB], { a: "CEP" })[0].valeur_proposee).toBeNull();
  });
});

describe("buildDonneesPayload", () => {
  const champs = [
    champ("age", "Âge", { type_champ: "NOMBRE", obligatoire: false }),
    champ("lieu", "Lieu"),
  ] as unknown as ServiceChampPrestataire[];

  it("ne transforme pas un nombre effacé (null) en 0", () => {
    expect(buildDonneesPayload(champs, { age: null, lieu: "Cotonou" }, { effacerVides: true })).toEqual({ lieu: "Cotonou" });
  });

  it("n'efface que les champs facultatifs explicitement vidés, et seulement en modification", () => {
    expect(buildDonneesPayload(champs, { age: "", lieu: "" })).toEqual({});
    expect(buildDonneesPayload(champs, { age: "", lieu: "" }, { effacerVides: true })).toEqual({ age: null });
    expect(buildDonneesPayload(champs, {}, { effacerVides: true })).toEqual({});
  });
});
