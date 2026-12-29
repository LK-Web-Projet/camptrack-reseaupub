import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { cleanup, fireEvent, render, screen } from "@testing-library/react"

const { apiClient, auth } = vi.hoisted(() => {
  const apiClient = vi.fn()
  return { apiClient, auth: { apiClient, user: { id_user: "u1" } } }
})
vi.mock("@/app/context/AuthContext", () => ({ useAuth: () => auth }))
const { confirmer } = vi.hoisted(() => ({ confirmer: vi.fn() }))
vi.mock("@/components/providers/ConfirmProvider", () => ({ useConfirm: () => confirmer }))

// jsdom n'a pas IndexedDB : même contrat, en mémoire
const { gardees } = vi.hoisted(() => ({ gardees: new Map<string, VerificationGardee>() }))
vi.mock("@/lib/business/verificationGardee", async (original) => ({
  ...(await original<typeof import("@/lib/business/verificationGardee")>()),
  garderVerification: async (v: VerificationGardee) => { gardees.set(v.id, v); return true },
  oublierVerification: async (id: string) => { gardees.delete(id) },
  listerVerifications: async (u: string) => [...gardees.values()].filter((v) => v.idUtilisateur === u),
}))

import type { VerificationGardee } from "@/lib/business/verificationGardee"
import CapturePage from "./CapturePage"

const campagne = {
  id_campagne: "c1", nom_campagne: "Campagne Test", numero_campagne: null,
  date_debut: new Date().toISOString(), date_fin: new Date(Date.now() + 86_400_000).toISOString(),
  client: null, service: { nom: "Tricycle", necessite_vehicule: true },
}
const prestataire = { id_prestataire: "p1", nom: "DOSSOU", prenom: "Jean", plaque: null, photo: null, fait: null }

let reseau = true
let statutPrestataires = 200

/** Ouvre l'écran et va jusqu'à la liste des prestataires (la campagne unique est choisie d'office). */
async function ouvrirAffiche() {
  render(<CapturePage />)
  fireEvent.click(await screen.findByText("Affiche d'un prestataire"))
}

describe("Capture sans réseau", () => {
  beforeEach(() => {
    localStorage.clear()
    reseau = true
    statutPrestataires = 200
    apiClient.mockImplementation(async (url: string) => {
      if (!reseau) throw new TypeError("Failed to fetch")
      if (url.includes("/prestataires"))
        return new Response(JSON.stringify({ prestataires: [prestataire], message: "Refusé" }), { status: statutPrestataires })
      if (url.includes("/campagnes")) return new Response(JSON.stringify({ campagnes: [campagne] }))
      return new Response(JSON.stringify({ captures: [] }))
    })
  })
  afterEach(cleanup)

  it("refus du serveur : message affiché, pas la liste", async () => {
    statutPrestataires = 403
    await ouvrirAffiche()
    expect(await screen.findByText("Refusé")).toBeTruthy()
    expect(screen.queryByText("Jean DOSSOU")).toBeNull()
  })

  it("panne sans liste gardée : erreur puis « Réessayer », jamais « Aucun prestataire »", async () => {
    statutPrestataires = 503
    await ouvrirAffiche()
    expect(await screen.findByText(/Impossible de charger les prestataires/)).toBeTruthy()
    expect(screen.queryByText(/Aucun prestataire/)).toBeNull()
    statutPrestataires = 200
    fireEvent.click(screen.getByText("Réessayer"))
    expect(await screen.findByText("Jean DOSSOU")).toBeTruthy()
    expect(screen.queryByText("Réessayer")).toBeNull()
  })

  it("reprend les listes gardées, puis les recharge au retour du réseau", async () => {
    await ouvrirAffiche()
    await screen.findByText("Jean DOSSOU")
    cleanup()
    reseau = false
    await ouvrirAffiche()
    expect(await screen.findByText("Jean DOSSOU")).toBeTruthy()
    expect(screen.getByText(/Pas de connexion : liste du/)).toBeTruthy()
    reseau = true
    fireEvent(window, new Event("online"))
    await vi.waitFor(() => expect(screen.queryByText(/Pas de connexion : liste du/)).toBeNull())
    expect(screen.getByText("Jean DOSSOU")).toBeTruthy()
  })
})

