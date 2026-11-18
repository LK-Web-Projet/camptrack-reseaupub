"use client";
import ProtectedRoute from "@/components/ProtectedRoute";
import FacturesTable from "@/components/paiements/factures/FacturesTable";
import { OngletsPaiements } from "@/components/paiements/lots/outils";

export default function FacturesPage() {
  return (
    <ProtectedRoute permissions={["factures.lecture"]}>
      <div>
        <OngletsPaiements />
        <FacturesTable />
      </div>
    </ProtectedRoute>
  );
}
