"use client";
import ProtectedRoute from "@/components/ProtectedRoute";
import ConfigurationPaiementTable from "@/components/configurations-paiement/ConfigurationPaiementTable";
import { ROLES } from "@/lib/permissions";

export default function ConfigurationsPaiementPage() {
  return (
    <ProtectedRoute allowedRoles={ROLES.configurations_paiement.lecture as unknown as string[]}>
      <div>
        <ConfigurationPaiementTable />
      </div>
    </ProtectedRoute>
  );
}
