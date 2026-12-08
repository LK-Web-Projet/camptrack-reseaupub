"use client";

import { useState, type ReactNode } from "react";
import { ChevronDown } from "lucide-react";

type SectionRepliableProps = {
  icon: ReactNode;
  /** Fond du carré de l'icône (ex. "bg-gray-100") ; sans lui, l'icône est affichée seule. */
  iconBg?: string;
  title: string;
  /** Compteur affiché à côté du titre. */
  badge?: number;
  /** Pastilles supplémentaires après le compteur (ex. documents expirés). */
  extra?: ReactNode;
  /** Bouton d'action à droite de l'en-tête (un clic dessus ne replie pas la section). */
  action?: ReactNode;
  children: ReactNode;
  /**
   * "toujours" : repliable sur tous les écrans, contenu monté seulement quand il est ouvert.
   * "mobile" : repliable sous 768 px uniquement ; toujours ouvert au-dessus.
   */
  mode?: "toujours" | "mobile";
  ouvertParDefaut?: boolean;
  /** Classes du corps de la section. */
  className?: string;
};

export default function SectionRepliable({
  icon, iconBg, title, badge, extra, action, children,
  mode = "toujours", ouvertParDefaut = false, className = "",
}: SectionRepliableProps) {
  const [open, setOpen] = useState(ouvertParDefaut);
  const mobileSeulement = mode === "mobile";
  const basculer = () => setOpen((v) => !v);

  return (
    <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-100 dark:border-gray-700 shadow-sm overflow-hidden">
      <div
        role="button"
        tabIndex={0}
        aria-expanded={open}
        onClick={basculer}
        onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); basculer(); } }}
        className={`flex items-center justify-between gap-3 px-5 py-4 select-none transition-colors ${
          mobileSeulement
            ? "max-md:cursor-pointer max-md:active:bg-gray-50 dark:max-md:active:bg-gray-700/20"
            : "cursor-pointer hover:bg-gray-50/50 dark:hover:bg-gray-700/20"
        }`}
      >
        {/* Partie gauche : icône + titre + compteur */}
        <div className="flex items-center gap-3 min-w-0">
          {iconBg ? (
            <div className={`w-8 h-8 rounded-lg ${iconBg} flex items-center justify-center shrink-0`}>{icon}</div>
          ) : (
            <span className="shrink-0">{icon}</span>
          )}
          <h2 className="text-sm font-bold text-gray-800 dark:text-white truncate max-md:whitespace-normal max-md:line-clamp-2">{title}</h2>
          {badge !== undefined && (
            <span className="text-xs font-semibold text-gray-400 bg-gray-100 dark:bg-gray-700 px-2 py-0.5 rounded-full shrink-0">{badge}</span>
          )}
          {extra}
        </div>

        {/* Partie droite : action (clic isolé) + chevron */}
        <div className="flex items-center gap-2 shrink-0">
          {action && (
            <div onClick={(e) => e.stopPropagation()} onKeyDown={(e) => e.stopPropagation()}>
              {action}
            </div>
          )}
          <ChevronDown className={`w-4 h-4 text-gray-400 transition-transform duration-200 shrink-0 ${open ? "rotate-180" : ""} ${mobileSeulement ? "md:hidden" : ""}`} />
        </div>
      </div>

      {mobileSeulement ? (
        // Toujours monté : visible sur ordinateur, masqué sur mobile tant que la section est fermée
        <div className={`border-t border-gray-100 dark:border-gray-700 ${open ? "" : "max-md:hidden"} ${className}`}>
          {children}
        </div>
      ) : (
        open && (
          <div className={`border-t border-gray-100 dark:border-gray-700 ${className}`}>
            {children}
          </div>
        )
      )}
    </div>
  );
}
