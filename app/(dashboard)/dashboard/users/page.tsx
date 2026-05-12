"use client";
import ProtectedRoute from "@/components/ProtectedRoute";
import UserTable from "@/components/user/UserTable";
import { ROLES } from "@/lib/permissions";

export default function UsersPage() {
  return (
    <ProtectedRoute allowedRoles={ROLES.utilisateurs.lecture as unknown as string[]}>
      <div>
        <UserTable />
      </div>
    </ProtectedRoute>
  );
}
