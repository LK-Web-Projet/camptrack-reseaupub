import { DASHBOARD_BY_ROLE } from "@/lib/permissions";

/**
 * Permissions requises pour afficher une page du tableau de bord (au moins une suffit).
 * La page "page.x" ouvre la liste via le menu ; "x.lecture" ouvre aussi la page, pour qu'un lien
 * direct (fiche client depuis une campagne, notification…) reste accessible à qui lit déjà ces données.
 * Les pages absentes ici (accueil, profil, notifications…) ou dotées de leur propre
 * <ProtectedRoute permission=…> ne sont contrôlées que par la connexion.
 */
const PAGES: { prefixe: string; permissions: string[] }[] = [
  { prefixe: "/dashboard/appels", permissions: ["page.appels", "appels.lecture"] },
  { prefixe: "/dashboard/campagnes", permissions: ["page.campagnes", "campagnes.lecture"] },
  { prefixe: "/dashboard/clients", permissions: ["page.clients", "clients.lecture"] },
  { prefixe: "/dashboard/lieux", permissions: ["page.lieux", "lieux.lecture"] },
  { prefixe: "/dashboard/services", permissions: ["page.services", "services.lecture"] },
  { prefixe: "/dashboard/videos", permissions: ["page.videos", "videos.lecture"] },
  { prefixe: "/desinstallation", permissions: ["page.desinstallation", "desinstallation.lecture"] },
  { prefixe: "/documentation", permissions: ["page.documentation", "documentation.lecture"] },
  { prefixe: "/dysfonctionnements", permissions: ["page.dysfonctionnements", "dysfonctionnements.lecture"] },
  { prefixe: "/photos-terrain", permissions: ["page.photos_terrain", "photos_terrain.lecture"] },
  { prefixe: "/prestataires", permissions: ["page.prestataires", "prestataires.lecture"] },
];

export function permissionsPourPage(pathname: string): string[] | undefined {
  return PAGES.find((p) => pathname === p.prefixe || pathname.startsWith(`${p.prefixe}/`))?.permissions;
}

/**
 * Page d'accueil : celle du profil (DASHBOARD_BY_ROLE) si l'utilisateur peut l'ouvrir, sinon la
 * première page qu'il peut ouvrir (cas d'un rôle personnalisé sans la page de son profil).
 */
export function pageAccueil(typeUser: string, aPermission: (code: string) => boolean): string {
  const parProfil = DASHBOARD_BY_ROLE[typeUser] ?? "/dashboard/campagnes";
  const requises = permissionsPourPage(parProfil);
  if (!requises || requises.some(aPermission)) return parProfil;
  return PAGES.find((p) => p.permissions.some(aPermission))?.prefixe ?? "/aucun-acces";
}
