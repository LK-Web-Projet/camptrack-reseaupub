"use client"

import { chargerToutesLesPages } from "@/lib/utils/toutesLesPages"
import { useState, useEffect } from "react"
import { useAuth } from "@/app/context/AuthContext"
import { toast } from "react-toastify"
import { CalendarDays, MapPin } from "lucide-react"
import { format } from "date-fns"
import PhotoZone, { type PhotoPreview, compressImage } from "@/components/shared/PhotoZone"

interface Service { id_service: string; nom: string }
interface Campagne {
  id_campagne: string
  nom_campagne: string
  id_campagne_parent?: string | null
  service?: Service | null
}
interface Lieu { id_lieu: string; nom: string; ville: string }

const INPUT_CLASS =
  "w-full px-3 py-2.5 border border-gray-200 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-700 text-sm text-gray-900 dark:text-white placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-[#d61353]/30"

const LABEL_CLASS =
  "block text-xs font-semibold text-gray-500 dark:text-gray-400 uppercase tracking-wide mb-1.5"

// Exportée : reprise par la page « Photos à traiter » (même liste de lieux)
export const TYPOLOGIES = [
  "Restaurant", "Salle de gym", "Cinéma", "Hôtel", "Centre commercial",
  "Salon de coiffure", "Boutique", "Pharmacie", "Bureau", "Autre",
]

function isAfficheIndoor(serviceNom?: string | null) {
  return (serviceNom ?? "").toLowerCase().includes("indoor")
}

