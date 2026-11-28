import { createFileRoute, redirect } from "@tanstack/react-router";

export const Route = createFileRoute("/_authed/dashboard/snapshot-watch/")({
  beforeLoad: () => {
    throw redirect({ to: "/dashboard/snapshot-watch/hourly" });
  },
});
