"use client";

import { useState } from "react";
import { useSidebar } from "@/components/ui/sidebar";
import { ThemeToggleButton } from "@/components/common/ThemeToggleButton";
import NotificationDropdown from "@/components/common/NotificationDropdown";
import { useAuth } from "@/app/context/AuthContext";
import Link from "next/link";
import { Menu, User, LogOut, UserCircle, ChevronDown } from "lucide-react";

const ROLE_LABELS: Record<string, string> = {
  ADMIN: "Administrateur",
  SUPERVISEUR_CAMPAGNE: "Superviseur",
  CONTROLEUR: "Contrôleur",
  OPERATIONNEL: "Opérationnel",
  EQUIPE: "Équipe",
};

async function logoutUser() {
  try {
    await fetch("/api/auth/logout", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
    });
    document.cookie = "accessToken=; Max-Age=0; path=/;";
    document.cookie = "refreshToken=; Max-Age=0; path=/;";
    window.location.href = "/";
  } catch (error) {
    console.error("Erreur lors de la déconnexion :", error);
  }
}

export default function DashboardHeader({
  onToggleSidebar,
}: {
  onToggleSidebar: () => void;
}) {
  const [isUserMenuOpen, setIsUserMenuOpen] = useState(false);
  const { isMobile, openMobile, setOpenMobile } = useSidebar();
  const { user } = useAuth();

  const fullName = user ? `${user.prenom || ""} ${user.nom || ""}`.trim() || user.email : "";
  const initials = user
    ? (((user.prenom?.[0] ?? "") + (user.nom?.[0] ?? "")).toUpperCase() || (user.email?.[0]?.toUpperCase() ?? "?"))
    : "?";
  const roleLabel = user ? (ROLE_LABELS[user.type_user] ?? user.type_user) : "";

  return (
    <header className="flex items-center justify-between px-4 sm:px-6 py-3 bg-white dark:bg-gray-800 border-b border-gray-100 dark:border-gray-700 w-full shadow-sm">

      {/* Toggle sidebar */}
      <button
        onClick={() => {
          if (isMobile) {
            setOpenMobile(!openMobile);
          } else {
            onToggleSidebar();
          }
        }}
        className="flex items-center justify-center w-9 h-9 rounded-lg text-gray-500 dark:text-gray-400 hover:bg-gray-100 dark:hover:bg-gray-700 transition"
        aria-label="Toggle Sidebar"
      >
        <Menu className="w-5 h-5" />
      </button>

      {/* Spacer */}
      <div className="flex-1" />

      {/* Actions droite */}
      <div className="flex items-center gap-2 sm:gap-3">
        <ThemeToggleButton />
        <NotificationDropdown />

        {/* Séparateur */}
        <div className="hidden sm:block w-px h-6 bg-gray-200 dark:bg-gray-700" />

        {/* Menu utilisateur */}
        <div className="relative">
          <button
            onClick={() => setIsUserMenuOpen(!isUserMenuOpen)}
            className="flex items-center gap-2 px-2 py-1.5 rounded-lg hover:bg-gray-100 dark:hover:bg-gray-700 transition"
          >
            {/* Avatar avec initiales */}
            <div className="w-8 h-8 rounded-full bg-[#d61353] flex items-center justify-center shrink-0 shadow-sm shadow-[#d61353]/30">
              <span className="text-xs font-bold text-white">{initials}</span>
            </div>
            <div className="hidden sm:flex flex-col items-start leading-tight">
              <span className="text-sm font-semibold text-gray-800 dark:text-white max-w-[120px] truncate">{fullName}</span>
              <span className="text-[10px] text-gray-400 dark:text-gray-500">{roleLabel}</span>
            </div>
            <ChevronDown className={`hidden sm:block w-3.5 h-3.5 text-gray-400 transition-transform duration-200 ${isUserMenuOpen ? "rotate-180" : ""}`} />
          </button>

          {/* Dropdown */}
          {isUserMenuOpen && (
            <>
              {/* Backdrop */}
              <div className="fixed inset-0 z-40" onClick={() => setIsUserMenuOpen(false)} />
              <div className="absolute right-0 mt-2 w-56 bg-white dark:bg-gray-800 border border-gray-100 dark:border-gray-700 rounded-xl shadow-lg z-50 overflow-hidden">
                {/* User info */}
                <div className="px-4 py-3 border-b border-gray-100 dark:border-gray-700">
                  <p className="text-sm font-semibold text-gray-800 dark:text-white truncate">{fullName}</p>
                  <p className="text-xs text-gray-400 dark:text-gray-500 truncate">{user?.email}</p>
                  <span className="inline-flex items-center mt-1.5 px-2 py-0.5 rounded-full text-[10px] font-medium bg-[#d61353]/10 text-[#d61353]">
                    {roleLabel}
                  </span>
                </div>
                {/* Menu items */}
                <div className="py-1">
                  <Link
                    href="/dashboard/profil"
                    onClick={() => setIsUserMenuOpen(false)}
                    className="flex items-center gap-2.5 w-full px-4 py-2.5 text-sm text-gray-700 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-700/50 transition"
                  >
                    <UserCircle className="w-4 h-4 text-gray-400" />
                    Mon profil
                  </Link>
                  <button
                    onClick={async () => {
                      setIsUserMenuOpen(false);
                      await logoutUser();
                    }}
                    className="flex items-center gap-2.5 w-full px-4 py-2.5 text-sm text-red-500 hover:bg-red-50 dark:hover:bg-red-900/20 transition"
                  >
                    <LogOut className="w-4 h-4" />
                    Déconnexion
                  </button>
                </div>
              </div>
            </>
          )}
        </div>
      </div>
    </header>
  );
}
