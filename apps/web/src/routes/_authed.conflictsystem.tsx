import { createFileRoute } from "@tanstack/react-router";
import { ConflictUploadPage } from "@/modules/conflict-system/components/ConflictUploadPage";
import { PermissionGate } from "./_authed";

export const Route = createFileRoute("/_authed/conflictsystem")({
  head: () => ({ meta: [{ title: "Crypto Conflict System" }] }),
  component: Page,
});

function Page() {
  return (
    <PermissionGate permission="route_conflict_system">
      <ConflictUploadPage />
    </PermissionGate>
  );
}
