import { Suspense } from "react"
import PhotoTerrainPage from "@/components/photos-terrain/PhotoTerrainPage"

export const metadata = {
  title: "Photos Terrain | CampTrack",
  description: "Saisie et historique des photos terrain",
}

export default function PhotosTerrainRoute() {
  return (
    <Suspense fallback={
      <div className="min-h-screen bg-gray-50 dark:bg-gray-900 p-4 sm:p-6 flex items-center justify-center">
        <div className="flex flex-col items-center gap-3">
          <div className="w-8 h-8 border-4 border-[#d61353]/20 border-t-[#d61353] rounded-full animate-spin" />
          <p className="text-sm text-gray-400">Chargement...</p>
        </div>
      </div>
    }>
      <PhotoTerrainPage />
    </Suspense>
  )
}
