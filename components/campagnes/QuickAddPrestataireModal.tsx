"use client"

import { useState, useEffect, useRef } from "react"
import { useFormik } from "formik"
import * as Yup from "yup"
import { X, Loader2 } from "lucide-react"
import { useAuth } from "@/app/context/AuthContext"
import { toast } from "react-toastify"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog"
import { useServiceChampsPrestataire } from "@/hooks/useServiceChampsPrestataire"
import { buildDonneesPayload } from "@/lib/prestataires/donneesPayload"
import AlerteDoublonPrestataire, { lireAlerteDoublon, type AlerteDoublon } from "@/components/prestataires/AlerteDoublonPrestataire"

interface Service {
    id_service: string
    nom: string
}

interface QuickAddPrestataireModalProps {
    isOpen: boolean
    onClose: () => void
    onSuccess: (newPrestataire: any) => void
}

const validationSchema = Yup.object().shape({
    nom: Yup.string().required("Le nom est requis"),
    prenom: Yup.string().required("Le prénom est requis"),
    contact: Yup.string().required("Le contact est requis"),
    id_service: Yup.string().required("Le service est requis"),
    // id_verification removed
    type_panneau: Yup.string().optional(),
    plaque: Yup.string().optional(),
    numero_momo: Yup.string().optional(),        
    nom_compte_momo: Yup.string().optional(),
})

