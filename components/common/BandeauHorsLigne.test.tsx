import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, act, waitFor, fireEvent } from "@testing-library/react";
import BandeauHorsLigne from "./BandeauHorsLigne";
import { EVENEMENT_ENVOIS } from "@/lib/business/envoiCapture";

const auth = { user: { id_user: "u1" }, serveurInjoignable: false, hasPermission: vi.fn() };
vi.mock("@/app/context/AuthContext", () => ({ useAuth: () => auth }));

let chemin = "/dashboard";
vi.mock("next/navigation", () => ({ usePathname: () => chemin }));

let envois: unknown[] = [];
vi.mock("@/lib/business/envoiCapture", async (original) => ({
  ...(await original<typeof import("@/lib/business/envoiCapture")>()),
  listerEnvois: vi.fn(async () => envois),
}));

let actions: unknown[] = [];
const { supprimerAction, relancerAction, confirmer } = vi.hoisted(() => ({
  supprimerAction: vi.fn(async () => {}), relancerAction: vi.fn(async () => {}), confirmer: vi.fn(),
}));
vi.mock("@/lib/business/fileAttente", () => ({
  EVENEMENT_FILE: "camptrack:file",
  listerActions: vi.fn(async () => actions),
  supprimerAction,
  relancerAction,
}));
vi.mock("@/components/providers/ConfirmProvider", () => ({ useConfirm: () => confirmer }));

let enLigne: ReturnType<typeof vi.spyOn>;
const reseau = (present: boolean) => {
  enLigne.mockReturnValue(present);
  act(() => { window.dispatchEvent(new Event(present ? "online" : "offline")); });
};
const afficher = async () => {
  render(<BandeauHorsLigne />);
  await act(async () => {});
};

beforeEach(() => {
  auth.serveurInjoignable = false;
  auth.hasPermission.mockReturnValue(true);
  chemin = "/dashboard";
  envois = [];
  actions = [];
  enLigne =vi.spyOn(navigator, "onLine", "get").mockReturnValue(true) as never;
});
afterEach(() => enLigne.mockRestore());

describe("BandeauHorsLigne", () => {
  it("absent avec du réseau, apparaît à la coupure et disparaît au retour", async () => {
    await afficher();
    expect(screen.queryByRole("status")).toBeNull();
    reseau(false);
    expect(screen.getByRole("status")).toHaveTextContent("Hors ligne. Les données affichées peuvent être incomplètes.");
    reseau(true);
    expect(screen.queryByRole("status")).toBeNull();
  });

  it("réseau présent mais serveur sans réponse", async () => {
    auth.serveurInjoignable = true;
    await afficher();
    expect(screen.getByRole("status")).toHaveTextContent("Serveur injoignable.");
  });

  it("compte les photos en attente et suit les envois", async () => {
    envois = [1, 2];
    await afficher();
    expect(screen.getByRole("status")).toHaveTextContent("2 photos en attente d'envoi");
    expect(screen.getByRole("link", { name: "Envoyer" })).toHaveAttribute("href", "/capture");

    envois = [1];
    act(() => { window.dispatchEvent(new Event(EVENEMENT_ENVOIS)); });
    await waitFor(() => expect(screen.getByRole("status")).toHaveTextContent("1 photo en attente d'envoi"));

    envois = [];
    act(() => { window.dispatchEvent(new Event(EVENEMENT_ENVOIS)); });
    await waitFor(() => expect(screen.queryByRole("status")).toBeNull());
  });

  it("sur Capture avec du réseau : pas de bandeau pendant les envois", async () => {
    chemin = "/capture";
    envois = [1];
    await afficher();
    expect(screen.queryByRole("status")).toBeNull();
  });

  it("sans le droit Capture : pas de lien", async () => {
    auth.hasPermission.mockReturnValue(false);
    envois = [1];
    await afficher();
    expect(screen.queryByRole("link")).toBeNull();
  });

  it("saisies en attente et refusées : comptées, et supprimées seulement après confirmation", async () => {
    const base = { type: "appel", corps: {}, detail: "Relance", creeeLe: "2026-12-30T10:00:00.000Z" };
    actions = [{ ...base, id: "a1", libelle: "Appel à Dossou" }, { ...base, id: "a2", libelle: "Appel à Koffi", refus: "Prestataire introuvable" }];
    await afficher();
    expect(screen.getByRole("status")).toHaveTextContent("1 saisie en attente d'envoi · 1 saisie refusée");

    fireEvent.click(screen.getByRole("button", { name: "Saisies" }));
    expect(screen.getByText("Refusé : Prestataire introuvable")).toBeInTheDocument();

    const [, supprimer] = screen.getAllByRole("button", { name: "Supprimer" });
    confirmer.mockResolvedValueOnce(false);
    await act(async () => { fireEvent.click(supprimer); });
    expect(supprimerAction).not.toHaveBeenCalled();
    confirmer.mockResolvedValueOnce(true);
    await act(async () => { fireEvent.click(supprimer); });
    expect(supprimerAction).toHaveBeenCalledWith("a2");
  });
});
