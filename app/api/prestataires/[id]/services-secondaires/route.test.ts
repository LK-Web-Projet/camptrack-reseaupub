import { describe, it, expect, vi, beforeEach } from "vitest";
import type { NextRequest } from "next/server";

const { tx, db } = vi.hoisted(() => {
  const tx = { prestataire: { update: vi.fn() }, prestataireServiceSecondaire: { create: vi.fn() } };
  const db = {
    prestataire: { findUnique: vi.fn() },
    service: { findMany: vi.fn() },
    $transaction: vi.fn((fn: (client: typeof tx) => unknown) => fn(tx)),
  };
  return { tx, db };
});
vi.mock("@/lib/prisma", () => ({ prisma: db }));
vi.mock("@/lib/middleware/authMiddleware", () => ({ requireRoles: vi.fn(async () => ({ ok: true })) }));

import { POST } from "./route";

const champ = (cle: string, label: string) =>
  ({ id_champ_prestataire: cle, cle, label, type_champ: "TEXTE", unite: null, obligatoire: true, ordre: 0, options: null, actif: true });

const appeler = async (body: unknown) => {
  const res = await POST({ json: async () => body } as NextRequest, { params: Promise.resolve({ id: "p1" }) });
  if (!res) throw new Error("Aucune réponse");
  return res;
};

beforeEach(() => {
  vi.clearAllMocks();
  db.prestataire.findUnique.mockResolvedValue({
    id_prestataire: "p1", nom: "TEST", prenom: "Fiche", id_service: "velo", services_secondaires: [],
    donnees: { taille: "M", ancien: "x" },
  });
  db.service.findMany.mockResolvedValue([
    { id_service: "velo", nom: "Vélos", famille: "POLYVALENT", champs_prestataire: [champ("taille", "Taille")] },
    { id_service: "flyers", nom: "Flyers", famille: "POLYVALENT", champs_prestataire: [champ("date", "Date de naissance"), champ("lieu", "Lieu de naissance")] },
  ]);
});

describe("POST services-secondaires", () => {
  it("liste les champs manquants et n'écrit rien", async () => {
    const res = await appeler({ id_service: "flyers" });
    const corps = await res.json();
    expect(res.status).toBe(400);
    expect(corps.details.code).toBe("CHAMPS_A_COMPLETER");
    expect(corps.details.champs.map((c: { cle: string }) => c.cle)).toEqual(["date", "lieu"]);
    expect(db.$transaction).not.toHaveBeenCalled();
  });

  it("refuse une saisie encore incomplète", async () => {
    expect((await appeler({ id_service: "flyers", donnees: { date: "01/01/2000" } })).status).toBe(400);
    expect(db.$transaction).not.toHaveBeenCalled();
  });

  it("enregistre les champs manquants et ajoute le service, sans modifier les valeurs déjà valides", async () => {
    const res = await appeler({ id_service: "flyers", donnees: { date: "01/01/2000", lieu: "Cotonou", taille: "XL", inconnu: 1 } });
    expect(res.status).toBe(201);
    expect(tx.prestataire.update).toHaveBeenCalledWith({
      where: { id_prestataire: "p1" },
      data: { donnees: { taille: "M", ancien: "x", date: "01/01/2000", lieu: "Cotonou" } },
    });
    expect(tx.prestataireServiceSecondaire.create).toHaveBeenCalledWith({ data: { id_prestataire: "p1", id_service: "flyers" } });
  });

  it("ne touche pas à la fiche quand rien ne manque (comportement d'origine)", async () => {
    db.prestataire.findUnique.mockResolvedValue({
      id_prestataire: "p1", nom: "TEST", prenom: "Fiche", id_service: "velo", services_secondaires: [],
      donnees: { taille: "M", date: "01/01/2000", lieu: "Cotonou" },
    });
    expect((await appeler({ id_service: "flyers" })).status).toBe(201);
    expect(tx.prestataire.update).not.toHaveBeenCalled();
    expect(tx.prestataireServiceSecondaire.create).toHaveBeenCalledOnce();
  });

  it("ne redemande pas une information déjà donnée pour un autre service sous une autre clé", async () => {
    db.service.findMany.mockResolvedValue([
      { id_service: "velo", nom: "Vélos", famille: "POLYVALENT", champs_prestataire: [champ("niveaux_d_etude", "Niveaux d'étude")] },
      { id_service: "flyers", nom: "Flyers", famille: "POLYVALENT", champs_prestataire: [champ("niveau_etudes", "Niveau d'études")] },
    ]);
    db.prestataire.findUnique.mockResolvedValue({
      id_prestataire: "p1", nom: "TEST", prenom: "Fiche", id_service: "velo", services_secondaires: [],
      donnees: { niveaux_d_etude: "BAC" },
    });
    expect((await appeler({ id_service: "flyers" })).status).toBe(201);
    expect(tx.prestataire.update).toHaveBeenCalledWith({
      where: { id_prestataire: "p1" },
      data: { donnees: { niveaux_d_etude: "BAC", niveau_etudes: "BAC" } },
    });
  });

  it("répond sans erreur si le service est déjà couvert (reprise de l'affectation)", async () => {
    expect((await appeler({ id_service: "velo" })).status).toBe(200);
    expect(db.$transaction).not.toHaveBeenCalled();
  });
});
