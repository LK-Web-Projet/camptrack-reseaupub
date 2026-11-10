"use client"

import { useState } from "react"
import { useAuth } from "@/app/context/AuthContext"
import { Camera, History, FileText } from "lucide-react"
import PhotoTerrainForm from "./PhotoTerrainForm"
import PhotoTerrainHistorique from "./PhotoTerrainHistorique"
import PhotoTerrainRapport from "./PhotoTerrainRapport"

type Tab = "saisie" | "historique" | "rapports"

export default function PhotoTerrainPage() {
  const { hasPermission, isAdmin } = useAuth()
  const modeSaisie = hasPermission("photos_terrain.ecriture") && !isAdmin

  // EQUIPE : Saisie + Historique
  // ADMIN / SUPERVISEUR / CONTROLEUR : Historique + Rapports
  const tabs = [
    ...(modeSaisie ? [{ id: "saisie" as Tab, label: "Saisie", icon: Camera }] : []),
    { id: "historique" as Tab, label: "Historique", icon: History },
    ...(!modeSaisie ? [{ id: "rapports" as Tab, label: "Rapports", icon: FileText }] : []),
  ]

  const [activeTab, setActiveTab] = useState<Tab>(tabs[0].id)
  const [refreshKey, setRefreshKey] = useState(0)

  return (
    <div className="min-h-screen bg-gray-50 dark:bg-gray-900 p-3 sm:p-4 lg:p-6">

      {/* En-tête */}
      <div className="flex items-center gap-3 mb-4 sm:mb-6">
        <div className="w-10 h-10 rounded-xl bg-[#d61353]/10 flex items-center justify-center shrink-0">
          <Camera className="w-5 h-5 text-[#d61353]" />
        </div>
        <div>
          <h1 className="text-base sm:text-lg font-bold text-gray-900 dark:text-white">Photos Terrain</h1>
          <p className="text-xs text-gray-400 dark:text-gray-500 hidden sm:block">
            {modeSaisie
              ? "Enregistrez vos photos de terrain et consultez l'historique"
              : "Consultez l'historique des photos et générez des rapports"}
          </p>
        </div>
      </div>

      {/* Onglets — scrollable horizontalement sur mobile */}
      <div className="mb-4 overflow-x-auto">
        <div className="flex gap-1 bg-white dark:bg-gray-800 rounded-xl border border-gray-100 dark:border-gray-700 shadow-sm p-1 w-fit min-w-full sm:min-w-0">
          {tabs.map(tab => (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id)}
              className={`flex items-center gap-1.5 px-3 sm:px-4 py-2 rounded-lg text-xs sm:text-sm font-medium transition-colors whitespace-nowrap flex-1 sm:flex-none justify-center sm:justify-start ${
                activeTab === tab.id
                  ? "bg-[#d61353] text-white shadow-sm"
                  : "text-gray-500 dark:text-gray-400 hover:bg-gray-50 dark:hover:bg-gray-700"
              }`}
            >
              <tab.icon className="w-4 h-4 shrink-0" />
              <span>{tab.label}</span>
            </button>
          ))}
        </div>
      </div>

      {/* Contenu */}
      {activeTab === "saisie" && modeSaisie && (
        <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-100 dark:border-gray-700 shadow-sm p-4 sm:p-6">
          <PhotoTerrainForm
            onSuccess={() => {
              setRefreshKey(k => k + 1)
              setActiveTab("historique")
            }}
          />
        </div>
      )}

      {activeTab === "historique" && (
        <PhotoTerrainHistorique key={refreshKey} />
      )}

      {activeTab === "rapports" && !modeSaisie && (
        <PhotoTerrainRapport />
      )}
    </div>
  )
}
