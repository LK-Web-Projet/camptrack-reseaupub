import { Suspense } from "react"
import IncidentsRegistre from "@/components/prestataires/IncidentsRegistre"

export default function PrestatairesIncidentsPage() {
  return (
    <Suspense fallback={<div className="p-6 text-gray-500">Chargement...</div>}>
      <IncidentsRegistre />
    </Suspense>
  )
}
