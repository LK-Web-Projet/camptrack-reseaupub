"use client";

import ProtectedRoute from "@/components/ProtectedRoute";
import PaiementSuperviseurTable from "@/components/paiements/PaiementSuperviseurTable";
import { OngletsPaiements } from "@/components/paiements/lots/outils";

export default function PaiementsSuperviseursPage() {
  return (
    <ProtectedRoute permission="page.paiements">
      <div>
        <OngletsPaiements />
        <PaiementSuperviseurTable />
      </div>
    </ProtectedRoute>
  );
}

