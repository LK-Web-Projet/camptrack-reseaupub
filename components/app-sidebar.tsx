"use client";
import * as React from "react"
import { usePathname } from "next/navigation";
import Link from "next/link";
import {
  LayoutDashboard,
  Megaphone,
  Briefcase,
  Users,
  UserRound,
  MapPin,
  CreditCard,
  Archive,
  Phone,
  AlertTriangle,
  BookOpen,
  Camera,
  Wallet,
  Video as VideoIcon,
} from "lucide-react"

import {
  Sidebar,
  SidebarMenuButton,
  SidebarMenuItem,
} from "@/components/ui/sidebar"

import { Logo } from "./ui/logo"
import { useAuth } from "@/app/context/AuthContext"
import { DASHBOARD_BY_ROLE } from "@/lib/permissions"
import { APP_VERSION } from "@/lib/version"

// Définition des rôles exacts tels qu'ils arrivent du backend (enum Prisma)
type Role = "ADMIN" | "SUPERVISEUR_CAMPAGNE" | "CONTROLEUR" | "OPERATIONNEL" | "EQUIPE" | "COMPTABLE";

type NavItem = {
  title: string;
  icon: React.ElementType;
  url: string;
  roles: Role[]; // liste exhaustive des rôles qui peuvent voir cet élément
}

// Matrice lisible : pour chaque lien, quels rôles peuvent le voir
const NAV_ITEMS: NavItem[] = [
  {
    title: "Tableau de bord",
    icon: LayoutDashboard,
    url: "__DASHBOARD__", // remplacé dynamiquement selon le rôle
    roles: ["ADMIN", "CONTROLEUR", "OPERATIONNEL", "EQUIPE", "COMPTABLE"],
  },
  {
    title: "Utilisateurs",
    icon: UserRound,
    url: "/dashboard/users",
    roles: ["ADMIN"],
  },
  {
    title: "Clients",
    icon: UserRound,
    url: "/dashboard/clients",
    roles: ["ADMIN", "CONTROLEUR"],
  },
  {
    title: "Campagnes",
    icon: Megaphone,
    url: "/dashboard/campagnes",
    roles: ["ADMIN", "SUPERVISEUR_CAMPAGNE", "CONTROLEUR", "OPERATIONNEL", "EQUIPE", "COMPTABLE"],
  },
  {
    title: "Services",
    icon: Briefcase,
    url: "/dashboard/services",
    roles: ["ADMIN", "SUPERVISEUR_CAMPAGNE", "CONTROLEUR", "OPERATIONNEL"],
  },
  {
    title: "Lieux",
    icon: MapPin,
    url: "/dashboard/lieux",
    roles: ["ADMIN", "SUPERVISEUR_CAMPAGNE", "CONTROLEUR", "OPERATIONNEL"],
  },
  {
    title: "Vidéos",
    icon: VideoIcon,
    url: "/dashboard/videos",
    roles: ["ADMIN", "SUPERVISEUR_CAMPAGNE", "CONTROLEUR", "EQUIPE"],
  },
  {
    title: "Prestataires",
    icon: Users,
    url: "/prestataires",
    roles: ["ADMIN", "SUPERVISEUR_CAMPAGNE", "CONTROLEUR", "OPERATIONNEL", "EQUIPE", "COMPTABLE"],
  },
  {
    title: "Désinstallations",
    icon: Archive,
    url: "/desinstallation",
    roles: ["ADMIN", "SUPERVISEUR_CAMPAGNE", "CONTROLEUR", "OPERATIONNEL"],
  },
  {
    title: "Paiements",
    icon: CreditCard,
    url: "/paiements",
    roles: ["ADMIN", "COMPTABLE"],
  },
  {
    title: "Config. paiements",
    icon: Wallet,
    url: "/dashboard/configurations-paiement",
    roles: ["ADMIN"],
  },
  {
    title: "Appels",
    icon: Phone,
    url: "/dashboard/appels",
    roles: ["ADMIN", "SUPERVISEUR_CAMPAGNE", "CONTROLEUR", "OPERATIONNEL", "EQUIPE"],
  },
  {
    title: "Dysfonctionnements",
    icon: AlertTriangle,
    url: "/dysfonctionnements",
    roles: ["ADMIN", "SUPERVISEUR_CAMPAGNE", "CONTROLEUR", "OPERATIONNEL", "EQUIPE"],
  },
  {
    title: "Documentation",
    icon: BookOpen,
    url: "/documentation",
    roles: ["ADMIN", "SUPERVISEUR_CAMPAGNE", "CONTROLEUR", "OPERATIONNEL", "EQUIPE"],
  },
  {
    title: "Photos terrain",
    icon: Camera,
    url: "/photos-terrain",
    roles: ["ADMIN", "SUPERVISEUR_CAMPAGNE", "CONTROLEUR", "EQUIPE"],
  },
]

