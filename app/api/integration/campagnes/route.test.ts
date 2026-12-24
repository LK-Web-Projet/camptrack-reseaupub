// @vitest-environment node
import { describe, it, expect, vi, beforeEach } from "vitest";
import { NextResponse } from "next/server";
import { POST, DELETE, GET } from "./route";
import { verifyIntegrationKeyAsync } from "@/lib/integrationAuth";
import { recevoirCampagneProforma, annulerCampagneProforma } from "@/lib/business/campagnesProforma";
import { prisma } from "@/lib/prisma";

vi.mock("@/lib/integrationAuth", () => ({ verifyIntegrationKeyAsync: vi.fn(async () => null) }));
vi.mock("@/lib/prisma", () => ({ prisma: { campagne: { findMany: vi.fn(async () => []) }, campagneAPlanifier: { findMany: vi.fn(async () => []) } } }));
vi.mock("@/lib/business/campagnesProforma", () => ({
  recevoirCampagneProforma: vi.fn(async () => ({ resultat: "A_PLANIFIER", a_planifier: { id: "ap-1" } })),
  annulerCampagneProforma: vi.fn(async () => ({ resultat: "RETIREE" })),
}));

const requete = (methode: string, url: string, corps?: unknown) =>
  new Request(url, {
    method: methode,
    headers: { authorization: "Bearer cle", "content-type": "application/json" },
    body: corps === undefined ? undefined : JSON.stringify(corps),
  }) as never;

const envoiValide = {
  cle: "pf-1:srv-1:1-MOIS",
  proforma: { id: "pf-1", numero: "PRO-1" },
  client: { id: "cl-1", nom: "SOBEBRA" },
  id_service: "srv-1",
  nom_campagne: "Campagne (Tricycle)",
  type_campagne: "MASSE",
};

describe("/api/integration/campagnes", () => {
  beforeEach(() => vi.clearAllMocks());

  it("POST exige le droit « Créer une campagne » sur la clé", async () => {
    await POST(requete("POST", "http://localhost/api/integration/campagnes", envoiValide));
    expect(verifyIntegrationKeyAsync).toHaveBeenCalledWith(expect.anything(), { requiredPermission: "campagnes.ecriture" });
  });

  it("POST valide : 201 et le résultat de la réception", async () => {
    const res = await POST(requete("POST", "http://localhost/api/integration/campagnes", envoiValide));
    expect(res.status).toBe(201);
    expect(await res.json()).toEqual({ resultat: "A_PLANIFIER", a_planifier: { id: "ap-1" } });
  });

  it("POST invalide : 400 avec le champ en cause, rien n'est reçu", async () => {
    const sansType: Record<string, unknown> = { ...envoiValide };
    delete sansType.type_campagne;
    const res = await POST(requete("POST", "http://localhost/api/integration/campagnes", sansType));
    expect(res.status).toBe(400);
    expect((await res.json()).error).toContain("type_campagne");
    expect(recevoirCampagneProforma).not.toHaveBeenCalled();
  });

  it("clé refusée : la réponse de refus est renvoyée telle quelle", async () => {
    vi.mocked(verifyIntegrationKeyAsync).mockResolvedValueOnce(NextResponse.json({ error: "Non autorisé" }, { status: 401 }));
    const res = await POST(requete("POST", "http://localhost/api/integration/campagnes", envoiValide));
    expect(res.status).toBe(401);
  });

  it("DELETE annule par la clé d'envoi", async () => {
    const res = await DELETE(requete("DELETE", "http://localhost/api/integration/campagnes?cle=pf-1%3Asrv-1%3A1-MOIS&motif=Annul%C3%A9e"));
    expect(res.status).toBe(200);
    expect(annulerCampagneProforma).toHaveBeenCalledWith("pf-1:srv-1:1-MOIS", "Annulée");
  });

  it("GET sans proforma ni client : 400", async () => {
    const res = await GET(requete("GET", "http://localhost/api/integration/campagnes"));
    expect(res.status).toBe(400);
  });

  it("GET ?recherche= : numéro ou nom, campagnes non annulées, 20 au plus", async () => {
    const res = await GET(requete("GET", "http://localhost/api/integration/campagnes?recherche=RP-CAMP"));
    expect(res.status).toBe(200);
    const appel = vi.mocked(prisma.campagne.findMany).mock.calls[0][0] as { where: Record<string, unknown>; take: number };
    expect(appel.where.status).toEqual({ not: "ANNULEE" });
    expect(appel.where.OR).toHaveLength(2);
    expect(appel.take).toBe(20);
  });

  it("GET ?recherche= trop courte : 400", async () => {
    const res = await GET(requete("GET", "http://localhost/api/integration/campagnes?recherche=R"));
    expect(res.status).toBe(400);
  });
});
