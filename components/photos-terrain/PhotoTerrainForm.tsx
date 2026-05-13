"use client"

import { useState, useEffect, useRef } from "react"
import { useAuth } from "@/app/context/AuthContext"
import { toast } from "react-toastify"
import { Camera, Upload, X, ImageIcon, CalendarDays } from "lucide-react"
import { format } from "date-fns"

interface Campagne { id_campagne: string; nom_campagne: string; id_campagne_parent?: string | null }
interface Lieu { id_lieu: string; nom: string; ville: string }
interface PhotoPreview { file: File; preview: string }

const INPUT_CLASS =
  "w-full px-3 py-2.5 border border-gray-200 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-700 text-sm text-gray-900 dark:text-white placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-[#d61353]/30"

const LABEL_CLASS =
  "block text-xs font-semibold text-gray-500 dark:text-gray-400 uppercase tracking-wide mb-1.5"

export default function PhotoTerrainForm({ onSuccess }: { onSuccess?: () => void }) {
  const { apiClient } = useAuth()

  // ─── Refs caméra ──────────────────────────────────────────────────────────
  const videoRef       = useRef<HTMLVideoElement>(null)
  const canvasRef      = useRef<HTMLCanvasElement>(null)
  const streamRef      = useRef<MediaStream | null>(null)
  const fileInputRef   = useRef<HTMLInputElement>(null)
  const cameraFallRef  = useRef<HTMLInputElement>(null)

  // ─── State ────────────────────────────────────────────────────────────────
  const [campagnes, setCampagnes] = useState<Campagne[]>([])
  const [lieux,     setLieux]     = useState<Lieu[]>([])
  const [previews,  setPreviews]  = useState<PhotoPreview[]>([])
  const [uploading, setUploading] = useState(false)
  const [isCameraActive, setIsCameraActive] = useState(false)

  const [idCampagne, setIdCampagne] = useState("")
  const [lieuNom,    setLieuNom]    = useState("")
  const [lieuVille,  setLieuVille]  = useState("")
  const [objet,      setObjet]      = useState("")
  const [datePrise,  setDatePrise]  = useState(format(new Date(), "yyyy-MM-dd")) // Aujourd'hui par défaut
  const [lieuMode,   setLieuMode]   = useState<"liste" | "manuel">("liste")

  // ─── Chargement données ───────────────────────────────────────────────────
  useEffect(() => {
    apiClient("/api/campagnes?limit=200")
      .then(r => r.ok ? r.json() : null)
      .then(d => { if (d?.campagnes) setCampagnes(d.campagnes.filter((c: Campagne) => !c.id_campagne_parent)) })
      .catch(() => {})

    // L'API retourne { lieux: [...], pagination: {...} }
    apiClient("/api/lieux?limit=500")
      .then(r => r.ok ? r.json() : null)
      .then(d => { if (d?.lieux) setLieux(d.lieux) })
      .catch(() => {})

    return () => stopCamera()
  }, [apiClient])

  // Attacher le stream au <video> après que isCameraActive → true (identique à VerificationMaterielleModal)
  useEffect(() => {
    if (isCameraActive && streamRef.current && videoRef.current) {
      videoRef.current.srcObject = streamRef.current
      videoRef.current.play().catch(() => {})
    }
  }, [isCameraActive])

  // ─── Caméra ───────────────────────────────────────────────────────────────
  const startCamera = async () => {
    if (!navigator.mediaDevices?.getUserMedia) {
      // Fallback : input capture natif (iOS / navigateur limité)
      cameraFallRef.current?.click()
      return
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: "environment" }
      })
      streamRef.current = stream
      setIsCameraActive(true)
    } catch {
      // Permissions refusées → fallback input
      cameraFallRef.current?.click()
    }
  }

  const stopCamera = () => {
    streamRef.current?.getTracks().forEach(t => t.stop())
    streamRef.current = null
    setIsCameraActive(false)
  }

  const capturePhoto = () => {
    if (!videoRef.current || !canvasRef.current) return
    const video  = videoRef.current
    const canvas = canvasRef.current
    canvas.width  = video.videoWidth
    canvas.height = video.videoHeight
    canvas.getContext("2d")?.drawImage(video, 0, 0, canvas.width, canvas.height)
    canvas.toBlob(blob => {
      if (!blob) return
      const file = new File([blob], `capture-${Date.now()}.jpg`, { type: "image/jpeg" })
      addFiles([file])
      // La caméra reste active → plusieurs captures possibles
    }, "image/jpeg", 0.85)
  }

  // ─── Gestion fichiers ─────────────────────────────────────────────────────
  const addFiles = (files: File[]) => {
    const newPreviews = files.map(file => ({
      file,
      preview: URL.createObjectURL(file),
    }))
    setPreviews(prev => [...prev, ...newPreviews])
  }

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? [])
    if (files.length) addFiles(files)
    e.target.value = ""
  }

  const removePreview = (index: number) => {
    setPreviews(prev => {
      URL.revokeObjectURL(prev[index].preview)
      return prev.filter((_, i) => i !== index)
    })
  }

  const clearAll = () => {
    previews.forEach(p => URL.revokeObjectURL(p.preview))
    setPreviews([])
    stopCamera()
  }

  // ─── Lieu ─────────────────────────────────────────────────────────────────
  const selectLieuFromList = (e: React.ChangeEvent<HTMLSelectElement>) => {
    const found = lieux.find(l => l.id_lieu === e.target.value)
    if (found) { setLieuNom(found.nom); setLieuVille(found.ville) }
  }

  // ─── Soumission ───────────────────────────────────────────────────────────
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!idCampagne)   { toast.error("Veuillez sélectionner une campagne"); return }
    if (!lieuNom.trim()) { toast.error("Veuillez indiquer le lieu"); return }
    if (!previews.length) { toast.error("Veuillez ajouter au moins une photo"); return }

    setUploading(true)
    try {
      const formData = new FormData()
      previews.forEach(p => formData.append("files", p.file))

      const uploadRes = await apiClient("/api/photos-terrain/upload", { method: "POST", body: formData })
      if (!uploadRes.ok) { toast.error((await uploadRes.json()).message || "Erreur upload"); return }
      const { urls } = await uploadRes.json()

      const saveRes = await apiClient("/api/photos-terrain", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id_campagne: idCampagne,
          lieu_nom:    lieuNom.trim(),
          lieu_ville:  lieuVille.trim() || undefined,
          objet:       objet.trim()    || undefined,
          date_prise:  datePrise,
          urls,
        }),
      })
      if (!saveRes.ok) { toast.error((await saveRes.json()).message || "Erreur enregistrement"); return }

      toast.success(`${previews.length} photo(s) enregistrée(s) avec succès`)
      previews.forEach(p => URL.revokeObjectURL(p.preview))
      setPreviews([])
      setIdCampagne(""); setLieuNom(""); setLieuVille(""); setObjet("")
      setDatePrise(format(new Date(), "yyyy-MM-dd"))
      onSuccess?.()
    } catch {
      toast.error("Erreur réseau. Veuillez réessayer.")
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
            <input type="text" placeholder="Nom du lieu *"   value={lieuNom}   onChange={e => setLieuNom(e.target.value)}   className={INPUT_CLASS} />
            <input type="text" placeholder="Ville (optionnel)" value={lieuVille} onChange={e => setLieuVille(e.target.value)} className={INPUT_CLASS} />
          </div>
        </div>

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
          <p className="text-xs text-gray-400 mt-1">Par défaut : aujourd'hui. Modifiable si la photo a été prise à une autre date.</p>
        </div>

        {/* Bouton soumettre */}
        <button type="submit" disabled={uploading}
          className="w-full flex items-center justify-center gap-2 bg-[#d61353] hover:bg-[#b01044] disabled:opacity-60 text-white px-4 h-11 rounded-lg transition text-sm font-semibold shadow-sm">
          {uploading ? (
            <><div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />Enregistrement…</>
          ) : (
            `Enregistrer${previews.length > 0 ? ` (${previews.length} photo${previews.length > 1 ? "s" : ""})` : ""}`
          )}
        </button>
      </div>

      {/* ── Colonne droite : photos ──────────────────────────────────────── */}
      <div className="lg:w-80 xl:w-96 flex flex-col gap-3">
        <div className="flex items-center justify-between">
          <label className={LABEL_CLASS}>
            Photos <span className="text-[#d61353]">*</span>
            {previews.length > 0 && (
              <span className="ml-2 text-xs bg-[#d61353]/10 text-[#d61353] px-2 py-0.5 rounded-full font-semibold normal-case tracking-normal">
                {previews.length} photo{previews.length > 1 ? "s" : ""}
              </span>
            )}
          </label>
          {previews.length > 0 && !isCameraActive && (
            <button type="button" onClick={clearAll}
              className="text-xs text-red-500 hover:text-red-700 font-medium transition">
              Tout effacer
            </button>
          )}
        </div>

        {/* Zone photo principale */}
        <div className="border-2 border-dashed border-gray-200 dark:border-gray-600 rounded-xl bg-gray-50 dark:bg-gray-700/30 overflow-hidden flex flex-col relative min-h-[300px]">

          {/* ── État initial : pas de photo, caméra inactive ── */}
          {!previews.length && !isCameraActive && (
            <div className="absolute inset-0 flex flex-col items-center justify-center p-6 text-center">
              <ImageIcon className="w-12 h-12 text-gray-300 dark:text-gray-500 mb-3" />
              <p className="text-sm text-gray-400 dark:text-gray-500 mb-5">
                Ajoutez des photos de terrain
              </p>
              <div className="flex gap-3 flex-wrap justify-center">
                <button type="button" onClick={startCamera}
                  className="flex items-center gap-2 px-4 py-2.5 bg-[#d61353] text-white rounded-lg hover:bg-[#b01044] text-sm font-medium transition shadow-sm">
                  <Camera size={16} />
                  Caméra
                </button>
                <button type="button" onClick={() => fileInputRef.current?.click()}
                  className="flex items-center gap-2 px-4 py-2.5 bg-white dark:bg-gray-700 border border-gray-200 dark:border-gray-600 text-gray-700 dark:text-gray-300 rounded-lg hover:bg-gray-50 dark:hover:bg-gray-600 text-sm font-medium transition shadow-sm">
                  <Upload size={16} />
                  Galerie
                </button>
              </div>
            </div>
          )}

          {/* ── Vue caméra (toujours dans le DOM pour que le ref soit disponible) ── */}
          <div className={`relative bg-black flex flex-col ${isCameraActive ? "flex-1" : "hidden"}`}>
            <video ref={videoRef} autoPlay playsInline muted
              className="w-full h-full object-cover flex-1" style={{ minHeight: "220px" }} />
            <canvas ref={canvasRef} className="hidden" />

            {previews.length > 0 && (
              <div className="absolute top-3 left-3 bg-black/60 backdrop-blur-sm text-white text-xs px-2.5 py-1 rounded-full">
                {previews.length} photo{previews.length > 1 ? "s" : ""} prise{previews.length > 1 ? "s" : ""}
              </div>
            )}

            {/* Contrôles caméra */}
            <div className="absolute bottom-0 left-0 right-0 p-4 bg-gradient-to-t from-black/70 to-transparent flex justify-center items-center gap-6">
              <button type="button" onClick={stopCamera}
                className="p-2.5 bg-white/20 backdrop-blur-md rounded-full text-white hover:bg-white/30 transition"
                title="Fermer la caméra">
                <X size={20} />
              </button>
              {/* Déclencheur */}
              <button type="button" onClick={capturePhoto}
                className="w-16 h-16 bg-white rounded-full shadow-xl hover:scale-105 transition flex items-center justify-center border-4 border-gray-200"
                title="Prendre une photo">
                <div className="w-11 h-11 bg-white rounded-full border-2 border-gray-300" />
              </button>
              <div className="w-10 h-10" />
            </div>
          </div>

          {/* ── Grille aperçus (caméra inactive, photos présentes) ── */}
          {previews.length > 0 && !isCameraActive && (
            <div className="flex-1 p-3 overflow-y-auto">
              <div className="grid grid-cols-3 gap-2">
                {previews.map((p, i) => (
                  <div key={i} className="relative aspect-square rounded-lg overflow-hidden border border-gray-100 dark:border-gray-600 bg-gray-100 dark:bg-gray-700 group">
                    <img src={p.preview} alt="" className="w-full h-full object-cover" />
                    <button type="button" onClick={() => removePreview(i)}
                      className="absolute top-1 right-1 p-1 bg-red-500 text-white rounded-full shadow-md opacity-0 group-hover:opacity-100 sm:opacity-100 transition-opacity">
                      <X size={12} />
                    </button>
                    <span className="absolute bottom-1 left-1 bg-black/50 text-white text-[10px] px-1.5 py-0.5 rounded">
                      #{i + 1}
                    </span>
                  </div>
                ))}
                {/* Ajouter d'autres */}
                <button type="button" onClick={() => fileInputRef.current?.click()}
                  title="Ajouter depuis la galerie"
                  className="flex flex-col items-center justify-center border-2 border-dashed border-gray-300 dark:border-gray-600 rounded-lg aspect-square hover:bg-gray-50 dark:hover:bg-gray-600 hover:border-[#d61353]/50 transition group">
                  <Upload size={18} className="text-gray-400 group-hover:text-[#d61353] mb-1 transition" />
                  <span className="text-[10px] text-gray-400 group-hover:text-[#d61353]">Galerie</span>
                </button>
              </div>

              {/* Reprendre la caméra */}
              <button type="button" onClick={startCamera}
                className="mt-3 w-full flex items-center justify-center gap-2 py-2 bg-gray-100 dark:bg-gray-600 text-gray-700 dark:text-gray-300 rounded-lg hover:bg-gray-200 dark:hover:bg-gray-500 text-sm font-medium transition">
                <Camera size={15} />
                Prendre une autre photo
              </button>
            </div>
          )}
        </div>

        {/* Inputs fichiers (hidden → sr-only pour compatibilité mobile) */}
        <input ref={fileInputRef} type="file" accept="image/*" multiple className="sr-only" onChange={handleFileChange} />
        {/* Fallback caméra native si getUserMedia indisponible */}
        <input ref={cameraFallRef} type="file" accept="image/*" capture="environment" className="sr-only" onChange={handleFileChange} />
      </div>
    </form>
  )
}
