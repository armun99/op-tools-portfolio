import { createFileRoute, redirect } from "@tanstack/react-router";

export const Route = createFileRoute("/_authed/dashboard/transactellersetting/")({
  beforeLoad: () => {
    throw redirect({ to: "/dashboard/transactellersetting/addresses" });
  },
});
