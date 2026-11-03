"use client";
import ProtectedRoute from "@/components/ProtectedRoute";
import PaiementTable from "@/components/paiements/PaiementTable";
import { OngletsPaiements } from "@/components/paiements/lots/outils";

export default function PaiementsPage() {
  return (
    <ProtectedRoute permission="page.paiements">
      <div>
        <OngletsPaiements />
        <PaiementTable />
      </div>
    </ProtectedRoute>
  );
}
