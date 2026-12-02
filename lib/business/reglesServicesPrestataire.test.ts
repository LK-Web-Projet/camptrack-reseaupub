import { describe, it, expect } from "vitest";
import {
  erreursCompatibilite, fusionnerChamps, filtrerDonnees, couvreService,
  regrouperDonnees, repartirDonnees, reporterSaisie, saisirValeur, reponsesDifferentes, estReponseRepetee,
} from "./reglesServicesPrestataire";

const velo = { id_service: "velo", nom: "Vélos", famille: "POLYVALENT" };
const moving = { id_service: "moving", nom: "Moving Board", famille: "POLYVALENT" };
const tricycle = { id_service: "tri", nom: "Tricycle", famille: "TRICYCLE" };

describe("erreursCompatibilite", () => {
  it("accepte un service de la même famille", () => {
    expect(erreursCompatibilite(velo, [moving])).toEqual([]);
  });

  it("refuse un service d'une autre famille", () => {
    expect(erreursCompatibilite(velo, [tricycle])).toHaveLength(1);
    expect(erreursCompatibilite(tricycle, [velo])).toHaveLength(1);
  });

  it("refuse le service principal en secondaire", () => {
    expect(erreursCompatibilite(velo, [velo])[0]).toContain("déjà le service principal");
  });
});

describe("fusionnerChamps", () => {
  const champ = (cle: string, obligatoire: boolean, actif = true) =>
    ({ cle, label: cle, type_champ: "TEXTE" as const, obligatoire, actif });

  it("dédoublonne par clé et garde l'obligation la plus stricte", () => {
    const r = fusionnerChamps([[champ("age", false)], [champ("age", true), champ("sexe", false)]]);
    expect(r.map((c) => [c.cle, c.obligatoire])).toEqual([["age", true], ["sexe", false]]);
  });

  it("ignore les champs inactifs", () => {
    expect(fusionnerChamps([[champ("age", true, false)]])).toEqual([]);
  });
});