export function AppSidebar({ isOpen }: { isOpen: boolean }) {
  const pathname = usePathname();
  const { user, isLoading } = useAuth();

  // Ne rien afficher tant que l'utilisateur n'est pas chargé
  if (isLoading || !user) return null;

  const role = user.type_user as Role;
  const dashboardUrl = DASHBOARD_BY_ROLE[role] ?? "/dashboard/campagnes";

  const visibleItems = NAV_ITEMS.filter((item) => role === "ADMIN" || item.roles.includes(role));

  return (
    <Sidebar
      className={`
        bg-white dark:bg-gray-900 border-r
        transition-all duration-300
        ${isOpen ? "w-64" : "w-16"}
      `}
    >
      <div className="h-full flex flex-col">

        {/* Logo */}
        <div className="p-4 flex items-center justify-center border-b">
          {isOpen ? (
            <div className="flex flex-col items-center gap-1">
              <Logo />
              <span className="text-lg font-semibold">CampTrack</span>
            </div>
          ) : (
            <Logo />
          )}
        </div>

        {/* Rôle affiché sous le logo */}
        {isOpen && (
          <div className="px-4 py-2 text-center border-b">
            <span className="text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wide">
              {ROLE_LABELS[role] ?? role}
            </span>
          </div>
        )}

        {/* Menu */}
        <nav className="flex-1 overflow-y-auto p-2 space-y-1">
          {visibleItems.map((item) => {
            const url = item.url === "__DASHBOARD__" ? dashboardUrl : item.url;
            const isActive = pathname === url || (item.url === "__DASHBOARD__" && pathname === dashboardUrl);

            return (
              <SidebarMenuItem key={item.title}>
                <SidebarMenuButton
                  asChild
                  isActive={isActive}
                  className={
                    isActive
                      ? "bg-pink-100 text-pink-700 dark:bg-pink-900/30 hover:bg-pink-100 dark:hover:bg-pink-900/30 w-full"
                      : "w-full hover:bg-gray-100 dark:hover:bg-gray-800"
                  }
                >
                  <Link href={url} className="flex items-center gap-3 px-3 py-2 rounded-md">
                    <item.icon className="w-5 h-5 shrink-0" />
                    {isOpen && <span className="text-sm font-medium">{item.title}</span>}
                  </Link>
                </SidebarMenuButton>
              </SidebarMenuItem>
            );
          })}
        </nav>

        {/* Version de l'application */}
        <div className="p-3 border-t text-center">
          <span className="text-[10px] font-medium text-gray-400 dark:text-gray-500 tracking-wide">
            {isOpen ? `CampTrack v${APP_VERSION}` : `v${APP_VERSION}`}
          </span>
        </div>

      </div>
    </Sidebar>
  );
}

const ROLE_LABELS: Record<string, string> = {
  ADMIN: "Administrateur",
  SUPERVISEUR_CAMPAGNE: "Superviseur",
  CONTROLEUR: "Contrôleur",
  OPERATIONNEL: "Opérationnel",
  EQUIPE: "Équipe",
  COMPTABLE: "Comptable",
};
