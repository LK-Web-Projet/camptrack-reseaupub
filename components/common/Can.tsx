"use client";

import React, { ReactNode } from "react";
import { useAuth } from "@/app/context/AuthContext";

export interface CanProps {
  permission?: string;
  permissions?: string[];
  module?: string;
  action?: string;
  children: ReactNode;
  fallback?: ReactNode;
}

/**
 * Composant pour masquer/afficher automatiquement une section, un bouton ou un bloc
 * selon les permissions granulaires de l'utilisateur connecté.
 *
 * Exemples :
 *   <Can permission="prestataires.export">
 *     <ExportButton />
 *   </Can>
 *
 *   <Can module="campagnes" action="ecriture">
 *     <CreateCampaignButton />
 *   </Can>
 */
export function Can({
  permission,
  permissions,
  module,
  action,
  children,
  fallback = null,
}: CanProps) {
  const { hasPermission, isAdmin } = useAuth();

  if (isAdmin) {
    return <>{children}</>;
  }

  let allowed = false;

  if (permission) {
    allowed = hasPermission(permission);
  } else if (module && action) {
    allowed = hasPermission(`${module}.${action}`);
  } else if (permissions && permissions.length > 0) {
    // Si une liste de permissions est passée, l'utilisateur doit en avoir au moins une
    allowed = permissions.some((p) => hasPermission(p));
  }

  return allowed ? <>{children}</> : <>{fallback}</>;
}

export default Can;

