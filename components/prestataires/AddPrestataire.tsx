"use client"

import { chargerToutesLesPages } from "@/lib/utils/toutesLesPages"
import { useState, useEffect, useRef } from "react"
import AlerteDoublonPrestataire, { lireAlerteDoublon, type AlerteDoublon } from "@/components/prestataires/AlerteDoublonPrestataire"
import { useFormik } from "formik"
import * as Yup from "yup"
import { X } from "lucide-react"
import { useAuth } from "@/app/context/AuthContext"
import { toast } from "react-toastify"
import { Button } from "@/components/ui/button"
import { useServiceChampsPrestataire } from "@/hooks/useServiceChampsPrestataire"
import { useDonneesPrestataire } from "@/hooks/useDonneesPrestataire"
import { buildDonneesPayload } from "@/lib/prestataires/donneesPayload"
import SuperviseurLieField from "@/components/prestataires/SuperviseurLieField"
import ServicesSecondairesField from "@/components/prestataires/ServicesSecondairesField"
import PhotoZone from "@/components/shared/PhotoZone"
import { usePhotosFormulaire } from "@/hooks/usePhotosFormulaire"

interface Service {
  id_service: string
  nom: string
  code?: string
  famille?: string
}

interface Prestataire {
  id_prestataire: string
  nom: string
  prenom: string
  contact?: string
  modele?: string
  type_panneau?: string
  couleur?: string
  marque?: string
  plaque?: string
  id_verification?: string
  contrat_valide?: boolean
  equipe_gps?: boolean
  service?: { nom?: string }
  disponible: boolean
  photos?: { url: string }[]
  etat_vehicule?: number
  numero_momo?: string
  nom_compte_momo?: string
}

interface AddPrestaireModalProps {
  isOpen: boolean
  onClose: () => void
  onAddPrestataire: (prestataire: Prestataire) => void
}

// Validation schema
const validationSchema = Yup.object().shape({
  nom: Yup.string().required("Le nom est requis"),
  prenom: Yup.string().required("Le prénom est requis"),
  contact: Yup.string().required("Le contact est requis"),
  id_service: Yup.string().required("Le service est requis"),
  disponible: Yup.boolean(),
  type_panneau: Yup.string(),
  couleur: Yup.string(),
  marque: Yup.string(),
  modele: Yup.string(),
  plaque: Yup.string(),
  contrat_valide: Yup.boolean(),
  equipe_gps: Yup.boolean(),
  etat_vehicule: Yup.number().nullable(),
  numero_momo: Yup.string(),
  nom_compte_momo: Yup.string(),
})

