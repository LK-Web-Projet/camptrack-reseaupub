"use client";
import ProtectedRoute from "@/components/ProtectedRoute";
import ConfigurationPaiementTable from "@/components/configurations-paiement/ConfigurationPaiementTable";

export default function ConfigurationsPaiementPage() {
  return (
    <ProtectedRoute permission="page.configurations_paiement">
      <div>
        <ConfigurationPaiementTable />
      </div>
    </ProtectedRoute>
  );
}
