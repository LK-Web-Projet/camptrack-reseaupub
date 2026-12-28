import { describe, it, expect, vi, beforeEach } from "vitest"
import { render, screen, fireEvent, waitFor } from "@testing-library/react"

// Non-régression : les champs additionnels configurés sur le service s'affichent dans « Modifier », déjà
// remplis, et sont envoyés à l'API ; la fenêtre d'affectation demande ceux qui manquent.
const { apiClient, hasPermission } = vi.hoisted(() => ({ apiClient: vi.fn(), hasPermission: () => true }))
vi.mock("@/app/context/AuthContext", () => ({ useAuth: () => ({ apiClient, hasPermission }) }))

import EditPrestaireModal from "./EditPrestataire"
import CompleterChampsPrestataireModal, { lireChampsACompleter, type ChampACompleter } from "@/components/campagnes/CompleterChampsPrestataireModal"
import type { ServiceChampPrestataire } from "@/components/services/ServiceChampPrestataireFormModal"

const base = { unite: null, obligatoire: false, options: null, actif: true }
const CHAMPS: ServiceChampPrestataire[] = [
  { ...base, id_champ_prestataire: "1", cle: "lieu_de_residence", label: "Lieu de résidence", type_champ: "TEXTE", ordre: 0 },
  { ...base, id_champ_prestataire: "2", cle: "niveaux_d_etude", label: "Niveaux d'étude", type_champ: "LISTE_CHOIX", options: ["BEPC", "BAC"], ordre: 1 },
  { ...base, id_champ_prestataire: "3", cle: "age", label: "Âge", type_champ: "NOMBRE", ordre: 2 },
]
const reponse = (corps: unknown) => ({ ok: true, status: 200, json: async () => corps })

beforeEach(() => {
  apiClient.mockReset()
  apiClient.mockImplementation(async (url: string, options?: { method?: string }) => {
    if (options?.method) return reponse({ message: "OK", prestataire: {} })
    if (url.endsWith("/champs-prestataire")) return reponse({ champs: CHAMPS })
    return reponse({ service: { necessite_vehicule: false } })
  })
})

const envoi = (methode: string) => {
  const appel = apiClient.mock.calls.find(([, options]) => options?.method === methode)
  return appel ? JSON.parse(appel[1].body) : null
}

const champModifier = <T extends Element>(label: string) =>
  screen.getByText((_, el) => el?.tagName === "LABEL" && el.textContent?.trim() === label)
    .parentElement!.querySelector("input, select") as unknown as T