describe("Vérification du matériel gardée", () => {
  let reponseValider: () => Promise<Response>
  let fait: { url: null; statut: string } | null
  const envoisPhoto = () => apiClient.mock.calls.filter(([u]) => u === "/api/materiels-cases/upload").length

  beforeEach(() => {
    localStorage.clear()
    gardees.clear()
    apiClient.mockReset()
    fait = null
    URL.createObjectURL = vi.fn(() => `blob:${Math.random()}`)
    URL.revokeObjectURL = vi.fn()
    apiClient.mockImplementation(async (url: string) => {
      if (url === "/api/materiels-cases/upload") return new Response(JSON.stringify({ url: "https://x/p.jpg" }))
      if (url === "/api/materiels-cases") return reponseValider()
      if (url.includes("/prestataires")) return new Response(JSON.stringify({ prestataires: [{ ...prestataire, fait }] }))
      if (url.includes("/campagnes")) return new Response(JSON.stringify({ campagnes: [campagne] }))
      return new Response(JSON.stringify({ captures: [] }))
    })
  })
  afterEach(cleanup)

  async function photographier() {
    const { container } = render(<CapturePage />)
    fireEvent.click(await screen.findByText("Vérification du matériel"))
    fireEvent.click(await screen.findByText("Jean DOSSOU"))
    const fichier = new File(["x"], "p.jpg", { type: "image/jpeg" })
    fireEvent.change(container.querySelector("input[capture]")!, { target: { files: [fichier] } })
    await screen.findByText("Constat sur le matériel")
  }

  it("fermée puis rouverte : saisie reprise, une seule photo envoyée, effacée après l'enregistrement", async () => {
    reponseValider = async () => { throw new TypeError("Failed to fetch") }
    await photographier()
    fireEvent.click(screen.getByText(/Panneau Cassé/))
    fireEvent.change(screen.getByLabelText(/Description/), { target: { value: "fendu" } })
    fireEvent.click(screen.getByText("Valider"))
    await vi.waitFor(() => expect([...gardees.values()][0]).toMatchObject({ observations: "fendu", photos: [{ url: "https://x/p.jpg" }] }))
    cleanup()

    const validations = () => apiClient.mock.calls.filter(([u]) => u === "/api/materiels-cases")
    const avant = validations().length
    render(<CapturePage />)
    fireEvent.click(await screen.findByText("Reprendre"))
    expect((await screen.findByLabelText<HTMLTextAreaElement>(/Description/)).value).toBe("fendu")
    expect(validations().length).toBe(avant) // rien ne part sans « Valider »
    reponseValider = async () => new Response("{}", { status: 201 })
    fireEvent.click(screen.getByText("Valider"))
    await vi.waitFor(() => expect(gardees.size).toBe(0))
    expect(envoisPhoto()).toBe(1)
    expect(JSON.parse(validations().at(-1)![1].body)).toMatchObject({ etat: "MAUVAIS", id_campagne: "c1", id_prestataire: "p1" })
  })

  it("refus 409 : gardée si rien n'est enregistré, effacée si déjà vérifiée", async () => {
    reponseValider = async () => new Response(JSON.stringify({ message: "Refus" }), { status: 409 })
    await photographier()
    const bouton = () => screen.getByText("Valider").closest("button")!
    fireEvent.click(bouton())
    await vi.waitFor(() => expect(bouton().disabled).toBe(true))
    await vi.waitFor(() => expect(bouton().disabled).toBe(false))
    expect(gardees.size).toBe(1)
    fait = { url: null, statut: "SAISIE" }
    fireEvent.click(bouton())
    await vi.waitFor(() => expect(gardees.size).toBe(0))
  })
})

describe("Photo terrain ratée", () => {
  const capture = (id: string, p = {}) => ({
    id_capture: id, url: `https://x/${id}.jpg`, statut: "EN_ATTENTE", date_prise: new Date().toISOString(),
    latitude: null, longitude: null, precision_gps: null, motif_rejet: null, resultat: null, proposition: null, prestataire: null, ...p,
  })
  const retraits = () => apiClient.mock.calls.filter(([, o]) => o?.method === "DELETE").map(([u]) => u)
  afterEach(cleanup)

  it("retirée après confirmation seulement, et absente des photos validées", async () => {
    localStorage.clear()
    gardees.clear()
    apiClient.mockReset()
    apiClient.mockImplementation(async (url: string, o?: RequestInit) => {
      if (o?.method === "DELETE") return new Response("{}")
      if (url.includes("/campagnes")) return new Response(JSON.stringify({ campagnes: [campagne] }))
      return new Response(JSON.stringify({
        captures: [capture("a"), capture("b"), capture("c", { statut: "REJETEE", motif_rejet: "Retirée par l'auteur" })],
      }))
    })
    render(<CapturePage />)
    fireEvent.click(await screen.findByText("Photo terrain"))
    await screen.findByText("Terminer (2 photos)")
    expect(screen.queryByText("Photos terrain validées")).toBeNull()

    confirmer.mockResolvedValueOnce(false)
    fireEvent.click(screen.getAllByLabelText("Retirer cette photo")[0])
    await vi.waitFor(() => expect(confirmer).toHaveBeenCalledTimes(1))
    expect(retraits()).toEqual([])

    confirmer.mockResolvedValueOnce(true)
    fireEvent.click(screen.getAllByLabelText("Retirer cette photo")[0])
    await screen.findByText("Terminer (1 photo)")
    expect(retraits()).toHaveLength(1)
  })
})
