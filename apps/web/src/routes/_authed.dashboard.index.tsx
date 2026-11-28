import { createFileRoute } from "@tanstack/react-router";
import { useAuth } from "@/lib/auth";

export const Route = createFileRoute("/_authed/dashboard/")({
  head: () => ({ meta: [{ title: "Dashboard — OP tools" }] }),
  component: DashboardHome,
});

function DashboardHome() {
  const { user } = useAuth();

  return (
    <div className="flex min-h-[50vh] flex-col items-center justify-center text-center">
      <p className="text-sm text-muted-foreground">Welcome</p>
      <h1 className="mt-2 text-2xl font-bold text-foreground">
        {user?.username}
      </h1>
      <p className="mt-3 max-w-md text-sm text-muted-foreground">
        Choose a tool from the menu above.
      </p>
    </div>
  );
}
