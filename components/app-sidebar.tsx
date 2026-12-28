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
  ShieldCheck,
  KeyRound,
  Bot,
  Aperture,
  Inbox,
} from "lucide-react"

import {
  Sidebar,
  SidebarMenuButton,
  SidebarMenuItem,
  useSidebar,
} from "@/components/ui/sidebar"

import { Logo } from "./ui/logo"
import { useAuth } from "@/app/context/AuthContext"
import { pageAccueil } from "@/lib/rbac/pagePermissions"
import { APP_VERSION } from "@/lib/version"

type NavItem = {
  title: string;
  /** Libellé court de la barre de navigation mobile (par défaut : title). */
  court?: string;
  icon: React.ElementType;
  url: string;
  permission?: string;
  roles?: string[]; // repli pour rétrocompatibilité
}

/** Entrée du menu autorisée pour l'utilisateur, avec son adresse réelle. */
export type ElementNavigation = {
  title: string;
  court: string;
  icon: React.ElementType;
  /** Adresse réelle (le tableau de bord est résolu selon le profil). */
  url: string;
  /** Adresse d'origine dans NAV_ITEMS ("__DASHBOARD__" pour le tableau de bord). */
  cle: string;
}

// Matrice lisible : chaque lien est conditionné par sa permission granulaire
const NAV_ITEMS: NavItem[] = [
  {
    title: "Tableau de bord",
    court: "Accueil",
    icon: LayoutDashboard,
    url: "__DASHBOARD__",
    permission: "page.dashboard",
    roles: ["ADMIN", "CONTROLEUR", "OPERATIONNEL", "EQUIPE", "COMPTABLE"],
  },
  {
    // Écran de prise de photos du superviseur (sa page d'accueil quand il en a le droit)
    title: "Capture",
    icon: Aperture,
    url: "/capture",
    permission: "page.capture",
    roles: ["SUPERVISEUR_CAMPAGNE"],
  },
  {
    title: "Utilisateurs",
    icon: UserRound,
    url: "/dashboard/users",
    permission: "page.users",
    roles: ["ADMIN"],
  },
  {
    title: "Rôles & Droits",
    icon: ShieldCheck,
    url: "/dashboard/roles",
    permission: "page.roles",
    roles: ["ADMIN"],
  },
  {
    title: "Accès API",
    icon: KeyRound,
    url: "/dashboard/api-keys",
    permission: "page.api_keys",
    roles: ["ADMIN"],
  },
  {
    // Pas de permission du catalogue : réservé à l'admin (qui voit tout le menu)
    title: "Agents IA",
    icon: Bot,
    url: "/dashboard/agents-ia",
    roles: ["ADMIN"],
  },
  {
    title: "Clients",
    icon: UserRound,
    url: "/dashboard/clients",
    permission: "page.clients",
    roles: ["ADMIN", "CONTROLEUR"],
  },
  {
    title: "Campagnes",
    icon: Megaphone,
    url: "/dashboard/campagnes",
    permission: "page.campagnes",
    roles: ["ADMIN", "SUPERVISEUR_CAMPAGNE", "CONTROLEUR", "OPERATIONNEL", "EQUIPE", "COMPTABLE"],
  },
  {
    title: "Services",
    icon: Briefcase,
    url: "/dashboard/services",
    permission: "page.services",
    roles: ["ADMIN", "SUPERVISEUR_CAMPAGNE", "CONTROLEUR", "OPERATIONNEL"],
  },
  {
    title: "Lieux",
    icon: MapPin,
    url: "/dashboard/lieux",
    permission: "page.lieux",
    roles: ["ADMIN", "SUPERVISEUR_CAMPAGNE", "CONTROLEUR", "OPERATIONNEL"],
  },
  {
    title: "Vidéos",
    icon: VideoIcon,
    url: "/dashboard/videos",
    permission: "page.videos",
    roles: ["ADMIN", "SUPERVISEUR_CAMPAGNE", "CONTROLEUR", "EQUIPE"],
  },
  {
    title: "Prestataires",
    icon: Users,
    url: "/prestataires",
    permission: "page.prestataires",
    roles: ["ADMIN", "SUPERVISEUR_CAMPAGNE", "CONTROLEUR", "OPERATIONNEL", "EQUIPE", "COMPTABLE"],
  },
  {
    title: "Désinstallations",
    court: "Désinstall.",
    icon: Archive,
    url: "/desinstallation",
    permission: "page.desinstallation",
    roles: ["ADMIN", "SUPERVISEUR_CAMPAGNE", "CONTROLEUR", "OPERATIONNEL"],
  },
  {
    title: "Paiements",
    icon: CreditCard,
    url: "/paiements",
    permission: "page.paiements",
    roles: ["ADMIN", "COMPTABLE"],
  },
  {
    title: "Config. paiements",
    court: "Config.",
    icon: Wallet,
    url: "/dashboard/configurations-paiement",
    permission: "page.configurations_paiement",
    roles: ["ADMIN"],
  },
  {
    title: "Appels",
    icon: Phone,
    url: "/dashboard/appels",
    permission: "page.appels",
    roles: ["ADMIN", "SUPERVISEUR_CAMPAGNE", "CONTROLEUR", "OPERATIONNEL", "EQUIPE"],
  },
  {
    title: "Dysfonctionnements",
    court: "Incidents",
    icon: AlertTriangle,
    url: "/dysfonctionnements",
    permission: "page.dysfonctionnements",
    roles: ["ADMIN", "SUPERVISEUR_CAMPAGNE", "CONTROLEUR", "OPERATIONNEL", "EQUIPE"],
  },
  {
    title: "Documentation",
    icon: BookOpen,
    url: "/documentation",
    permission: "page.documentation",
    roles: ["ADMIN", "SUPERVISEUR_CAMPAGNE", "CONTROLEUR", "OPERATIONNEL", "EQUIPE"],
  },
  {
    title: "Photos terrain",
    court: "Photos",
    icon: Camera,
    url: "/photos-terrain",
    permission: "page.photos_terrain",
    roles: ["ADMIN", "SUPERVISEUR_CAMPAGNE", "CONTROLEUR", "EQUIPE"],
  },
  {
    // Bureau : ranger les photos envoyées depuis l'écran Capture
    title: "Photos à traiter",
    court: "À traiter",
    icon: Inbox,
    url: "/photos-a-traiter",
    permission: "page.photos_a_traiter",
    roles: ["ADMIN"],
  },
]

