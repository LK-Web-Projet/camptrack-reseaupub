"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Menu } from "lucide-react";

import { useNavigationAutorisee, type ElementNavigation } from "@/components/app-sidebar";
import { useSidebar } from "@/components/ui/sidebar";
import { cn } from "@/lib/utils";

/** Ordre de priorité des raccourcis (adresses de NAV_ITEMS) ; les 4 premiers autorisés sont affichés. */
const PRIORITE = [
  "/capture",
  "__DASHBOARD__",
  "/dashboard/campagnes",
  "/prestataires",
  "/paiements",
  "/photos-terrain",
  "/dashboard/appels",
  "/dysfonctionnements",
  "/desinstallation",
  "/dashboard/clients",
  "/dashboard/services",
  "/dashboard/lieux",
  "/dashboard/videos",
  "/documentation",
];
const NB_RACCOURCIS = 4;

/** Vrai quand l'élément ouvre le clavier virtuel (champ texte, zone de saisie…). */
function ouvreLeClavier(el: EventTarget | null): boolean {
  if (!(el instanceof HTMLElement)) return false;
  if (el.isContentEditable || el instanceof HTMLTextAreaElement) return true;
  if (el instanceof HTMLInputElement) {
    return !["checkbox", "radio", "button", "submit", "reset", "file", "range", "color", "image", "hidden"].includes(el.type);
  }
  return false;
}

/** Raccourci actif : l'adresse la plus précise qui correspond à la page (pages de détail comprises). */
function raccourciActif(raccourcis: ElementNavigation[], pathname: string): string | null {
  let meilleur: string | null = null;
  for (const r of raccourcis) {
    // Le tableau de bord ne s'allume que sur sa propre page (son adresse peut préfixer d'autres pages).
    const correspond = r.cle === "__DASHBOARD__"
      ? pathname === r.url
      : pathname === r.url || pathname.startsWith(r.url + "/");
    if (correspond && (!meilleur || r.url.length > meilleur.length)) meilleur = r.url;
  }
  return meilleur;
}

/**
 * Barre de navigation en bas de l'écran, sur mobile uniquement (< 768 px) :
 * 4 raccourcis choisis parmi les pages autorisées + un bouton « Menu » qui ouvre le tiroir.
 * Placée dans le flux (pas en fixed) : les modales passent par-dessus, le contenu n'est jamais caché.
 */
export default function BarreNavigationMobile() {
  const pathname = usePathname();
  const elements = useNavigationAutorisee();
  const { openMobile, setOpenMobile } = useSidebar();
  const [clavierOuvert, setClavierOuvert] = useState(false);

  // Cachée pendant la saisie : sinon, sur Android, elle remonte au-dessus du clavier.
  useEffect(() => {
    const auFocus = (e: FocusEvent) => setClavierOuvert(ouvreLeClavier(e.target));
    const aLaSortie = (e: FocusEvent) => {
      if (!ouvreLeClavier(e.relatedTarget)) setClavierOuvert(false);
    };
    document.addEventListener("focusin", auFocus);
    document.addEventListener("focusout", aLaSortie);
    return () => {
      document.removeEventListener("focusin", auFocus);
      document.removeEventListener("focusout", aLaSortie);
    };
  }, []);

  const raccourcis = (elements ?? [])
    .filter((e) => PRIORITE.includes(e.cle))
    .sort((a, b) => PRIORITE.indexOf(a.cle) - PRIORITE.indexOf(b.cle))
    .slice(0, NB_RACCOURCIS);
  const actif = raccourciActif(raccourcis, pathname);

  const classeBouton = "flex flex-1 min-w-0 flex-col items-center justify-center gap-0.5 h-14 px-1 text-[11px] font-medium leading-tight transition-colors";

  return (
    // La marge du bas laisse la place à la barre d'accueil des iPhone (0 ailleurs).
    <nav
      aria-label="Navigation principale"
      className="md:hidden shrink-0 bg-white dark:bg-gray-800 border-t border-gray-100 dark:border-gray-700 pb-[env(safe-area-inset-bottom)]"
    >
      {elements && !clavierOuvert && (
        <ul className="flex items-stretch">
          {raccourcis.map((r) => {
            const estActif = r.url === actif;
            const Icone = r.icon;
            return (
              <li key={r.cle} className="flex flex-1 min-w-0">
                <Link
                  href={r.url}
                  aria-current={estActif ? "page" : undefined}
                  className={cn(
                    classeBouton,
                    estActif
                      ? "text-pink-700 dark:text-pink-400"
                      : "text-gray-500 dark:text-gray-400 active:bg-gray-100 dark:active:bg-gray-700"
                  )}
                >
                  <span className={cn("flex items-center justify-center w-12 h-7 rounded-full", estActif && "bg-pink-100 dark:bg-pink-900/30")}>
                    <Icone className="w-5 h-5 shrink-0" />
                  </span>
                  <span className="max-w-full truncate">{r.court}</span>
                </Link>
              </li>
            );
          })}
          <li className="flex flex-1 min-w-0">
            <button
              type="button"
              onClick={() => setOpenMobile(!openMobile)}
              aria-expanded={openMobile}
              className={cn(classeBouton, "text-gray-500 dark:text-gray-400 active:bg-gray-100 dark:active:bg-gray-700")}
            >
              <span className="flex items-center justify-center w-12 h-7 rounded-full">
                <Menu className="w-5 h-5 shrink-0" />
              </span>
              <span>Menu</span>
            </button>
          </li>
        </ul>
      )}
    </nav>
  );
}
