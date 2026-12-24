import { describe, it, expect, vi } from "vitest";
import type { Prisma } from "@prisma/client";
import { rangerPhotoTerrain, trouverLieu } from "./rangementPhotoTerrain";
import { lirePropositionPhotoTerrain } from "./captureTraitement";

type LieuTest = { id_lieu: string; nom: string; ville: string; latitude: number | null };

/** Fausse transaction : seulement les appels faits par le rangement. */
function fausseBase(lieux: LieuTest[], existante: object | null = null) {
  const appels = {
    creerLieu: vi.fn(async ({ data }: { data: { nom: string; ville: string } }) => ({ id_lieu: "nouveau", latitude: null, ...data })),
    majLieu: vi.fn(async () => ({})),
    creerSaisie: vi.fn(async () => ({ id_saisie: "s-nouvelle" })),
    majSaisie: vi.fn(async () => ({})),
  };
  const tx = {
    lieu: {
      findMany: async () => lieux,
      findUnique: async ({ where }: { where: { id_lieu: string } }) => lieux.find((l) => l.id_lieu === where.id_lieu) ?? null,
      create: appels.creerLieu,
      update: appels.majLieu,
    },
    photoTerrain: { findFirst: async () => existante, create: appels.creerSaisie, update: appels.majSaisie },
  } as unknown as Prisma.TransactionClient;
  return { tx, ...appels };
}

const etoile: LieuTest = { id_lieu: "l1", nom: "Carrefour Étoile", ville: "Cotonou", latitude: null };
const photo = (url: string) => ({ url, latitude: 6.37, longitude: 2.39, precision_gps: 10 });
const base = {
  id_campagne: "c1",
  id_auteur: "u1",
  captures: [photo("a.jpg"), photo("b.jpg")],
  date_prise: new Date("2026-12-14T09:00:00Z"),
};

describe("rangement d'une série en photo terrain", () => {
  it("retrouve un lieu par son nom, sans casse ni accents", async () => {
    const { tx } = fausseBase([etoile]);
    expect((await trouverLieu(tx, { nom: "carrefour etoile", ville: "Cotonou" }))?.id_lieu).toBe("l1");
  });

  it("respecte la ville corrigée par le bureau, mais pas la ville par défaut du téléphone", async () => {
    const { tx } = fausseBase([etoile]);
    expect(await trouverLieu(tx, { nom: "Carrefour Étoile", ville: "Parakou", villeConfirmee: true })).toBeNull();
    expect((await trouverLieu(tx, { nom: "Carrefour Étoile", ville: "Parakou" }))?.id_lieu).toBe("l1");
    expect((await trouverLieu(tx, { nom: "Carrefour Étoile", ville: "", villeConfirmee: true }))?.id_lieu).toBe("l1");
  });

  it("crée la saisie et apprend la position du lieu la première fois", async () => {
    const { tx, majLieu, creerSaisie, creerLieu } = fausseBase([etoile]);
    const r = await rangerPhotoTerrain(tx, { ...base, lieu: { nom: "Carrefour Étoile", ville: "Cotonou" }, typologie: "Boutique" });
    expect(r).toMatchObject({ id_saisie: "s-nouvelle", ajoutee_a_saisie_existante: false, lieu_appris: true, nb_photos: 2 });
    expect(creerLieu).not.toHaveBeenCalled();
    expect(majLieu).toHaveBeenCalledOnce();
    expect(creerSaisie).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ id_lieu: "l1", typologie: "Boutique", urls: ["a.jpg", "b.jpg"], date_prise: base.date_prise }),
      })
    );
  });

  it("ne déplace jamais un lieu déjà placé, et crée un lieu inconnu", async () => {
    const place = fausseBase([{ ...etoile, latitude: 6.4 }]);
    await rangerPhotoTerrain(place.tx, { ...base, lieu: { id_lieu: "l1" } });
    expect(place.majLieu).not.toHaveBeenCalled();

    const inconnu = fausseBase([]);
    const r = await rangerPhotoTerrain(inconnu.tx, { ...base, lieu: { nom: "Place Bulgarie", ville: "" } });
    expect(inconnu.creerLieu).toHaveBeenCalledOnce();
    expect(r.lieu).toMatchObject({ id_lieu: "nouveau", ville: "Cotonou" });
  });

  it("complète la saisie du jour sans écraser son objet", async () => {
    const { tx, majSaisie, creerSaisie } = fausseBase([etoile], {
      id_saisie: "s1",
      urls: ["ancienne.jpg"],
      objet: "Déjà écrit",
      typologie: null,
    });
    const r = await rangerPhotoTerrain(tx, { ...base, lieu: { id_lieu: "l1" }, objet: "Autre", typologie: "Hôtel" });
    expect(r).toMatchObject({ id_saisie: "s1", ajoutee_a_saisie_existante: true });
    expect(creerSaisie).not.toHaveBeenCalled();
    expect(majSaisie).toHaveBeenCalledWith({
      where: { id_saisie: "s1" },
      data: { urls: ["ancienne.jpg", "a.jpg", "b.jpg"], typologie: "Hôtel" },
    });
  });
});

describe("informations confirmées sur le téléphone", () => {
  it("lit une proposition complète et ignore tout autre contenu", () => {
    const p = { id_serie: "x", lieu_nom: "Étoile", lieu_ville: "Cotonou", objet: null };
    expect(lirePropositionPhotoTerrain(p)).toEqual(p);
    expect(lirePropositionPhotoTerrain(null)).toBeNull();
    expect(lirePropositionPhotoTerrain({ lieu_nom: "Étoile" })).toBeNull();
  });
});
