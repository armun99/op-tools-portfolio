import { createFileRoute, redirect } from "@tanstack/react-router";

export const Route = createFileRoute("/_authed/dashboard/exdiff/")({
  beforeLoad: () => {
    throw redirect({ to: "/dashboard/exdiff/sources" });
  },
});
