"use client";
import ProtectedRoute from "@/components/ProtectedRoute";
import PaiementTable from "@/components/paiements/PaiementTable";
import { ROLES } from "@/lib/permissions";

export default function PaiementsPage() {
  return (
    <ProtectedRoute allowedRoles={ROLES.paiements.lecture as unknown as string[]}>
      <div>
        <PaiementTable />
      </div>
    </ProtectedRoute>
  );
}
