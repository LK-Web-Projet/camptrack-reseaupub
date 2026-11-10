"use client";
import ProtectedRoute from "@/components/ProtectedRoute";
import UserTable from "@/components/user/UserTable";

export default function UsersPage() {
  return (
    <ProtectedRoute permission="page.users">
      <div>
        <UserTable />
      </div>
    </ProtectedRoute>
  );
}