export default function QuickAddPrestataireModal({ isOpen, onClose, onSuccess, defaultServiceId, defaultServiceName }: QuickAddPrestataireModalProps & { defaultServiceId?: string, defaultServiceName?: string }) {
    const { apiClient } = useAuth()
    const [services, setServices] = useState<Service[]>([])
    // Fiche existante qui ressemble à la saisie (refus 409 de l'API) ; la confirmation d'un homonyme
    // renvoie le formulaire avec confirmer_doublon.
    const [alerteDoublon, setAlerteDoublon] = useState<AlerteDoublon | null>(null)
    const confirmerDoublonRef = useRef(false)
    useEffect(() => { if (!isOpen) setAlerteDoublon(null) }, [isOpen])
    const [loadingServices, setLoadingServices] = useState(false)
    const [selectedServiceId, setSelectedServiceId] = useState(defaultServiceId || "")
    const { necessiteVehicule, champsActifs } = useServiceChampsPrestataire(selectedServiceId)
    const [donneesValues, setDonneesValues] = useState<Record<string, string | boolean>>({})
    function setDonnee(cle: string, valeur: string | boolean) {
        setDonneesValues((prev) => ({ ...prev, [cle]: valeur }))
    }

    useEffect(() => {
        if (isOpen) {
            setSelectedServiceId(defaultServiceId || "")
            setDonneesValues({})
        }
    }, [isOpen, defaultServiceId])

    // Fetch services when modal opens
    useEffect(() => {
        if (isOpen && services.length === 0 && !defaultServiceId) {
            const fetchServices = async () => {
                setLoadingServices(true)
                try {
                    const res = await apiClient("/api/services?page=1&limit=100")
                    if (res.ok) {
                        const data = await res.json()
                        setServices(data.services || [])
                    }
                } catch (err) {
                    console.error("Erreur services:", err)
                } finally {
                    setLoadingServices(false)
                }
            }
            fetchServices()
        }
    }, [isOpen, apiClient, services.length, defaultServiceId])

    const formik = useFormik({
        initialValues: {
            nom: "",
            prenom: "",
            contact: "",
            id_service: defaultServiceId || "",
            // id_verification removed
            type_panneau: "",
            plaque: "",
            disponible: true, // Default
            numero_momo: "",       
            nom_compte_momo: "",  
        },
        enableReinitialize: true,
        validationSchema,
        onSubmit: async (values, { setSubmitting, resetForm }) => {
            for (const champ of champsActifs) {
                if (champ.obligatoire && (donneesValues[champ.cle] === undefined || donneesValues[champ.cle] === "")) {
                    toast.error(`Le champ "${champ.label}" est requis`)
                    return
                }
            }
            try {
                const body = {
                    nom: values.nom,
                    prenom: values.prenom,
                    contact: values.contact,
                    id_service: values.id_service,
                    disponible: values.disponible,
                    // Champs véhicule omis si le service n'en a pas besoin — pas de valeurs vides
                    // fabriquées pour des champs non affichés (cf. HISTORIQUE.md)
                    ...(necessiteVehicule ? {
                        type_panneau: values.type_panneau || "",
                        plaque: values.plaque || "",
                        contrat_valide: false, // Défaut pour l'ajout rapide
                        equipe_gps: false,     // Défaut pour l'ajout rapide
                    } : {}),
                    numero_momo: values.numero_momo || null,
                    nom_compte_momo: values.nom_compte_momo || null,
                    donnees: buildDonneesPayload(champsActifs, donneesValues),
                    confirmer_doublon: confirmerDoublonRef.current,
                }

                const res = await apiClient("/api/prestataires", {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify(body),
                })

                confirmerDoublonRef.current = false
                if (!res.ok) {
                    const err = await res.json().catch(() => ({}))
                    const alerte = lireAlerteDoublon(res.status, err)
                    if (alerte) {
                        setAlerteDoublon(alerte)
                        return
                    }
                    throw new Error(err.error || "Erreur lors de la création")
                }

                const data = await res.json()
                setAlerteDoublon(null)
                toast.success("Prestataire ajouté rapidement !")
                onSuccess(data.prestataire)
                resetForm()
                onClose()
            } catch (err: any) {
                toast.error(err.message || "Erreur création prestataire")
            } finally {
                setSubmitting(false)
            }
        },
    })

    return (
        <Dialog open={isOpen} onOpenChange={(open) => !open && onClose()}>
            <DialogContent className="sm:max-w-[500px]">
                <DialogHeader>
                    <DialogTitle className="text-[#d61353] flex items-center gap-2">
                        ⚡ Ajout Rapide Prestataire
                    </DialogTitle>
                </DialogHeader>

                <form onSubmit={formik.handleSubmit} className="space-y-4 py-2">

                    <div className="grid grid-cols-2 gap-4">
                        <div className="space-y-2">
                            <Label htmlFor="nom">Nom *</Label>
                            <Input
                                id="nom"
                                placeholder="Nom"
                                {...formik.getFieldProps("nom")}
                                className={formik.touched.nom && formik.errors.nom ? "border-red-500" : ""}
                            />
                            {formik.touched.nom && formik.errors.nom && (
                                <p className="text-red-500 text-xs">{formik.errors.nom}</p>
                            )}
                        </div>

                        <div className="space-y-2">
                            <Label htmlFor="prenom">Prénom *</Label>
                            <Input
                                id="prenom"
                                placeholder="Prénom"
                                {...formik.getFieldProps("prenom")}
                                className={formik.touched.prenom && formik.errors.prenom ? "border-red-500" : ""}
                            />
                            {formik.touched.prenom && formik.errors.prenom && (
                                <p className="text-red-500 text-xs">{formik.errors.prenom}</p>
                            )}
                        </div>
                    </div>

                    <div className="grid grid-cols-2 gap-4">
                        <div className="space-y-2">
                            <Label htmlFor="id_service">Service *</Label>
                            {defaultServiceId ? (
                                <Input
                                    value={defaultServiceName || "Service imposé"}
                                    disabled
                                    className="bg-gray-100 text-gray-500"
                                />
                            ) : (
                                <Select
                                    value={formik.values.id_service}
                                    onValueChange={(val) => { formik.setFieldValue("id_service", val); setSelectedServiceId(val); setDonneesValues({}) }}
                                >
                                    <SelectTrigger className={formik.touched.id_service && formik.errors.id_service ? "border-red-500" : ""}>
                                        <SelectValue placeholder={loadingServices ? "Chargement..." : "Sélectionner un service"} />
                                    </SelectTrigger>
                                    <SelectContent>
                                        {services.map((s) => (
                                            <SelectItem key={s.id_service} value={s.id_service}>{s.nom}</SelectItem>
                                        ))}
                                    </SelectContent>
                                </Select>
                            )}
                            {formik.touched.id_service && formik.errors.id_service && (
                                <p className="text-red-500 text-xs">{formik.errors.id_service}</p>
                            )}
                        </div>

                        {necessiteVehicule && (
                        <div className="space-y-2">
                            <Label htmlFor="type_panneau">Type Panneau</Label>
                            <Select
                                value={formik.values.type_panneau}
                                onValueChange={(val) => formik.setFieldValue("type_panneau", val)}
                            >
                                <SelectTrigger className={formik.touched.type_panneau && formik.errors.type_panneau ? "border-red-500" : ""}>
                                    <SelectValue placeholder="Choisir" />
                                </SelectTrigger>
                                <SelectContent>
                                    <SelectItem value="PETIT">PETIT</SelectItem>
                                    <SelectItem value="GRAND">GRAND</SelectItem>
                                </SelectContent>
                            </Select>
                            {formik.touched.type_panneau && formik.errors.type_panneau && (
                                <p className="text-red-500 text-xs">{formik.errors.type_panneau}</p>
                            )}
                        </div>
                        )}
                    </div>

                    <div className="space-y-2">
                        <Label htmlFor="contact">Contact *</Label>
                        <Input
                            id="contact"
                            placeholder="Téléphone / Email"
                            {...formik.getFieldProps("contact")}
                            className={formik.touched.contact && formik.errors.contact ? "border-red-500" : ""}
                        />
                        {formik.touched.contact && formik.errors.contact && (
                            <p className="text-red-500 text-xs">{formik.errors.contact}</p>
                        )}
                    </div>



                    {necessiteVehicule && (
                    <div className="space-y-2">
                        <Label htmlFor="plaque">Plaque (Immatriculation)</Label>
                        <Input
                            id="plaque"
                            placeholder="Ex: AB-123-CD"
                            {...formik.getFieldProps("plaque")}
                        />
                    </div>
                    )}

                    {/* === CHAMPS PERSONNALISÉS DU SERVICE === */}
                    {champsActifs.length > 0 && (
                        <div className="border-t border-gray-200 dark:border-gray-700 pt-4 mt-2">
                            <p className="text-xs font-semibold text-[#d61353] mb-3">Champs additionnels</p>
                            <div className="grid grid-cols-2 gap-4">
                                {champsActifs.map((champ) => (
                                    <div key={champ.id_champ_prestataire} className="space-y-2">
                                        <Label>
                                            {champ.label} {champ.obligatoire && <span className="text-[#d61353]">*</span>}
                                            {champ.unite && <span className="text-gray-400 font-normal"> ({champ.unite})</span>}
                                        </Label>
                                        {champ.type_champ === "NOMBRE" && (
                                            <Input type="number" value={(donneesValues[champ.cle] as string) ?? ""} onChange={(e) => setDonnee(champ.cle, e.target.value)} />
                                        )}
                                        {champ.type_champ === "TEXTE" && (
                                            <Input type="text" value={(donneesValues[champ.cle] as string) ?? ""} onChange={(e) => setDonnee(champ.cle, e.target.value)} />
                                        )}
                                        {champ.type_champ === "HEURE" && (
                                            <Input type="time" value={(donneesValues[champ.cle] as string) ?? ""} onChange={(e) => setDonnee(champ.cle, e.target.value)} />
                                        )}
                                        {champ.type_champ === "BOOLEEN" && (
                                            <label className="flex items-center gap-2 h-9 text-sm">
                                                <input type="checkbox" checked={Boolean(donneesValues[champ.cle])} onChange={(e) => setDonnee(champ.cle, e.target.checked)}
                                                    className="w-4 h-4 rounded" />
                                                Oui
                                            </label>
                                        )}
                                        {champ.type_champ === "LISTE_CHOIX" && (
                                            <Select value={(donneesValues[champ.cle] as string) ?? ""} onValueChange={(val) => setDonnee(champ.cle, val)}>
                                                <SelectTrigger><SelectValue placeholder="Sélectionner…" /></SelectTrigger>
                                                <SelectContent>
                                                    {(champ.options ?? []).map((o) => <SelectItem key={o} value={o}>{o}</SelectItem>)}
                                                </SelectContent>
                                            </Select>
                                        )}
                                    </div>
                                ))}
                            </div>
                        </div>
                    )}

                    {/* === PAIEMENT MOMO (AJOUT RAPIDE) === */}
                    <div className="border-t border-gray-200 dark:border-gray-700 pt-4 mt-2">
                        <p className="text-xs font-semibold text-[#d61353] mb-3">Informations de paiement MoMo (optionnel)</p>
                        <div className="grid grid-cols-2 gap-4">
                            <div className="space-y-2">
                                <Label htmlFor="numero_momo">Numéro MoMo</Label>
                                <Input
                                    id="numero_momo"
                                    placeholder="Ex: 077 123 456"
                                    {...formik.getFieldProps("numero_momo")}
                                />
                            </div>
                            <div className="space-y-2">
                                <Label htmlFor="nom_compte_momo">Nom du compte MoMo</Label>
                                <Input
                                    id="nom_compte_momo"
                                    placeholder="Ex: Jean Dupont"
                                    {...formik.getFieldProps("nom_compte_momo")}
                                />
                            </div>
                        </div>
                    </div>

                    {/* id_verification input removed */}

                    {alerteDoublon && (
                      <AlerteDoublonPrestataire
                        alerte={alerteDoublon}
                        onFermer={() => setAlerteDoublon(null)}
                        onConfirmer={() => { confirmerDoublonRef.current = true; formik.submitForm() }}
                        confirmationEnCours={formik.isSubmitting}
                      />
                    )}

                    <DialogFooter className="gap-2 pt-4">
                        <Button type="button" variant="outline" onClick={onClose}>
                            Annuler
                        </Button>
                        <Button
                            type="submit"
                            className="bg-[#d61353] hover:bg-[#b01044]"
                            disabled={formik.isSubmitting}
                        >
                            {formik.isSubmitting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                            Créer Prestataire
                        </Button>
                    </DialogFooter>

                </form>
            </DialogContent>
        </Dialog>
    )
}
