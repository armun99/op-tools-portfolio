import { createFileRoute, redirect } from "@tanstack/react-router";

export const Route = createFileRoute("/_authed/dashboard/balancecheck/")({
  beforeLoad: () => {
    throw redirect({ to: "/dashboard/balancecheck/monitors" });
  },
});
