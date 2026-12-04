"use client";

import ProtectedRoute from "@/components/ProtectedRoute";
import Link from "next/link";
import { ShieldCheck, KeyRound, Users, Wallet, ArrowRight, Settings, Bot } from "lucide-react";
import { useAuth } from "@/app/context/AuthContext";

export default function ParametresPage() {
  const { isAdmin } = useAuth();
  const sections = [
    {
      title: "Rôles & Permissions Dynamiques",
      description: "Gérez les profils métier, dupliquez des rôles et personnalisez la matrice de permissions.",
      icon: ShieldCheck,
      href: "/dashboard/roles",
      color: "text-[#d61353] bg-[#d61353]/10",
    },
    {
      title: "Accès & Clés d'API Externes",
      description: "Créez des comptes d'application pour les services tiers (Proforma, FlyTrack, IA Vidéo) avec traçabilité.",
      icon: KeyRound,
      href: "/dashboard/api-keys",
      color: "text-purple-600 bg-purple-50 dark:bg-purple-950/40",
    },
    {
      title: "Gestion des Utilisateurs",
      description: "Administrez les comptes collaborateurs et attribuez-leur des rôles personnalisés.",
      icon: Users,
      href: "/dashboard/users",
      color: "text-blue-600 bg-blue-50 dark:bg-blue-950/40",
    },
    {
      title: "Configurations de Paiement",
      description: "Ajustez les montants de base, pénalités et désinstallations par type de client.",
      icon: Wallet,
      href: "/dashboard/configurations-paiement",
      color: "text-emerald-600 bg-emerald-50 dark:bg-emerald-950/40",
    },
    // Réservé à l'admin : la page et sa route API refusent les autres rôles
    ...(isAdmin
      ? [
          {
            title: "Activité des agents IA",
            description: "Consultez ce que les comptes agents IA ont modifié et les actions qui leur ont été refusées.",
            icon: Bot,
            href: "/dashboard/agents-ia",
            color: "text-amber-700 bg-amber-50 dark:bg-amber-950/40",
          },
        ]
      : []),
  ];

  return (
    <ProtectedRoute permission="page.parametres">
      <div className="p-6 max-w-5xl mx-auto space-y-6">
        <div>
          <h1 className="text-2xl font-bold text-gray-900 dark:text-white flex items-center gap-2.5">
            <Settings className="w-6 h-6 text-[#d61353]" />
            Paramètres Système & Sécurité
          </h1>
          <p className="text-sm text-gray-500 dark:text-gray-400 mt-1">
            Centre de contrôle de la sécurité, des droits d&apos;accès et des intégrations de CampTrack.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {sections.map((sec) => (
            <Link
              key={sec.title}
              href={sec.href}
              className="bg-white dark:bg-gray-800 rounded-2xl p-6 border border-gray-150 dark:border-gray-700 shadow-sm hover:shadow-md hover:border-[#d61353]/50 transition-all group flex flex-col justify-between"
            >
              <div className="flex items-start gap-4">
                <div className={`w-12 h-12 rounded-2xl flex items-center justify-center shrink-0 ${sec.color}`}>
                  <sec.icon className="w-6 h-6" />
                </div>
                <div>
                  <h2 className="text-base font-bold text-gray-900 dark:text-white group-hover:text-[#d61353] transition-colors">
                    {sec.title}
                  </h2>
                  <p className="text-xs text-gray-500 dark:text-gray-400 mt-1.5 leading-relaxed">
                    {sec.description}
                  </p>
                </div>
              </div>

              <div className="mt-6 flex items-center justify-end text-xs font-semibold text-[#d61353] group-hover:translate-x-1 transition-transform">
                Accéder <ArrowRight className="w-3.5 h-3.5 ml-1" />
              </div>
            </Link>
          ))}
        </div>
      </div>
    </ProtectedRoute>
  );
}