describe("champs additionnels du prestataire", () => {
  it("« Modifier » affiche tous les champs avec leurs valeurs et les enregistre", async () => {
    const prestataire = {
      id_prestataire: "p1", nom: "TEST", prenom: "Fiche", contact: "0100000000", disponible: true,
      service: { id_service: "velos", nom: "Vélos" },
      donnees: { lieu_de_residence: "Cotonou", niveaux_d_etude: "BEPC", age: 25 },
    }
    const services = [{ id_service: "velos", nom: "Vélos", famille: "POLYVALENT" }]
    const { container } = render(
      <EditPrestaireModal isOpen prestataire={prestataire} services={services} onClose={vi.fn()} onEditPrestataire={vi.fn()} />
    )

    await screen.findByText("Champs additionnels")
    expect(champModifier<HTMLInputElement>("Lieu de résidence").value).toBe("Cotonou")
    expect(champModifier<HTMLSelectElement>("Niveaux d'étude").value).toBe("BEPC")
    expect(champModifier<HTMLInputElement>("Âge").value).toBe("25")

    fireEvent.change(champModifier("Niveaux d'étude"), { target: { value: "BAC" } })
    fireEvent.submit(container.querySelector("form")!)

    await waitFor(() => expect(envoi("PUT")).not.toBeNull())
    expect(envoi("PUT").donnees).toEqual({ lieu_de_residence: "Cotonou", niveaux_d_etude: "BAC", age: 25 })
  })

  it("le lien superviseur est affiché, gardé à l'enregistrement et peut être retiré", async () => {
    apiClient.mockImplementation(async (url: string, options?: { method?: string }) => {
      if (options?.method) return reponse({ message: "OK", prestataire: {} })
      if (url.endsWith("/champs-prestataire")) return reponse({ champs: [] })
      if (url === "/api/campagnes/superviseurs") return reponse({ superviseurs: [
        { id_user: "u2", nom: "AUTRE", prenom: "Chef", fiche_prestataire: { id_prestataire: "p9", nom: "X", prenom: "Y" } },
      ] })
      return reponse({ service: { necessite_vehicule: false } })
    })
    // u1 n'est plus dans la liste (compte désactivé) : son lien reste affiché
    const prestataire = {
      id_prestataire: "p1", nom: "TEST", prenom: "Fiche", contact: "0100000000", disponible: true,
      service: { id_service: "velos", nom: "Vélos" }, utilisateur: { id_user: "u1", nom: "CHEF", prenom: "Equipe" },
    }
    const { container } = render(
      <EditPrestaireModal isOpen prestataire={prestataire} services={[{ id_service: "velos", nom: "Vélos", famille: "POLYVALENT" }]}
        onClose={vi.fn()} onEditPrestataire={vi.fn()} />
    )
    const option = await screen.findByText(/déjà relié à X Y/) as HTMLOptionElement
    expect(option.disabled).toBe(true)
    const champ = screen.getByLabelText("Cette personne est aussi le superviseur") as HTMLSelectElement
    expect(champ.value).toBe("u1")

    fireEvent.submit(container.querySelector("form")!)
    await waitFor(() => expect(envoi("PUT")?.id_utilisateur).toBe("u1"))

    apiClient.mock.calls.length = 0
    fireEvent.change(champ, { target: { value: "" } })
    fireEvent.submit(container.querySelector("form")!)
    await waitFor(() => expect(envoi("PUT")).not.toBeNull())
    expect(envoi("PUT").id_utilisateur).toBeNull()
  })

  it("une information commune à deux services n'est affichée et saisie qu'une fois, même si on retire un service", async () => {
    const niveau = { ...base, type_champ: "LISTE_CHOIX" as const, options: ["BEPC", "BAC"], obligatoire: true, ordre: 0 }
    const champsParService: Record<string, ServiceChampPrestataire[]> = {
      velos: [{ ...niveau, id_champ_prestataire: "a", cle: "niveaux_d_etude", label: "Niveaux d'étude" }],
      hotesses: [{ ...niveau, id_champ_prestataire: "b", cle: "niveau_etudes", label: "Niveau d'études" }],
    }
    apiClient.mockImplementation(async (url: string, options?: { method?: string }) => {
      if (options?.method) return reponse({ message: "OK", prestataire: {} })
      const id = url.match(/services\/([^/]+)\/champs-prestataire/)?.[1]
      return id ? reponse({ champs: champsParService[id] }) : reponse({ service: { necessite_vehicule: false } })
    })
    const services = [
      { id_service: "velos", nom: "Vélos", famille: "POLYVALENT" },
      { id_service: "hotesses", nom: "Hôtesses", famille: "POLYVALENT" },
    ]
    const prestataire = {
      id_prestataire: "p1", nom: "TEST", prenom: "Fiche", contact: "0100000000", disponible: true,
      service: services[0], services_secondaires: [{ service: services[1] }],
      donnees: { niveau_etudes: "BEPC" }, // répondu seulement pour Hôtesses
    }
    const { container } = render(
      <EditPrestaireModal isOpen prestataire={prestataire} services={services} onClose={vi.fn()} onEditPrestataire={vi.fn()} />
    )

    await screen.findByText("Champs additionnels")
    expect(screen.queryByText(/Niveau d'études/)).toBeNull()
    expect(champModifier<HTMLSelectElement>("Niveaux d'étude *").value).toBe("BEPC")
    fireEvent.change(champModifier("Niveaux d'étude *"), { target: { value: "BAC" } })

    // Changer de service principal : la réponse suit sous la clé de l'autre service.
    fireEvent.change(container.querySelector("select[name=id_service]")!, { target: { value: "hotesses" } })
    await screen.findByText(/Niveau d'études/)
    expect(champModifier<HTMLSelectElement>("Niveau d'études *").value).toBe("BAC")

    fireEvent.submit(container.querySelector("form")!)
    await waitFor(() => expect(envoi("PUT")).not.toBeNull())
    expect(envoi("PUT").donnees).toEqual({ niveau_etudes: "BAC" })
  })

  it("la fenêtre d'affectation exige les champs manquants, les enregistre puis reprend", async () => {
    const onComplete = vi.fn()
    const champs: ChampACompleter[] = CHAMPS.map((c) => ({
      ...c, obligatoire: true, valeur_proposee: c.cle === "niveaux_d_etude" ? "BAC" : null,
    }))
    const { container } = render(
      <CompleterChampsPrestataireModal prestataire={{ id_prestataire: "p1", nom: "TEST", prenom: "Fiche" }}
        idService="hotesses" nomService="Hôtesses" champs={champs} onClose={vi.fn()} onComplete={onComplete} />
    )

    fireEvent.submit(container.querySelector("form")!)
    expect(envoi("POST")).toBeNull()

    fireEvent.change(screen.getByLabelText(/Lieu de résidence/), { target: { value: "Cotonou" } })
    fireEvent.change(screen.getByLabelText(/Âge/), { target: { value: "25" } })
    fireEvent.submit(container.querySelector("form")!)

    await waitFor(() => expect(onComplete).toHaveBeenCalledOnce())
    expect(envoi("POST")).toEqual({
      id_service: "hotesses",
      donnees: { lieu_de_residence: "Cotonou", niveaux_d_etude: "BAC", age: 25 },
    })
  })

  it("les autres erreurs d'affectation ne déclenchent pas la fenêtre", () => {
    expect(lireChampsACompleter(409, { error: "Mission active" })).toBeNull()
    expect(lireChampsACompleter(400, { error: "Famille incompatible" })).toBeNull()
  })
})
