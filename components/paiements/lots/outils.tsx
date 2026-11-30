"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { CreditCard, FileText, Layers, UserCheck, ClipboardList } from "lucide-react";
import { useAuth } from "@/app/context/AuthContext";

export const formatMoney = (amount: number) =>
  new Intl.NumberFormat("fr-FR", { style: "currency", currency: "XOF", minimumFractionDigits: 0 }).format(amount);

export const formatDate = (date: string | null | undefined) =>
  date
    ? new Date(date).toLocaleString("fr-FR", { day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" })
    : "—";

export const LIBELLES_TYPES: Record<string, string> = {
  INSTALLATION: "Installation",
  DESINSTALLATION: "Désinstallation",
  RENOUVELLEMENT: "Renouvellement",
  AUTRE: "Tiers",
};

export const STATUTS_LOT: Record<string, { libelle: string; classe: string }> = {
  EN_ATTENTE: {
    libelle: "En attente",
    classe: "bg-amber-50 text-amber-700 dark:bg-amber-900/30 dark:text-amber-400 ring-1 ring-amber-200 dark:ring-amber-800",
  },
  PAYE: {
    libelle: "Payé",
    classe: "bg-emerald-50 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-400 ring-1 ring-emerald-200 dark:ring-emerald-800",
  },
  ANNULE: {
    libelle: "Annulé",
    classe: "bg-gray-100 text-gray-600 dark:bg-gray-700 dark:text-gray-400 ring-1 ring-gray-200 dark:ring-gray-600",
  },
};

export function BadgeStatutLot({ statut }: { statut: string }) {
  const s = STATUTS_LOT[statut] ?? STATUTS_LOT.EN_ATTENTE;
  return (
    <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium whitespace-nowrap ${s.classe}`}>
      {s.libelle}
    </span>
  );
}

/** Télécharge le fichier d'un lot (même mécanique que l'export Excel des paiements). */
export async function telechargerFichierLot(
  apiClient: (url: string, options?: RequestInit) => Promise<Response>,
  idLot: string,
  reference: string
) {
  const res = await apiClient(`/api/paiements/lots/${idLot}/fichier`);
  if (!res.ok) {
    const e = await res.json().catch(() => ({}));
    throw new Error(e.error || "Téléchargement du fichier impossible");
  }
  const disposition = res.headers.get("Content-Disposition") || "";
  const nomFichier = /filename="([^"]+)"/.exec(disposition)?.[1] || `${reference}.xlsx`;
  const url = URL.createObjectURL(await res.blob());
  const a = document.createElement("a");
  a.href = url;
  a.download = nomFichier;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

/** Onglets Paiements / Paiements groupés, en tête des deux pages. */
export function OngletsPaiements() {
  const pathname = usePathname();
  const { hasPermission } = useAuth();
  const onglets = [
    { href: "/paiements", libelle: "Paiements", Icone: CreditCard, actif: pathname === "/paiements" },
    { href: "/paiements/lots", libelle: "Paiements groupés", Icone: Layers, actif: pathname?.startsWith("/paiements/lots") },
    { href: "/paiements/superviseurs", libelle: "Superviseurs", Icone: UserCheck, actif: pathname?.startsWith("/paiements/superviseurs") },
    { href: "/paiements/rapport", libelle: "Rapport", Icone: ClipboardList, actif: pathname?.startsWith("/paiements/rapport") },
    ...(hasPermission("factures.lecture")
      ? [{ href: "/paiements/factures", libelle: "Factures", Icone: FileText, actif: pathname?.startsWith("/paiements/factures") }]
      : []),
  ];
  return (
    <div className="px-4 sm:px-6 pt-4 sm:pt-6 bg-gray-50 dark:bg-gray-900">
      <nav className="inline-flex rounded-xl border border-gray-200 dark:border-gray-700 p-1 bg-white dark:bg-gray-800 text-sm">
        {onglets.map(({ href, libelle, Icone, actif }) => (
          <Link
            key={href}
            href={href}
            className={`flex items-center gap-2 px-3.5 py-1.5 rounded-lg font-medium transition ${
              actif
                ? "bg-[#d61353] text-white"
                : "text-gray-600 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-700"
            }`}
          >
            <Icone className="w-4 h-4" />
            {libelle}
          </Link>
        ))}
      </nav>
    </div>
  );
}
