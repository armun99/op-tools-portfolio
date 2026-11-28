import { createFileRoute } from "@tanstack/react-router";
import { AssetListPage } from "@/modules/currency-history/components/AssetListPage";

export const Route = createFileRoute("/_authed/dashboard/currency-history/")({
  head: () => ({ meta: [{ title: "Currency Chronicle" }] }),
  component: AssetListPage,
});