/**
 * Entrées du menu autorisées pour l'utilisateur connecté (null tant qu'il n'est pas chargé).
 * Source unique des droits pour le menu latéral et la barre de navigation mobile.
 */
export function useNavigationAutorisee(): ElementNavigation[] | null {
  const { user, isLoading, hasPermission, isAdmin } = useAuth();

  if (isLoading || !user) return null;

  const role = user.type_user;
  const dashboardUrl = pageAccueil(role, hasPermission);

  const autorises = NAV_ITEMS.filter((item) => {
    if (isAdmin) return true;
    if (item.permission) {
      return hasPermission(item.permission);
    }
    if (item.roles) {
      return item.roles.includes(role);
    }
    return true;
  });
  // "Tableau de bord" en double quand il mène à une page déjà dans le menu (ex. Campagnes pour le superviseur)
  return autorises
    .filter((item) => item.url !== "__DASHBOARD__" || !autorises.some((autre) => autre.url === dashboardUrl))
    .map((item) => ({
      title: item.title,
      court: item.court ?? item.title,
      icon: item.icon,
      url: item.url === "__DASHBOARD__" ? dashboardUrl : item.url,
      cle: item.url,
    }));
}

export function AppSidebar({ isOpen }: { isOpen: boolean }) {
  const pathname = usePathname();
  const { user } = useAuth();
  const visibleItems = useNavigationAutorisee();
  const { setOpenMobile } = useSidebar();

  // Ne rien afficher tant que l'utilisateur n'est pas chargé
  if (!user || !visibleItems) return null;

  const role = user.type_user;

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
              {(user.role?.nom || ROLE_LABELS[role]) ?? role}
            </span>
          </div>
        )}

        {/* Menu */}
        <nav className="flex-1 overflow-y-auto p-2 space-y-1">
          {visibleItems.map((item) => {
            const url = item.url;
            const isActive = pathname === url;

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
                  {/* Sur mobile, le tiroir se referme dès qu'on choisit une page */}
                  <Link href={url} onClick={() => setOpenMobile(false)} className="flex items-center gap-3 px-3 py-2 rounded-md">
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