export default function AddPrestaireModal({ isOpen, onClose, onAddPrestataire }: AddPrestaireModalProps) {
  const { apiClient } = useAuth()
  const [submitting, setSubmitting] = useState(false)
  // Fiche existante qui ressemble à la saisie (refus 409 de l'API) ; la confirmation d'un homonyme
  // renvoie le formulaire avec confirmer_doublon.
  const [alerteDoublon, setAlerteDoublon] = useState<AlerteDoublon | null>(null)
  const confirmerDoublonRef = useRef(false)
  useEffect(() => { if (!isOpen) setAlerteDoublon(null) }, [isOpen])
  const [services, setServices] = useState<Service[]>([])

  // Photo states
  const {
    previews,
    ajouter: ajouterPhotos,
    retirer: retirerPhoto,
    vider: viderPhotos,
    enCompression,
  } = usePhotosFormulaire()
  const photos = previews.map(p => p.file)

  // Champs personnalisés dynamiques du service sélectionné (voir DetailService > Champs personnalisés du prestataire)
  const [selectedServiceId, setSelectedServiceId] = useState("")
  const [servicesSecondaires, setServicesSecondaires] = useState<string[]>([])
  const [idUtilisateur, setIdUtilisateur] = useState("")
  const { necessiteVehicule, champsActifs } = useServiceChampsPrestataire(selectedServiceId, servicesSecondaires)
  const { donneesValues, setDonneesValues, setDonnee } = useDonneesPrestataire(champsActifs)

  // Charger les services au montage ou quand le modal s'ouvre
  useEffect(() => {
    const fetchServices = async () => {
      if (services.length > 0) return
      try {
        const tous = await chargerToutesLesPages<any>(apiClient, "/api/services", "services")
        if (!tous) throw new Error("Erreur lors du chargement des services")
        setServices(tous)
      } catch (err) {
        console.error("Erreur services:", err)
        toast.error("Impossible de charger les services")
      }
    }

    if (isOpen) {
      fetchServices()
      // Reset photos on open
      viderPhotos()
      setSelectedServiceId("")
      setServicesSecondaires([])
      setIdUtilisateur("")
      setDonneesValues({})
    }
  }, [isOpen, apiClient, services.length, setDonneesValues, viderPhotos])

  const formik = useFormik({
    initialValues: {
      nom: "",
      prenom: "",
      contact: "",
      id_service: "",
      disponible: true,
      type_panneau: "",
      couleur: "",
      marque: "",
      modele: "",
      plaque: "",
      contrat_valide: false,
      equipe_gps: false,
      etat_vehicule: 0,
      numero_momo: "",
      nom_compte_momo: "",
    },
    validationSchema,
    onSubmit: async (values) => {
      for (const champ of champsActifs) {
        if (champ.obligatoire && (donneesValues[champ.cle] === undefined || donneesValues[champ.cle] === "")) {
          toast.error(`Le champ "${champ.label}" est requis`)
          return
        }
      }
      setSubmitting(true)
      try {
        // 1. Upload photos first
        const uploadedPhotoUrls: string[] = []
        for (const photoFile of photos) {
          const formData = new FormData()
          formData.append("file", photoFile)

          const uploadRes = await apiClient("/api/prestataires/upload", {
            method: "POST",
            body: formData,
          })

          if (!uploadRes.ok) {
            throw new Error(`Erreur upload photo: ${photoFile.name}`)
          }

          const uploadJson = await uploadRes.json()
          uploadedPhotoUrls.push(uploadJson.url)
        }

        // 2. Create Prestataire
        const body = {
          id_service: values.id_service,
          services_secondaires: servicesSecondaires,
          id_utilisateur: idUtilisateur || null,
          nom: values.nom,
          prenom: values.prenom,
          contact: values.contact,
          disponible: values.disponible,
          ...(necessiteVehicule ? {
            type_panneau: values.type_panneau || null,
            couleur: values.couleur || null,
            marque: values.marque || null,
            modele: values.modele || null,
            plaque: values.plaque || null,
            equipe_gps: values.equipe_gps,
            etat_vehicule: values.etat_vehicule || null,
          } : {}),
          contrat_valide: values.contrat_valide,
          photos: uploadedPhotoUrls,
          // PAIEMENT MOMO
          numero_momo: values.numero_momo || null,
          nom_compte_momo: values.nom_compte_momo || null,
          // Champs personnalisés du service
          donnees: buildDonneesPayload(champsActifs, donneesValues),
          confirmer_doublon: confirmerDoublonRef.current,
        }

        const res = await apiClient("/api/prestataires?page=1&limit=50", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify(body),
        })
        confirmerDoublonRef.current = false

        if (!res.ok) {
          const err = await res.json().catch(() => ({})) as Record<string, unknown>
          const alerte = lireAlerteDoublon(res.status, err)
          if (alerte) {
            setAlerteDoublon(alerte)
            return
          }
          const msg = typeof err?.error === "string" ? err.error : "Erreur lors de la création"
          throw new Error(msg)
        }

        const data = await res.json()
        const created: Prestataire = data.prestataire
        setAlerteDoublon(null)
        toast.success(data.message || "Prestataire créé")
        onAddPrestataire(created)
        formik.resetForm()
        onClose()
      } catch (err: unknown) {
        console.error(err)
        const msg = err instanceof Error ? err.message : "Erreur lors de la création"
        toast.error(msg)
      } finally {
        setSubmitting(false)
      }
    },
  })

  if (!isOpen) return null

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 max-sm:items-end max-sm:p-0">
      <div className="fixed inset-0 bg-black/50 backdrop-blur-sm" onClick={onClose} />
      <div className="relative z-10 bg-white dark:bg-gray-800 rounded-2xl shadow-2xl w-full max-w-2xl max-h-[90vh] overflow-y-auto p-6 max-sm:w-full max-sm:mx-0 max-sm:rounded-b-none max-sm:max-h-[92dvh] max-sm:border-b-[length:env(safe-area-inset-bottom)] max-sm:border-b-transparent max-sm:animate-in max-sm:slide-in-from-bottom max-sm:duration-200">
        <div className="flex items-center justify-between mb-4">
          <h3 className="text-lg font-bold text-[#d61353]">Ajouter un prestataire</h3>
          <button onClick={onClose} className="text-gray-600 hover:text-[#d61353] transition max-sm:min-w-11 max-sm:min-h-11 max-sm:inline-flex max-sm:items-center max-sm:justify-center">
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={formik.handleSubmit}>
          {/* === INFORMATIONS PERSONNELLES === */}
          <h4 className="text-sm font-semibold text-[#d61353] mb-3 border-b pb-2">Informations personnelles</h4>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-4">
            <div>
              <label className="block text-sm font-medium mb-1">Nom *</label>
              <input
                type="text"
                name="nom"
                value={formik.values.nom}
                onChange={formik.handleChange}
                onBlur={formik.handleBlur}
                className={`w-full px-3 py-2 border rounded-lg dark:bg-gray-800 dark:border-gray-700 ${formik.touched.nom && formik.errors.nom
                  ? "border-red-500"
                  : "border-gray-300 dark:border-gray-600"
                  }`}
                placeholder="Ex: Dupont"
              />
              {formik.touched.nom && formik.errors.nom && (
                <p className="text-red-500 text-xs mt-1">{formik.errors.nom}</p>
              )}
            </div>
            <div>
              <label className="block text-sm font-medium mb-1">Prénom *</label>
              <input
                type="text"
                name="prenom"
                value={formik.values.prenom}
                onChange={formik.handleChange}
                onBlur={formik.handleBlur}
                className={`w-full px-3 py-2 border rounded-lg dark:bg-gray-800 dark:border-gray-700 ${formik.touched.prenom && formik.errors.prenom
                  ? "border-red-500"
                  : "border-gray-300 dark:border-gray-600"
                  }`}
                placeholder="Ex: Jean"
              />
              {formik.touched.prenom && formik.errors.prenom && (
                <p className="text-red-500 text-xs mt-1">{formik.errors.prenom}</p>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-6">
            <div>
              <label className="block text-sm font-medium mb-1">Service *</label>
              <select
                name="id_service"
                value={formik.values.id_service}
                onChange={(e) => { formik.handleChange(e); setSelectedServiceId(e.target.value); setServicesSecondaires([]) }}
                onBlur={formik.handleBlur}
                className={`w-full px-3 py-2 border rounded-lg dark:bg-gray-800 dark:border-gray-700 ${formik.touched.id_service && formik.errors.id_service
                  ? "border-red-500"
                  : "border-gray-300 dark:border-gray-600"
                  }`}
              >
                <option value="">-- Sélectionner un service --</option>
                {services.map((service) => (
                  <option key={service.id_service} value={service.id_service}>
                    {service.nom}
                  </option>
                ))}
              </select>
              {formik.touched.id_service && formik.errors.id_service && (
                <p className="text-red-500 text-xs mt-1">{formik.errors.id_service}</p>
              )}
            </div>
            <div>
              <label className="block text-sm font-medium mb-1">Contact *</label>
              <input
                type="tel"
                inputMode="tel"
                name="contact"
                value={formik.values.contact}
                onChange={formik.handleChange}
                onBlur={formik.handleBlur}
                className={`w-full px-3 py-2 border rounded-lg dark:bg-gray-800 dark:border-gray-700 ${formik.touched.contact && formik.errors.contact
                  ? "border-red-500"
                  : "border-gray-300 dark:border-gray-600"
                  }`}
                placeholder="Ex: 06 12 34 56 78"
              />
              {formik.touched.contact && formik.errors.contact && (
                <p className="text-red-500 text-xs mt-1">{formik.errors.contact}</p>
              )}
            </div>
          </div>

          <div className="mb-6">
            <ServicesSecondairesField
              services={services}
              idServicePrincipal={selectedServiceId}
              value={servicesSecondaires}
              onChange={setServicesSecondaires}
            />
          </div>

          <div className="mb-6">
            <SuperviseurLieField value={idUtilisateur} onChange={setIdUtilisateur} />
          </div>

          {/* === VÉHICULE === (uniquement si le service sélectionné en a besoin) */}
          {necessiteVehicule && (
          <>
          <h4 className="text-sm font-semibold text-[#d61353] mb-3 border-b pb-2">Informations véhicule</h4>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-4">
            <div>
              <label className="block text-sm font-medium mb-1">Type de panneau</label>
              <select
                name="type_panneau"
                value={formik.values.type_panneau}
                onChange={formik.handleChange}
                onBlur={formik.handleBlur}
                className="w-full px-3 py-2 border rounded-lg dark:bg-gray-800 dark:border-gray-700 border-gray-300 dark:border-gray-600"
              >
                <option value="">--Sélectionner--</option>
                <option value="PETIT">PETIT</option>
                <option value="GRAND">GRAND</option>
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium mb-1">Marque</label>
              <input
                type="text"
                name="marque"
                value={formik.values.marque}
                onChange={formik.handleChange}
                onBlur={formik.handleBlur}
                className="w-full px-3 py-2 border rounded-lg dark:bg-gray-800 dark:border-gray-700 border-gray-300 dark:border-gray-600"
                placeholder="Ex: Toyota"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-4">
            <div>
              <label className="block text-sm font-medium mb-1">Modèle</label>
              <input
                type="text"
                name="modele"
                value={formik.values.modele}
                onChange={formik.handleChange}
                onBlur={formik.handleBlur}
                className="w-full px-3 py-2 border rounded-lg dark:bg-gray-800 dark:border-gray-700 border-gray-300 dark:border-gray-600"
                placeholder="Ex: Hiace"
              />
            </div>
            <div>
              <label className="block text-sm font-medium mb-1">Couleur</label>
              <input
                type="text"
                name="couleur"
                value={formik.values.couleur}
                onChange={formik.handleChange}
                onBlur={formik.handleBlur}
                className="w-full px-3 py-2 border rounded-lg dark:bg-gray-800 dark:border-gray-700 border-gray-300 dark:border-gray-600"
                placeholder="Ex: Blanc"
              />
            </div>
          </div>


          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-6">
            <div>
              <label className="block text-sm font-medium mb-1">Plaque (immatriculation)</label>
              <input
                type="text"
                name="plaque"
                value={formik.values.plaque}
                onChange={formik.handleChange}
                onBlur={formik.handleBlur}
                className="w-full px-3 py-2 border rounded-lg dark:bg-gray-800 dark:border-gray-700 border-gray-300 dark:border-gray-600"
                placeholder="Ex: AB-123-CD"
              />
            </div>
          </div>

          <div className="mb-6">
            <label className="block text-sm font-medium mb-1">État général du véhicule (1-5)</label>
            <div className="flex gap-2">
              {[1, 2, 3, 4, 5].map((star) => (
                <button
                  type="button"
                  key={star}
                  onClick={() => formik.setFieldValue("etat_vehicule", star)}
                  className={`text-2xl transition-colors ${(formik.values.etat_vehicule || 0) >= star
                      ? "text-yellow-400"
                      : "text-gray-300 dark:text-gray-600"
                    }`}
                >
                  ★
                </button>
              ))}
            </div>
          </div>
          </>
          )}

          {/* === CHAMPS PERSONNALISÉS DU SERVICE === */}
          {champsActifs.length > 0 && (
            <>
              <h4 className="text-sm font-semibold text-[#d61353] mb-3 border-b pb-2">Champs additionnels</h4>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-6">
                {champsActifs.map((champ) => (
                  <div key={champ.id_champ_prestataire}>
                    <label className="block text-sm font-medium mb-1">
                      {champ.label} {champ.obligatoire && <span className="text-[#d61353]">*</span>}
                      {champ.unite && <span className="text-gray-400 font-normal"> ({champ.unite})</span>}
                    </label>
                    {champ.type_champ === "NOMBRE" && (
                      <input type="number" value={(donneesValues[champ.cle] as string) ?? ""} onChange={(e) => setDonnee(champ.cle, e.target.value)}
                        className="w-full px-3 py-2 border rounded-lg dark:bg-gray-800 dark:border-gray-700 border-gray-300 dark:border-gray-600" />
                    )}
                    {champ.type_champ === "TEXTE" && (
                      <input type="text" value={(donneesValues[champ.cle] as string) ?? ""} onChange={(e) => setDonnee(champ.cle, e.target.value)}
                        className="w-full px-3 py-2 border rounded-lg dark:bg-gray-800 dark:border-gray-700 border-gray-300 dark:border-gray-600" />
                    )}
                    {champ.type_champ === "HEURE" && (
                      <input type="time" value={(donneesValues[champ.cle] as string) ?? ""} onChange={(e) => setDonnee(champ.cle, e.target.value)}
                        className="w-full px-3 py-2 border rounded-lg dark:bg-gray-800 dark:border-gray-700 border-gray-300 dark:border-gray-600" />
                    )}
                    {champ.type_champ === "BOOLEEN" && (
                      <label className="flex items-center gap-2 h-9 text-sm">
                        <input type="checkbox" checked={Boolean(donneesValues[champ.cle])} onChange={(e) => setDonnee(champ.cle, e.target.checked)}
                          className="w-4 h-4 rounded" />
                        Oui
                      </label>
                    )}
                    {champ.type_champ === "LISTE_CHOIX" && (
                      <select value={(donneesValues[champ.cle] as string) ?? ""} onChange={(e) => setDonnee(champ.cle, e.target.value)}
                        className="w-full px-3 py-2 border rounded-lg dark:bg-gray-800 dark:border-gray-700 border-gray-300 dark:border-gray-600">
                        <option value="">Sélectionner…</option>
                        {(champ.options ?? []).map((o) => <option key={o} value={o}>{o}</option>)}
                      </select>
                    )}
                  </div>
                ))}
              </div>
            </>
          )}

          {/* === PHOTOS === */}
          <h4 className="text-sm font-semibold text-[#d61353] mb-3 border-b pb-2">Photos (Optionnel)</h4>
          <div className="mb-6">
            <PhotoZone
              label="Photos du prestataire"
              previews={previews}
              onAdd={ajouterPhotos}
              onRemove={retirerPhoto}
              onClear={viderPhotos}
            />
          </div>

          {/* === PAIEMENT MOMO === */}
          <h4 className="text-sm font-semibold text-[#d61353] mb-3 border-b pb-2">Informations de paiement MoMo</h4>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-6">
            <div>
              <label className="block text-sm font-medium mb-1">Numéro MoMo</label>
              <input
                type="text"
                name="numero_momo"
                value={formik.values.numero_momo}
                onChange={formik.handleChange}
                onBlur={formik.handleBlur}
                className="w-full px-3 py-2 border rounded-lg dark:bg-gray-800 dark:border-gray-700 border-gray-300 dark:border-gray-600"
                placeholder="Ex: 077 123 456"
              />
            </div>
            <div>
              <label className="block text-sm font-medium mb-1">Nom du compte MoMo</label>
              <input
                type="text"
                name="nom_compte_momo"
                value={formik.values.nom_compte_momo}
                onChange={formik.handleChange}
                onBlur={formik.handleBlur}
                className="w-full px-3 py-2 border rounded-lg dark:bg-gray-800 dark:border-gray-700 border-gray-300 dark:border-gray-600"
                placeholder="Ex: Jean Dupont"
              />
            </div>
          </div>

          {/* === DISPONIBILITÉ === */}
          <h4 className="text-sm font-semibold text-[#d61353] mb-3 border-b pb-2">Statut</h4>

          <div className="space-y-3 mb-6">
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                name="disponible"
                checked={formik.values.disponible}
                onChange={formik.handleChange}
                className="w-4 h-4 rounded"
              />
              <span className="text-sm font-medium">Disponible</span>
            </label>
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                name="contrat_valide"
                checked={!!formik.values.contrat_valide}
                onChange={(e) => formik.setFieldValue('contrat_valide', e.target.checked)}
                className="w-4 h-4 rounded"
              />
              <span className="text-sm font-medium">Contrat Validé</span>
            </label>
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                name="equipe_gps"
                checked={!!formik.values.equipe_gps}
                onChange={(e) => formik.setFieldValue('equipe_gps', e.target.checked)}
                className="w-4 h-4 rounded"
              />
              <span className="text-sm font-medium">Équipé GPS</span>
            </label>
          </div>

          {alerteDoublon && (
            <AlerteDoublonPrestataire
              alerte={alerteDoublon}
              onFermer={() => setAlerteDoublon(null)}
              onConfirmer={() => { confirmerDoublonRef.current = true; formik.submitForm() }}
              confirmationEnCours={submitting}
            />
          )}
          {/* Buttons */}
          <div className="sticky bottom-0 z-10 -mx-6 -mb-6 px-6 py-4 flex justify-between gap-3 border-t border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800">
            <button
              type="button"
              onClick={onClose}
              disabled={submitting}
              className="px-4 py-2 rounded-lg bg-gray-200 hover:bg-gray-300 dark:bg-gray-700 dark:hover:bg-gray-600 text-gray-800 dark:text-gray-200 disabled:opacity-50 transition max-sm:h-11 max-sm:flex-1"
            >
              Annuler
            </button>
            <Button
              type="submit"
              loading={submitting}
              disabled={enCompression}
              className="px-4 py-2 rounded-lg bg-[#d61353] hover:bg-[#b01044] text-white disabled:opacity-50 transition"
            >
              Créer
            </Button>
          </div>
        </form>
      </div>
    </div>
  )
}
