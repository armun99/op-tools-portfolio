import { createFileRoute, redirect } from "@tanstack/react-router";

export const Route = createFileRoute("/_authed/dashboard/exchange-deposit-check/")({
  beforeLoad: () => {
    throw redirect({ to: "/dashboard/exchange-deposit-check/enhanced" });
  },
});
