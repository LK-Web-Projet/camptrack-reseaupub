import { beforeEach, describe, expect, it, vi } from "vitest"
import { fireEvent, render, screen, waitFor } from "@testing-library/react"

const { apiClient } = vi.hoisted(() => ({ apiClient: vi.fn() }))
vi.mock("@/app/context/AuthContext", () => ({ useAuth: () => ({ apiClient }) }))

import ToutRegrouperModal from "./ToutRegrouperModal"

const ligne = (n: string) => ({ id_paiement: `p${n}`, campagne: `Campagne ${n}`, supervision: 15000, prestation: 15000, penalite: 0, total: 30000 })
const reponse = (corps: unknown, ok = true) => ({ ok, json: async () => corps })
let liste: unknown

beforeEach(() => {
  apiClient.mockReset()
  apiClient.mockImplementation(async (url: string) =>
    url.endsWith("/regroupements") ? reponse(liste) : url.includes("/p2/") ? reponse({ error: "déjà payé" }, false) : reponse({ montant_total: 30000 }))
})
const envois = () => apiClient.mock.calls.filter(([, o]) => o?.method === "POST").map(([u]) => u)

describe("fenêtre « Tout regrouper »", () => {
  it("rien n'est regroupé sans clic ; un échec n'arrête pas les suivantes et sa raison reste affichée", async () => {
    liste = { regroupables: [ligne("1"), ligne("2"), ligne("3")], impossibles: [{ campagne: "Campagne 4", raison: "avec véhicule" }] }
    const onClose = vi.fn()
    render(<ToutRegrouperModal idPrestataire="P" onClose={onClose} />)
    const bouton = await screen.findByRole("button", { name: "Tout regrouper" })
    expect(screen.getByText(/avec véhicule/)).toBeTruthy()
    expect(envois()).toEqual([])

    fireEvent.click(bouton)
    await screen.findByText(/déjà payé/)
    expect(envois()).toEqual(["p1", "p2", "p3"].map((id) => `/api/paiements/detail/${id}/regrouper`))
    expect(screen.queryByRole("button", { name: "Tout regrouper" })).toBeNull()
    expect(onClose).not.toHaveBeenCalled()
  })

  it("après un nouveau lien : se ferme sans rien afficher s'il n'y a rien à regrouper", async () => {
    liste = { regroupables: [], impossibles: [] }
    const onClose = vi.fn()
    const { container } = render(<ToutRegrouperModal apresLien idPrestataire="P" onClose={onClose} />)
    await waitFor(() => expect(onClose).toHaveBeenCalled())
    expect(container.innerHTML).toBe("")
  })
})