// ── Formulaire principal ─────────────────────────────────────────────────────
export default function PhotoTerrainForm({ onSuccess }: { onSuccess?: () => void }) {
  const { apiClient } = useAuth()

  // ─── State ────────────────────────────────────────────────────────────────
  const [campagnes, setCampagnes] = useState<Campagne[]>([])
  const [lieux,     setLieux]     = useState<Lieu[]>([])
  const [uploading, setUploading] = useState(false)

  // Photos des affiches (toujours présent)
  const [previewsAffiches, setPreviewsAffiches] = useState<PhotoPreview[]>([])
  // Photo du lieu (AFFICHE_INDOOR seulement)
  const [previewLieu, setPreviewLieu] = useState<PhotoPreview[]>([])

  // Champs communs
  const [idCampagne, setIdCampagne] = useState("")
  const [lieuNom,    setLieuNom]    = useState("")
  const [lieuVille,  setLieuVille]  = useState("")
  const [objet,      setObjet]      = useState("")
  const [datePrise,  setDatePrise]  = useState(format(new Date(), "yyyy-MM-dd"))
  const [lieuMode,   setLieuMode]   = useState<"liste" | "manuel">("liste")

  // Champs AFFICHE_INDOOR
  const [typologie,       setTypologie]       = useState("")
  const [typologieAutre,  setTypologieAutre]  = useState("")
  const [nombrePanneaux,  setNombrePanneaux]  = useState("")
  const [publicCible,     setPublicCible]     = useState("")

  // Campagne sélectionnée (pour détecter le service)
  const campagneSelectionnee = campagnes.find(c => c.id_campagne === idCampagne)
  const isIndoor = isAfficheIndoor(campagneSelectionnee?.service?.nom)

  // ─── Chargement données ───────────────────────────────────────────────────
  useEffect(() => {
    chargerToutesLesPages<any>(apiClient, "/api/campagnes", "campagnes")
      .then(toutes => { if (toutes) setCampagnes(toutes.filter((c: Campagne) => !c.id_campagne_parent)) })
      .catch(() => {})

    chargerToutesLesPages<any>(apiClient, "/api/lieux", "lieux")
      .then(tous => { if (tous) setLieux(tous) })
      .catch(() => {})
  }, [apiClient])

  // Reset champs AFFICHE_INDOOR si la campagne change
  useEffect(() => {
    if (!isIndoor) {
      setTypologie(""); setTypologieAutre(""); setNombrePanneaux(""); setPublicCible("")
      setPreviewLieu([])
    }
  }, [isIndoor])

  // ─── Lieu ─────────────────────────────────────────────────────────────────
  const selectLieuFromList = (e: React.ChangeEvent<HTMLSelectElement>) => {
    const found = lieux.find(l => l.id_lieu === e.target.value)
    if (found) { setLieuNom(found.nom); setLieuVille(found.ville) }
  }

  // ─── Gestion photos ───────────────────────────────────────────────────────
  const addAffiches = async (files: File[]) => {
    // Compress files sequentially to avoid high memory usage on mobile
    const processed: PhotoPreview[] = []
    for (const f of files) {
      const compressed = await compressImage(f, 1600, 0.7)
      processed.push({ file: compressed, preview: URL.createObjectURL(compressed) })
    }
    setPreviewsAffiches(prev => [...prev, ...processed])
  }
  const removeAffiche = (i: number) => {
    setPreviewsAffiches(prev => { URL.revokeObjectURL(prev[i].preview); return prev.filter((_, j) => j !== i) })
  }
  const clearAffiches = () => { previewsAffiches.forEach(p => URL.revokeObjectURL(p.preview)); setPreviewsAffiches([]) }

  const addPhotoLieu = async (files: File[]) => {
    if (previewLieu.length) URL.revokeObjectURL(previewLieu[0].preview)
    const compressed = await compressImage(files[0], 1600, 0.7)
    setPreviewLieu([{ file: compressed, preview: URL.createObjectURL(compressed) }])
  }
  const removePhotoLieu = () => { previewLieu.forEach(p => URL.revokeObjectURL(p.preview)); setPreviewLieu([]) }

  // ─── Soumission ───────────────────────────────────────────────────────────
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!idCampagne)      { toast.error("Veuillez sélectionner une campagne"); return }
    if (!lieuNom.trim())  { toast.error("Veuillez indiquer le lieu"); return }
    if (!previewsAffiches.length) { toast.error("Veuillez ajouter au moins une photo d'affiche"); return }

    if (isIndoor) {
      if (!typologie && !typologieAutre.trim()) { toast.error("Veuillez indiquer la typologie du lieu"); return }
      if (!nombrePanneaux || Number(nombrePanneaux) < 1) { toast.error("Veuillez indiquer le nombre de panneaux"); return }
    }

    setUploading(true)
    try {
      // Log des tailles avant upload
      const totalSize = previewsAffiches.reduce((sum, p) => sum + p.file.size, 0) +
                       (previewLieu.length > 0 ? previewLieu[0].file.size : 0)
      console.log(`Uploading ${previewsAffiches.length + (previewLieu.length ? 1 : 0)} files, total size: ${(totalSize/1024/1024).toFixed(2)}MB`)

      const formData = new FormData()
      previewsAffiches.forEach(p => formData.append("files", p.file))
      if (isIndoor && previewLieu.length) formData.append("photo_lieu", previewLieu[0].file)

      console.log("Sending upload request...")
      const uploadRes = await apiClient("/api/photos-terrain/upload", { method: "POST", body: formData })
      
      if (!uploadRes.ok) {
        const errorData = await uploadRes.json()
        const errorMsg = errorData.message || `Erreur upload (${uploadRes.status})`
        console.error("Upload failed:", uploadRes.status, errorData)
        toast.error(errorMsg)
        return
      }
      
      const uploadData = await uploadRes.json()
      console.log("Upload successful, saving metadata...")

      const typologieFinal = typologie === "Autre" ? typologieAutre.trim() : typologie

      const saveRes = await apiClient("/api/photos-terrain", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id_campagne: idCampagne,
          lieu_nom:    lieuNom.trim(),
          lieu_ville:  lieuVille.trim() || undefined,
          objet:       objet.trim()    || undefined,
          date_prise:  datePrise,
          urls:        uploadData.urls,
          ...(isIndoor && {
            url_photo_lieu:  uploadData.url_photo_lieu || undefined,
            typologie:       typologieFinal            || undefined,
            nombre_panneaux: nombrePanneaux ? Number(nombrePanneaux) : undefined,
            public_cible:    publicCible.trim()        || undefined,
          }),
        }),
      })
      
      if (!saveRes.ok) {
        const errorData = await saveRes.json()
        const errorMsg = errorData.message || `Erreur enregistrement (${saveRes.status})`
        console.error("Save failed:", saveRes.status, errorData)
        toast.error(errorMsg)
        return
      }

      toast.success(`${previewsAffiches.length} photo(s) enregistrée(s) avec succès`, { autoClose: 5000 })
      clearAffiches(); removePhotoLieu()
      setIdCampagne(""); setLieuNom(""); setLieuVille(""); setObjet("")
      setDatePrise(format(new Date(), "yyyy-MM-dd"))
      setTypologie(""); setTypologieAutre(""); setNombrePanneaux(""); setPublicCible("")
      onSuccess?.()
    } catch (err) {
      console.error("Submission error:", err)
      const errorMsg = err instanceof Error ? err.message : "Erreur réseau. Veuillez réessayer."
      toast.error(errorMsg, { autoClose: 7000 })
    } finally {
      setUploading(false)
    }
  }

  // ─── Rendu ────────────────────────────────────────────────────────────────
  return (
    <form onSubmit={handleSubmit} className="flex flex-col lg:flex-row gap-6">

      {/* ── Colonne gauche : champs ──────────────────────────────────────── */}
      <div className="flex-1 space-y-4">

        {/* Campagne */}
        <div>
          <label className={LABEL_CLASS}>Campagne <span className="text-[#d61353]">*</span></label>
          <select value={idCampagne} onChange={e => setIdCampagne(e.target.value)} className={INPUT_CLASS}>
            <option value="">Sélectionner une campagne</option>
            {campagnes.map(c => (
              <option key={c.id_campagne} value={c.id_campagne}>{c.nom_campagne}</option>
            ))}
          </select>
          {isIndoor && (
            <p className="mt-1.5 text-xs font-medium text-[#d61353] flex items-center gap-1">
              <MapPin size={11} /> Affichage Indoor — formulaire adapté
            </p>
          )}
        </div>

        {/* Lieu */}
        <div>
          <label className={LABEL_CLASS}>Lieu <span className="text-[#d61353]">*</span></label>
          <div className="flex gap-2 mb-2">
            {(["liste", "manuel"] as const).map(mode => (
              <button key={mode} type="button" onClick={() => setLieuMode(mode)}
                className={`flex-1 py-1.5 rounded-lg text-xs font-medium transition border ${
                  lieuMode === mode
                    ? "bg-[#d61353]/10 text-[#d61353] border-[#d61353]/30"
                    : "bg-white dark:bg-gray-700 text-gray-600 dark:text-gray-300 border-gray-200 dark:border-gray-600 hover:bg-gray-50 dark:hover:bg-gray-600"
                }`}>
                {mode === "liste" ? "Depuis la liste" : "Saisie manuelle"}
              </button>
            ))}
          </div>
          {lieuMode === "liste" && (
            <select onChange={selectLieuFromList} defaultValue="" className={`${INPUT_CLASS} mb-2`}>
              <option value="">Sélectionner un lieu existant…</option>
              {lieux.map(l => (
                <option key={l.id_lieu} value={l.id_lieu}>{l.nom} — {l.ville}</option>
              ))}
            </select>
          )}
          <div className="grid grid-cols-2 gap-2">
            <input type="text" placeholder="Nom du lieu *"      value={lieuNom}   onChange={e => setLieuNom(e.target.value)}   className={INPUT_CLASS} />
            <input type="text" placeholder="Ville (optionnel)"  value={lieuVille} onChange={e => setLieuVille(e.target.value)} className={INPUT_CLASS} />
          </div>
        </div>

        {/* Champs AFFICHE_INDOOR */}
        {isIndoor && (
          <div className="space-y-4 p-4 rounded-xl border border-[#d61353]/20 bg-[#d61353]/5">
            <p className="text-xs font-semibold text-[#d61353] uppercase tracking-wide">Informations Affichage Indoor</p>

            {/* Typologie */}
            <div>
              <label className={LABEL_CLASS}>Typologie <span className="text-[#d61353]">*</span></label>
              <select value={typologie} onChange={e => setTypologie(e.target.value)} className={INPUT_CLASS}>
                <option value="">Choisir le type de lieu…</option>
                {TYPOLOGIES.map(t => <option key={t} value={t}>{t}</option>)}
              </select>
              {typologie === "Autre" && (
                <input type="text" placeholder="Précisez le type de lieu"
                  value={typologieAutre} onChange={e => setTypologieAutre(e.target.value)}
                  className={`${INPUT_CLASS} mt-2`} />
              )}
            </div>

            {/* Nombre de panneaux */}
            <div>
              <label className={LABEL_CLASS}>Nombre de panneaux <span className="text-[#d61353]">*</span></label>
              <input type="number" inputMode="numeric" min="1" placeholder="Ex: 2"
                value={nombrePanneaux} onChange={e => setNombrePanneaux(e.target.value)}
                className={INPUT_CLASS} />
            </div>

            {/* Public cible */}
            <div>
              <label className={LABEL_CLASS}>Public cible <span className="text-gray-400 font-normal normal-case">(optionnel)</span></label>
              <textarea rows={2} placeholder="Ex: Cadres, Jeunes actifs, Expatriés…"
                value={publicCible} onChange={e => setPublicCible(e.target.value)}
                className={`${INPUT_CLASS} resize-none`} />
            </div>
          </div>
        )}

        {/* Objet */}
        <div>
          <label className={LABEL_CLASS}>Objet (optionnel)</label>
          <input type="text" placeholder="Description rapide..." value={objet} onChange={e => setObjet(e.target.value)} className={INPUT_CLASS} />
        </div>

        {/* Date de prise */}
        <div>
          <label className={LABEL_CLASS}>
            <span className="flex items-center gap-1.5">
              <CalendarDays className="w-3.5 h-3.5" />
              Date de prise de vue <span className="text-[#d61353]">*</span>
            </span>
          </label>
          <input
            type="date"
            value={datePrise}
            max={format(new Date(), "yyyy-MM-dd")}
            onChange={e => setDatePrise(e.target.value)}
            className={INPUT_CLASS}
          />
          <p className="text-xs text-gray-400 mt-1">Par défaut : aujourd&apos;hui. Modifiable si la photo a été prise à une autre date.</p>
        </div>

        {/* Bouton soumettre */}
        <button type="submit" disabled={uploading}
          className="w-full flex items-center justify-center gap-2 bg-[#d61353] hover:bg-[#b01044] disabled:opacity-60 text-white px-4 h-11 rounded-lg transition text-sm font-semibold shadow-sm">
          {uploading ? (
            <><div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />Enregistrement…</>
          ) : (
            `Enregistrer${previewsAffiches.length > 0 ? ` (${previewsAffiches.length} photo${previewsAffiches.length > 1 ? "s" : ""})` : ""}`
          )}
        </button>
      </div>

      {/* ── Colonne droite : photos ──────────────────────────────────────── */}
      <div className="lg:w-80 xl:w-96 flex flex-col gap-4">

        {/* Photo du lieu (AFFICHE_INDOOR seulement) */}
        {isIndoor && (
          <PhotoZone
            label="Photo du lieu"
            required={false}
            multiple={false}
            previews={previewLieu}
            onAdd={addPhotoLieu}
            onRemove={removePhotoLieu}
            onClear={removePhotoLieu}
            hint="Photo du restaurant, salle de gym... (optionnel)"
          />
        )}

        {/* Photos des affiches */}
        <PhotoZone
          label={isIndoor ? "Photos des panneaux installés" : "Photos terrain"}
          required
          multiple
          previews={previewsAffiches}
          onAdd={addAffiches}
          onRemove={removeAffiche}
          onClear={clearAffiches}
          hint={isIndoor ? "Photos des affiches/panneaux installés dans le lieu" : undefined}
        />
      </div>
    </form>
  )
}
