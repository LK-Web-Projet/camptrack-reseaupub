"use client";
import ProtectedRoute from "@/components/ProtectedRoute";
import { useState } from "react";
import { AppSidebar } from "@/components/app-sidebar";
import DashboardHeader from "@/components/ui/DashboardHeader";
import BandeauHorsLigne from "@/components/common/BandeauHorsLigne";
import BarreNavigationMobile from "@/components/common/BarreNavigationMobile";
import SynchroFile from "@/components/common/SynchroFile";
import { SidebarProvider } from "@/components/ui/sidebar";

import { useAutoRelease } from "@/hooks/useAutoRelease";

export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  const [isSidebarOpen, setIsSidebarOpen] = useState(true);
  useAutoRelease();

  return (
    <ProtectedRoute>
      <SidebarProvider>
        {/* Marges safe-area (encoche, barre d'accueil iPhone) : 0 sur les écrans qui n'en ont pas.
            Gauche/droite sont sur le body (app/globals.css) ; en bas sur mobile, c'est la barre de navigation qui la prend. */}
        <div className="flex h-dvh w-full overflow-hidden bg-gray-50 dark:bg-gray-900 pt-[env(safe-area-inset-top)] md:pb-[env(safe-area-inset-bottom)]">
          {/* Sidebar */}
          <div className={`transition-all duration-300 shrink-0 hidden md:block ${isSidebarOpen ? "w-64" : "w-16"}`}>
            <AppSidebar isOpen={isSidebarOpen} />
          </div>

          {/* Main section */}
          <div className="flex-1 min-w-0 flex flex-col w-full">
            <div className="w-full">
              <DashboardHeader onToggleSidebar={() => setIsSidebarOpen((prev) => !prev)} />
              <BandeauHorsLigne />
              <SynchroFile />
            </div>

            <main className="flex-1 w-full min-w-0 overflow-y-auto bg-transparent">
              <div className="w-full h-full">{children}</div>
            </main>

            {/* Mobile uniquement : raccourcis + Menu en bas de l'écran */}
            <BarreNavigationMobile />
          </div>
        </div>
      </SidebarProvider>
    </ProtectedRoute>
  );
}
