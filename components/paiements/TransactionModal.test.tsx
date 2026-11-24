import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { ConfirmProvider } from "@/components/providers/ConfirmProvider";
import TransactionModal from "./TransactionModal";

const apiClient = vi.fn();
vi.mock("@/app/context/AuthContext", () => ({ useAuth: () => ({ apiClient }) }));
vi.mock("react-toastify", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

const json = (data: unknown, ok = true) => Promise.resolve({ ok, json: () => Promise.resolve(data) });

function remplirEtEnvoyer() {
  render(
    <ConfirmProvider>
      <TransactionModal isOpen onClose={vi.fn()} onSuccess={vi.fn()} paiementId="pai-1" resteAPayer={10000} beneficiaire="Jean DOSSOU" />
    </ConfirmProvider>
  );
  return waitFor(() => screen.getByRole("option", { name: "Caisse principale" })).then(() => {
    const [caisse, moyen] = screen.getAllByRole("combobox");
    fireEvent.change(caisse, { target: { value: "7" } });
    fireEvent.change(moyen, { target: { value: "MOBILE_MONEY" } });
    fireEvent.change(screen.getByRole("spinbutton"), { target: { value: "4000" } });
    fireEvent.submit(screen.getByRole("spinbutton").closest("form")!);
  });
}

const appelsPaiement = () => apiClient.mock.calls.filter(([url]) => String(url).includes("/transactions"));

describe("TransactionModal — confirmation avant paiement", () => {
  beforeEach(() => {
    apiClient.mockReset();
    apiClient.mockImplementation((url: string) =>
      url.includes("cash-registers") ? json({ cashRegisters: [{ id: 7, name: "Caisse principale" }] }) : json({})
    );
  });

  it("affiche le récapitulatif et n'envoie rien si on revient en arrière", async () => {
    await remplirEtEnvoyer();
    const dialogue = await screen.findByRole("dialog");
    expect(dialogue.textContent).toContain("Jean DOSSOU");
    expect(dialogue.textContent).toContain("Mobile Money");
    expect(dialogue.textContent).toContain("Caisse principale");
    expect(dialogue.textContent).toContain("Paiement partiel");

    fireEvent.click(screen.getByRole("button", { name: "Retour" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(appelsPaiement()).toHaveLength(0);
  });

  it("envoie le paiement une fois confirmé", async () => {
    await remplirEtEnvoyer();
    await screen.findByRole("dialog");
    fireEvent.click(screen.getByRole("button", { name: "Confirmer le paiement" }));

    await waitFor(() => expect(appelsPaiement()).toHaveLength(1));
    const corps = JSON.parse(appelsPaiement()[0][1].body);
    expect(corps).toMatchObject({ montant: 4000, moyen_paiement: "MOBILE_MONEY", cashRegisterId: 7 });
  });
});
