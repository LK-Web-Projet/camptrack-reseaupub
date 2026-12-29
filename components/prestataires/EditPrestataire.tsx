"use client"

import { useState, useEffect, useMemo, useRef } from "react"
import { useFormik } from "formik"
import * as Yup from "yup"
import { X, UploadCloud, Trash2, Undo2, FileText, File as FileIcon } from "lucide-react"
import { useAuth } from "@/app/context/AuthContext"
import { ouvrirFichierSigne } from "@/components/shared/ouvrirFichierSigne"
import { toast } from "react-toastify"
import { Button } from "@/components/ui/button"
import { useServiceChampsPrestataire } from "@/hooks/useServiceChampsPrestataire"
import { useDonneesPrestataire } from "@/hooks/useDonneesPrestataire"
import { reponsesDifferentes } from "@/lib/business/reglesServicesPrestataire"
import { buildDonneesPayload } from "@/lib/prestataires/donneesPayload"
import ToutRegrouperModal from "@/components/paiements/ToutRegrouperModal"
import SuperviseurLieField, { type UtilisateurLie } from "@/components/prestataires/SuperviseurLieField"
import ServicesSecondairesField, { servicesCompatibles } from "@/components/prestataires/ServicesSecondairesField"
import BadgeExpiration, { jourExpiration } from "@/components/prestataires/BadgeExpiration"
import AlerteDoublonPrestataire, { lireAlerteDoublon, type AlerteDoublon } from "@/components/prestataires/AlerteDoublonPrestataire"
import PhotoZone from "@/components/shared/PhotoZone"
import { usePhotosFormulaire } from "@/hooks/usePhotosFormulaire"

interface Service {
  id_service: string
  nom: string
  code?: string
  famille?: string
}

interface PrestatairePhoto {
  id_photo: string
  url: string
}

interface PrestataireFichier {
  id_fichier: string
  url: string
  nom: string
  type?: string
  date_expiration?: string | null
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
  service?: { id_service?: string; nom?: string }
  services_secondaires?: { service: { id_service: string; nom: string; code?: string } }[]
  disponible: boolean
  photos?: PrestatairePhoto[]
  fichiers?: PrestataireFichier[]
  etat_vehicule?: number | null
  numero_momo?: string
  nom_compte_momo?: string
  donnees?: Record<string, unknown> | null
  utilisateur?: UtilisateurLie | null
}

interface EditPrestaireModalProps {
  isOpen: boolean
  onClose: () => void
  prestataire: Prestataire | null
  services: Service[]
  onEditPrestataire: (prestataire: Prestataire) => void
}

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

