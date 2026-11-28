import { createFileRoute } from "@tanstack/react-router";
import { AssetDetailPage } from "@/modules/currency-history/components/AssetDetailPage";

export const Route = createFileRoute("/_authed/dashboard/currency-history/$assetId")({
  head: () => ({ meta: [{ title: "Currency Chronicle" }] }),
  component: Page,
});

function Page() {
  const { assetId } = Route.useParams();
  return <AssetDetailPage assetId={Number(assetId)} />;
}
