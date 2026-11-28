import { createFileRoute } from "@tanstack/react-router";
import { PermissionGate } from "./_authed";
import { UserManagementPage } from "@/modules/auth";

export const Route = createFileRoute("/_authed/dashboard/admin/users")({
  head: () => ({ meta: [{ title: "User Management" }] }),
  component: () => (
    <PermissionGate permission="user_management">
      <UserManagementPage />
    </PermissionGate>
  ),
});