export default function EditPrestaireModal({ isOpen, onClose, prestataire, services, onEditPrestataire }: EditPrestaireModalProps) {
  const { apiClient, hasPermission } = useAuth()
  // Le compte MoMo reçoit les paiements : modifiable seulement avec le droit dédié (contrôlé aussi par l'API)
  const peutModifierMomo = hasPermission("prestataires.modification_momo")
  const [submitting, setSubmitting] = useState(false)
  // Fiche existante qui ressemble à la saisie (refus 409 de l'API) ; la confirmation d'un homonyme
  // renvoie le formulaire avec confirmer_doublon.
  const [alerteDoublon, setAlerteDoublon] = useState<AlerteDoublon | null>(null)
  const confirmerDoublonRef = useRef(false)

  // Photo states
  const {
    previews,
    ajouter: ajouterPhotos,
    retirer: retirerPhoto,
    vider: viderPhotos,
    enCompression,
  } = usePhotosFormulaire()
  const newPhotos = previews.map(p => p.file)
  const [existingPhotos, setExistingPhotos] = useState<PrestatairePhoto[]>([])
  const [deletedPhotoIds, setDeletedPhotoIds] = useState<string[]>([])
  
  // File states
  const [newFiles, setNewFiles] = useState<File[]>([])
  const [existingFiles, setExistingFiles] = useState<PrestataireFichier[]>([])
  const [deletedFileIds, setDeletedFileIds] = useState<string[]>([])
  // Dates d'expiration ("AAAA-MM-JJ", vide = aucune) : des nouveaux documents (même ordre que newFiles)
  // et des documents existants modifiés (par id_fichier).
  const [newFileDates, setNewFileDates] = useState<string[]>([])
  const [existingFileDates, setExistingFileDates] = useState<Record<string, string>>({})
  const documentInputRef = useRef<HTMLInputElement>(null)

  // Champs personnalisés dynamiques du service sélectionné (voir DetailService > Champs personnalisés du prestataire)
  const [selectedServiceId, setSelectedServiceId] = useState("")
  const [servicesSecondaires, setServicesSecondaires] = useState<string[]>([])
  const [idUtilisateur, setIdUtilisateur] = useState("")
  // Fiche qui vient d'être reliée : proposer de regrouper ses paiements déjà créés
  const [aRegrouper, setARegrouper] = useState<string | null>(null)
  const { necessiteVehicule, champsActifs } = useServiceChampsPrestataire(selectedServiceId, servicesSecondaires)
  const { donneesValues, setDonneesValues, setDonnee } = useDonneesPrestataire(champsActifs)

  // Initialisation des photos existantes
  useEffect(() => {
    // Photos
    if (prestataire?.photos) {
      setExistingPhotos(prestataire.photos)
    } else {
      setExistingPhotos([])
    }
    viderPhotos()
    setDeletedPhotoIds([])

    // Documents
    if (prestataire?.fichiers) {
      setExistingFiles(prestataire.fichiers)
    } else {
      setExistingFiles([])
    }
    setAlerteDoublon(null)
    setNewFiles([])
    setNewFileDates([])
    setExistingFileDates({})
    setDeletedFileIds([])
  }, [prestataire, isOpen, viderPhotos])

  // Trouver l'ID du service
  const initialServiceId = useMemo(() => {
    if (prestataire?.service?.id_service) return prestataire.service.id_service
    if (prestataire?.service?.nom && services.length > 0) {
      const found = services.find((s) => s.nom === prestataire.service?.nom)
      return found ? found.id_service : ""
    }
    return ""
  }, [prestataire, services])

  // Initialise le service sélectionné et les champs personnalisés déjà saisis à l'ouverture.
  useEffect(() => {
    setSelectedServiceId(initialServiceId)
    setServicesSecondaires((prestataire?.services_secondaires ?? []).map((s) => s.service.id_service))
    setIdUtilisateur(prestataire?.utilisateur?.id_user ?? "")
    setDonneesValues((prestataire?.donnees as Record<string, string | boolean> | null) ?? {})
  }, [initialServiceId, prestataire, setDonneesValues])

  // Les réponses communes à l'ancien et au nouveau service sont gardées (useDonneesPrestataire) ; celles
  // des champs qui ne sont plus affichés ne sont pas envoyées.
  function handleServiceChange(newServiceId: string) {
    setSelectedServiceId(newServiceId)
    // Ne garder que les services secondaires encore compatibles avec le nouveau service principal.
    const compatibles = new Set(servicesCompatibles(services, newServiceId).map((s) => s.id_service))
    setServicesSecondaires((prev) => prev.filter((id) => compatibles.has(id)))
  }

  // --- Photo Handling ---
  const handleMarkPhotoForDeletion = (id: string) => {
    if (!deletedPhotoIds.includes(id)) {
      setDeletedPhotoIds(prev => [...prev, id])
    }
  }

  const handleUndoDeletion = (id: string) => {
    setDeletedPhotoIds(prev => prev.filter(photoId => photoId !== id))
  }

  // --- Document Handling ---
  const handleAddNewFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files) {
      const ajoutes = Array.from(e.target.files || [])
      setNewFiles(prev => [...prev, ...ajoutes])
      setNewFileDates(prev => [...prev, ...ajoutes.map(() => "")])
      e.target.value = ""
    }
  }

  const handleRemoveNewFile = (indexToRemove: number) => {
    setNewFiles(prev => prev.filter((_, index) => index !== indexToRemove))
    setNewFileDates(prev => prev.filter((_, index) => index !== indexToRemove))
  }

  const handleMarkFileForDeletion = (id: string) => {
    if (!deletedFileIds.includes(id)) {
      setDeletedFileIds(prev => [...prev, id])
    }
  }

  const handleUndoFileDeletion = (id: string) => {
    setDeletedFileIds(prev => prev.filter(fileId => fileId !== id))
  }

  const formik = useFormik({
    enableReinitialize: true,
    initialValues: {
      nom: prestataire?.nom || "",
      prenom: prestataire?.prenom || "",
      contact: prestataire?.contact || "",
      id_service: initialServiceId,
      disponible: prestataire?.disponible ?? true,
      type_panneau: prestataire?.type_panneau || "",
      couleur: prestataire?.couleur || "",
      marque: prestataire?.marque || "",
      modele: prestataire?.modele || "",
      plaque: prestataire?.plaque || "",
      id_verification: prestataire?.id_verification || "",
      contrat_valide: prestataire?.contrat_valide ?? false,
      equipe_gps: prestataire?.equipe_gps ?? false,
      etat_vehicule: prestataire?.etat_vehicule || 0,
      numero_momo: prestataire?.numero_momo || "",        
      nom_compte_momo: prestataire?.nom_compte_momo || "", 
    },
    validationSchema,
    onSubmit: async (values) => {
      for (const champ of champsActifs) {
        if (champ.obligatoire && (donneesValues[champ.cle] == null || donneesValues[champ.cle] === "")) {
          toast.error(`Le champ "${champ.label}" est requis`)
          return
        }
      }
      setSubmitting(true)
      try {
        if (!prestataire) throw new Error("Prestataire introuvable")

        // 1. Upload new photos
        const addedPhotoUrls: string[] = []
        for (const photoFile of newPhotos) {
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
          addedPhotoUrls.push(uploadJson.url)
        }

        // 1.5. Upload new files
        const addedFilesData: { url: string, nom: string, type: string, date_expiration: string | null }[] = []
        for (const [indexDoc, docFile] of newFiles.entries()) {
          const formData = new FormData()
          formData.append("file", docFile)

          const uploadRes = await apiClient("/api/prestataires/upload", {
            method: "POST",
            body: formData,
          })

          if (!uploadRes.ok) throw new Error(`Erreur upload fichier: ${docFile.name}`)

          const uploadJson = await uploadRes.json()
          addedFilesData.push({
            url: uploadJson.url,
            nom: docFile.name,
            type: docFile.type,
            date_expiration: newFileDates[indexDoc] || null
          })
        }

        // 2. Update Prestataire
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
          numero_momo: values.numero_momo || null,
          nom_compte_momo: values.nom_compte_momo || null,
          donnees: buildDonneesPayload(champsActifs, donneesValues, { effacerVides: true }),
          confirmer_doublon: confirmerDoublonRef.current,
          addedPhotos: addedPhotoUrls, // URLs of newly uploaded photos
          deletedPhotoIds: deletedPhotoIds, // IDs of photos to delete
          addedFiles: addedFilesData,
          deletedFileIds: deletedFileIds,
          // Dates d'expiration changées sur les documents déjà enregistrés
          updatedFiles: existingFiles
            .filter(f => existingFileDates[f.id_fichier] !== undefined && existingFileDates[f.id_fichier] !== jourExpiration(f.date_expiration))
            .map(f => ({ id_fichier: f.id_fichier, date_expiration: existingFileDates[f.id_fichier] || null }))
        }

        const res = await apiClient(`/api/prestataires/${prestataire.id_prestataire}`, {
          method: "PUT",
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
          const msg = typeof err?.error === "string" ? err.error : "Erreur lors de la mise à jour"
          throw new Error(msg)
        }

        const data = await res.json()
        const updated: Prestataire = data.prestataire
        setAlerteDoublon(null)
        toast.success(data.message || "Prestataire mis à jour")
        for (const avertissement of (data.avertissements ?? []) as string[]) toast.warning(avertissement, { autoClose: 10000 })
        if (idUtilisateur && idUtilisateur !== prestataire.utilisateur?.id_user && hasPermission("paiements.ecriture")) setARegrouper(prestataire.id_prestataire)
        onEditPrestataire(updated)
        onClose()
      } catch (err: unknown) {
        console.error(err)
        const msg = err instanceof Error ? err.message : "Erreur lors de la mise à jour"
        toast.error(msg)
      } finally {
        setSubmitting(false)
      }
    },
  })

  if (aRegrouper) return <ToutRegrouperModal apresLien idPrestataire={aRegrouper} onClose={() => setARegrouper(null)} />
  if (!isOpen || !prestataire) return null

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 max-sm:items-end max-sm:p-0">
      <div className="fixed inset-0 bg-black/50 backdrop-blur-sm" onClick={onClose} />
      <div className="relative z-10 bg-white dark:bg-gray-800 rounded-2xl shadow-2xl w-full max-w-2xl max-h-[90vh] overflow-y-auto p-6 max-sm:w-full max-sm:mx-0 max-sm:rounded-b-none max-sm:max-h-[92dvh] max-sm:border-b-[length:env(safe-area-inset-bottom)] max-sm:border-b-transparent max-sm:animate-in max-sm:slide-in-from-bottom max-sm:duration-200">
        <div className="flex items-center justify-between mb-4">
          <h3 className="text-lg font-bold text-[#d61353]">Modifier les informations du prestataire</h3>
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
                onChange={(e) => { formik.handleChange(e); handleServiceChange(e.target.value) }}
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
            <SuperviseurLieField value={idUtilisateur} onChange={setIdUtilisateur} actuel={prestataire.utilisateur} idPrestataire={prestataire.id_prestataire} />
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
            <div>
              <label className="block text-sm font-medium mb-1">ID Vérification (Auto)</label>
              <input
                type="text"
                name="id_verification"
                value={formik.values.id_verification}
                readOnly
                disabled
                className="w-full px-3 py-2 border rounded-lg bg-gray-100 dark:bg-gray-800 border-gray-300 dark:border-gray-700 text-gray-500 cursor-not-allowed"
                placeholder="Généré automatiquement"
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
                    {reponsesDifferentes(champ, prestataire.donnees).length > 0 && (
                      <p className="text-xs text-amber-600 dark:text-amber-400 mt-1">
                        Autre réponse déjà enregistrée : {reponsesDifferentes(champ, prestataire.donnees).map((v) => champ.type_champ === "BOOLEEN" ? (v ? "Oui" : "Non") : String(v)).join(", ")}.
                        Enregistrer gardera seulement la réponse affichée.
                      </p>
                    )}
                  </div>
                ))}
              </div>
            </>
          )}

          {/* === PHOTOS === */}
          <h4 className="text-sm font-semibold text-[#d61353] mb-3 border-b pb-2">Photos</h4>
          <div className="mb-6">
            <div className="flex flex-col space-y-4">
              {/* Existing Photos */}
              {existingPhotos.length > 0 && (
                <div className="flex flex-wrap gap-2 mb-2">
                  {existingPhotos.map((photo) => {
                    const isDeleted = deletedPhotoIds.includes(photo.id_photo);
                    return (
                      <div key={photo.id_photo} className={`relative w-24 h-24 rounded-lg overflow-hidden border ${isDeleted ? 'opacity-50 grayscale' : ''}`}>
                        <img src={photo.url} alt="Photo existante" className="w-full h-full object-cover" />
                        <div className="absolute top-1 right-1">
                          {isDeleted ? (
                            <button
                              type="button"
                              onClick={() => handleUndoDeletion(photo.id_photo)}
                              className="p-1 bg-green-500 text-white rounded-full hover:bg-green-600"
                              title="Annuler suppression"
                            >
                              <Undo2 size={12} />
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => handleMarkPhotoForDeletion(photo.id_photo)}
                              className="p-1 bg-red-500 text-white rounded-full hover:bg-red-600"
                              title="Supprimer"
                            >
                              <Trash2 size={12} />
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              {/* Add New Photos */}
              {/* Déjà des photos : la caméra ne démarre pas seule, on vient souvent corriger autre chose */}
              <PhotoZone
                label="Ajouter des photos"
                cameraAuto={existingPhotos.length === 0}
                previews={previews}
                onAdd={ajouterPhotos}
                onRemove={retirerPhoto}
                onClear={viderPhotos}
              />
            </div>
          </div>

          {/* === PAIEMENT MOMO === */}
          <h4 className="text-sm font-semibold text-[#d61353] mb-3 border-b pb-2">
            Informations de paiement MoMo
          </h4>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-6">
            <div>
              <label className="block text-sm font-medium mb-1">Numéro MoMo</label>
              <input
                type="text"
                name="numero_momo"
                value={formik.values.numero_momo}
                onChange={formik.handleChange}
                onBlur={formik.handleBlur}
                disabled={!peutModifierMomo}
                title={peutModifierMomo ? undefined : "Vous n'avez pas le droit de modifier le compte MoMo"}
                className="w-full px-3 py-2 border rounded-lg dark:bg-gray-800 dark:border-gray-700 border-gray-300 dark:border-gray-600 disabled:opacity-60 disabled:cursor-not-allowed"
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
                disabled={!peutModifierMomo}
                title={peutModifierMomo ? undefined : "Vous n'avez pas le droit de modifier le compte MoMo"}
                className="w-full px-3 py-2 border rounded-lg dark:bg-gray-800 dark:border-gray-700 border-gray-300 dark:border-gray-600 disabled:opacity-60 disabled:cursor-not-allowed"
                placeholder="Ex: Jean Dupont"
              />
            </div>
          </div>

          {/* === DOCUMENTS === */}
          <h4 className="text-sm font-semibold text-[#d61353] mb-3 border-b pb-2">Documents Administratifs</h4>
          <div className="mb-6">
            <div className="space-y-3">
              {/* Documents existants */}
              {existingFiles.length > 0 && (
                <div className="grid grid-cols-1 gap-2">
                  {existingFiles.map((file) => {
                    const isDeleted = deletedFileIds.includes(file.id_fichier)
                    return (
                      <div key={file.id_fichier} className={`flex items-center justify-between p-3 border rounded-lg bg-white dark:bg-gray-800 ${isDeleted ? 'opacity-50 bg-gray-50' : ''}`}>
                        <div className="flex items-center gap-3 overflow-hidden">
                          <div className="p-2 bg-gray-100 dark:bg-gray-700 rounded-lg">
                            <FileText className="w-5 h-5 text-blue-600" />
                          </div>
                          <div className="min-w-0">
                            <a href={file.url} target="_blank" rel="noopener noreferrer" onClick={(e) => { e.preventDefault(); ouvrirFichierSigne(apiClient, `/api/prestataires/${prestataire.id_prestataire}/files/${file.id_fichier}`, "Impossible d'ouvrir le document") }} className={`text-sm font-medium truncate hover:underline ${isDeleted ? 'line-through text-gray-500 pointer-events-none' : 'text-blue-600'}`}>
                              {file.nom}
                            </a>
                            <p className="text-xs text-gray-500 flex items-center gap-1.5 flex-wrap">
                              {file.type || 'Document'}
                              <BadgeExpiration date={existingFileDates[file.id_fichier] ?? file.date_expiration} />
                            </p>
                          </div>
                        </div>
                        <div className="flex items-center gap-2 flex-shrink-0 ml-2">
                          <label className="flex flex-col items-end" title="Date d'expiration du document">
                            <span className="text-[10px] uppercase tracking-wide text-gray-400">Expire le</span>
                            <input
                              type="date"
                              value={existingFileDates[file.id_fichier] ?? jourExpiration(file.date_expiration)}
                              onChange={(e) => setExistingFileDates(prev => ({ ...prev, [file.id_fichier]: e.target.value }))}
                              disabled={isDeleted}
                              className="text-xs px-2 py-1 border border-gray-300 dark:border-gray-600 rounded-md dark:bg-gray-800 disabled:opacity-50"
                            />
                          </label>
                          {isDeleted ? (
                            <button
                              type="button"
                              onClick={() => handleUndoFileDeletion(file.id_fichier)}
                              className="p-1.5 text-green-600 hover:bg-green-50 rounded-lg transition"
                              title="Annuler suppression"
                            >
                              <Undo2 size={16} />
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => handleMarkFileForDeletion(file.id_fichier)}
                              className="p-1.5 text-red-600 hover:bg-red-50 rounded-lg transition"
                              title="Supprimer"
                            >
                              <Trash2 size={16} />
                            </button>
                          )}
                        </div>
                      </div>
                    )
                  })}
                </div>
              )}

              {/* Nouveaux documents */}
              {newFiles.length > 0 && (
                <div className="grid grid-cols-1 gap-2">
                  {newFiles.map((file, index) => (
                    <div key={index} className="flex items-center justify-between p-3 border border-green-200 bg-green-50 dark:bg-green-900/10 rounded-lg">
                      <div className="flex items-center gap-3 overflow-hidden">
                        <div className="p-2 bg-white dark:bg-gray-800 rounded-lg border border-green-100">
                          <FileIcon className="w-5 h-5 text-green-600" />
                        </div>
                        <div className="min-w-0">
                          <p className="text-sm font-medium truncate">{file.name}</p>
                          <p className="text-xs text-gray-500">{(file.size / 1024).toFixed(0)} KB • Nouveau</p>
                        </div>
                      </div>
                      <label className="flex flex-col items-end flex-shrink-0 ml-2" title="Date d'expiration (facultative)">
                        <span className="text-[10px] uppercase tracking-wide text-gray-400">Expire le (facultatif)</span>
                        <input
                          type="date"
                          value={newFileDates[index] ?? ""}
                          onChange={(e) => setNewFileDates(prev => prev.map((d, i) => i === index ? e.target.value : d))}
                          className="text-xs px-2 py-1 border border-gray-300 dark:border-gray-600 rounded-md dark:bg-gray-800"
                        />
                      </label>
                      <button
                        type="button"
                        onClick={() => handleRemoveNewFile(index)}
                        className="p-1.5 text-gray-500 hover:text-red-500 hover:bg-white rounded-lg transition"
                      >
                        <X size={16} />
                      </button>
                    </div>
                  ))}
                </div>
              )}

              {/* Bouton d'ajout */}
              <div className="mt-2">
                <button
                  type="button"
                  onClick={() => documentInputRef.current?.click()}
                  className="flex items-center gap-2 px-4 py-2 bg-white border border-gray-300 dark:border-gray-700 hover:bg-gray-50 dark:hover:bg-gray-800 text-gray-700 dark:text-gray-300 rounded-lg text-sm font-medium transition w-full justify-center border-dashed"
                >
                  <UploadCloud size={16} />
                  Ajouter un document (PDF, Word, Excel...)
                </button>
                <input
                  ref={documentInputRef}
                  type="file"
                  accept=".pdf,.doc,.docx,.xls,.xlsx"
                  multiple
                  className="hidden"
                  onChange={handleAddNewFile}
                />
              </div>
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
              Enregistrer
            </Button>
          </div>
        </form>
      </div>
    </div>
  )
}