"use client";
import ProtectedRoute from "@/components/ProtectedRoute";
import LotsTable from "@/components/paiements/lots/LotsTable";
import { OngletsPaiements } from "@/components/paiements/lots/outils";

export default function LotsPaiementPage() {
  return (
    <ProtectedRoute permission="page.paiements">
      <div>
        <OngletsPaiements />
        <LotsTable />
      </div>
    </ProtectedRoute>
  );
}
