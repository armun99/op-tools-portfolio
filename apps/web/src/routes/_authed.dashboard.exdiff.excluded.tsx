import { createFileRoute } from "@tanstack/react-router";
import { PageHeader } from "@/components/ui";
import { PermissionGate } from "./_authed";
import { ExcludedSymbolsSection } from "@/modules/exdiff/components/ExcludedSymbolsSection";

export const Route = createFileRoute("/_authed/dashboard/exdiff/excluded")({
  head: () => ({ meta: [{ title: "ExDiff — Excluded Symbols" }] }),
  component: Page,
});

function Page() {
  return (
    <PermissionGate permission="route_exdiff_watcher">
      <ExcludedPage />
    </PermissionGate>
  );
}

function ExcludedPage() {
  return (
    <div dir="ltr" className="text-left">
      <PageHeader
        title="Excluded Symbols"
        subtitle="Symbols the worker ignores when fetching prices"
      />
      <ExcludedSymbolsSection />
    </div>
  );
}
