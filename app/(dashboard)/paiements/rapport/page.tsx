"use client";

import ProtectedRoute from "@/components/ProtectedRoute";
import RapportPaiementsTable from "@/components/paiements/RapportPaiementsTable";
import { OngletsPaiements } from "@/components/paiements/lots/outils";

export default function PaiementsRapportPage() {
  return (
    <ProtectedRoute permission="page.paiements">
      <div>
        <OngletsPaiements />
        <RapportPaiementsTable />
      </div>
    </ProtectedRoute>
  );
}
