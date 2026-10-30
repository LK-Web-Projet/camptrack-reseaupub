"use client";
import ProtectedRoute from "@/components/ProtectedRoute";
import PaiementTable from "@/components/paiements/PaiementTable";

export default function PaiementsPage() {
  return (
    <ProtectedRoute permission="page.paiements">
      <div>
        <PaiementTable />
      </div>
    </ProtectedRoute>
  );
}