describe("même information demandée par plusieurs services", () => {
  type Type = "TEXTE" | "NOMBRE" | "LISTE_CHOIX";
  const champ = (cle: string, label: string, type_champ: Type = "TEXTE", extra: { obligatoire?: boolean; unite?: string; options?: string[] } = {}) =>
    ({ cle, label, type_champ, obligatoire: false, actif: true, ...extra });
  const velos = [champ("niv_a", "Niveaux d'étude", "LISTE_CHOIX", { options: ["CEP", "BAC"], unite: "étude" })];
  const hotesses = [champ("niv_b", "NIVEAU D'ÉTUDES", "LISTE_CHOIX", { options: ["BAC", "LICENCE"], unite: "Etudes", obligatoire: true })];
  const deux = fusionnerChamps([velos, hotesses]);

  it("n'affiche qu'un champ, obligatoire si l'un l'est, avec toutes les options", () => {
    expect(deux).toHaveLength(1);
    expect(deux[0]).toMatchObject({ cle: "niv_a", obligatoire: true, options: ["CEP", "BAC", "LICENCE"] });
    expect(deux[0].equivalents.map((c) => c.cle)).toEqual(["niv_a", "niv_b"]);
  });

  it("ne réunit ni des types ou unités de nombre différents, ni deux informations, ni deux champs d'un même service", () => {
    expect(fusionnerChamps([[champ("a", "Âge")], [champ("b", "Âge", "NOMBRE")]])).toHaveLength(2);
    expect(fusionnerChamps([[champ("a", "Âge", "NOMBRE", { unite: "ans" })], [champ("b", "Âge", "NOMBRE", { unite: "mois" })]])).toHaveLength(2);
    expect(fusionnerChamps([[champ("a", "Âge", "NOMBRE")], [champ("b", "Année de naissance", "NOMBRE")]])).toHaveLength(2);
    expect(fusionnerChamps([[champ("a", "Enfant"), champ("b", "Enfants")]])).toHaveLength(2);
    // La clé identique a priorité sur le libellé, quel que soit l'ordre des champs.
    expect(fusionnerChamps([[champ("a", "Contact")], [champ("b", "Contacts"), champ("a", "Contact")]]).map((c) => c.cle)).toEqual(["a", "b"]);
  });

  it("retrouve la réponse quelle que soit sa clé, et garde les clés inconnues pour la validation", () => {
    expect(regrouperDonnees(deux, { niv_b: "BAC", inconnu: 1 })).toEqual({ niv_a: "BAC", inconnu: 1 });
    expect(regrouperDonnees(deux, { niv_a: "", niv_b: "BAC" })).toEqual({ niv_a: "BAC" });
    expect(regrouperDonnees(deux, { niv_b: null })).toEqual({ niv_a: null });
    expect(regrouperDonnees(deux, {})).toEqual({});
  });

  it("enregistre une saisie sous chaque clé qui l'accepte, et l'effacement partout", () => {
    expect(repartirDonnees(deux, { autre: 1 }, { niv_a: "BAC" }, ["niv_a"])).toEqual({ autre: 1, niv_a: "BAC", niv_b: "BAC" });
    expect(repartirDonnees(deux, { niv_a: "CEP", niv_b: "BAC" }, { niv_a: "LICENCE" }, ["niv_a"])).toEqual({ niv_b: "LICENCE" });
    expect(repartirDonnees(deux, { niv_a: "BAC", niv_b: "BAC" }, { niv_a: null }, ["niv_a"])).toEqual({ niv_a: null, niv_b: null });
  });

  it("sans saisie, complète les clés vides mais ne remplace aucune réponse", () => {
    expect(repartirDonnees(deux, { niv_a: "BAC" }, { niv_a: "BAC" }, [])).toEqual({ niv_a: "BAC", niv_b: "BAC" });
    expect(repartirDonnees(deux, { niv_a: "BAC", niv_b: "LICENCE" }, { niv_a: "BAC" }, [])).toEqual({ niv_a: "BAC", niv_b: "LICENCE" });
  });

  it("garde la réponse en cours de saisie quand les services changent", () => {
    const [seulA, seulB] = [fusionnerChamps([velos]), fusionnerChamps([hotesses])];
    expect(reporterSaisie(seulA, seulB, { niv_a: "BAC" }).niv_b).toBe("BAC"); // principal changé
    expect(reporterSaisie(deux, seulB, { niv_a: "BAC" }).niv_b).toBe("BAC"); // service retiré
    expect(reporterSaisie(seulB, deux, { niv_a: "CEP", niv_b: "BAC" }).niv_a).toBe("BAC"); // la réponse affichée gagne
    expect(reporterSaisie(seulA, seulB, { niv_a: "CEP" }).niv_b).toBeUndefined(); // option absente de l'autre liste
    expect(saisirValeur(deux[0], "CEP")).toEqual({ niv_a: "CEP", niv_b: "" });
  });

  it("signale une réponse différente et ne répète pas une réponse identique", () => {
    expect(reponsesDifferentes(deux[0], { niv_a: "BAC", niv_b: "LICENCE" })).toEqual(["LICENCE"]);
    expect(reponsesDifferentes(deux[0], { niv_a: "BAC", niv_b: "BAC" })).toEqual([]);
    expect(estReponseRepetee(deux, { niv_a: "BAC", niv_b: "BAC" }, "niv_b")).toBe(true);
    expect(estReponseRepetee(deux, { niv_a: "BAC", niv_b: "BAC" }, "niv_a")).toBe(false);
    expect(estReponseRepetee(deux, { niv_a: "BAC", niv_b: "LICENCE" }, "niv_b")).toBe(false);
  });
});

describe("filtrerDonnees", () => {
  it("retire les clés qui ne correspondent à aucun champ", () => {
    expect(filtrerDonnees({ age: 30, ancien: "x" }, [{ cle: "age" }])).toEqual({ age: 30 });
    expect(filtrerDonnees(null, [{ cle: "age" }])).toEqual({});
  });
});

describe("couvreService", () => {
  it("couvre le principal et les secondaires", () => {
    const p = { id_service: "velo", services_secondaires: [{ id_service: "moving" }] };
    expect(couvreService(p, "velo")).toBe(true);
    expect(couvreService(p, "moving")).toBe(true);
    expect(couvreService(p, "tri")).toBe(false);
  });
});
