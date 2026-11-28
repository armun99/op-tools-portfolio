import { createFileRoute, Outlet, useRouter } from "@tanstack/react-router";
import { useEffect } from "react";
import { useAuth, type RoutePermission } from "@/lib/auth";
import { AppShell } from "@/components/AppShell";
import { Spinner, Card } from "@/components/ui";

export const Route = createFileRoute("/_authed")({
  component: AuthedLayout,
});

function AuthedLayout() {
  const { user, loading } = useAuth();
  const router = useRouter();

  useEffect(() => {
    if (!loading && !user) router.navigate({ to: "/" });
  }, [user, loading, router]);

  if (loading || !user) {
    return (
      <div className="flex min-h-screen items-center justify-center">
        <Spinner className="h-8 w-8 text-primary" />
      </div>
    );
  }

  return (
    <AppShell>
      <Outlet />
    </AppShell>
  );
}

export function PermissionGate({
  permission,
  children,
}: {
  permission: RoutePermission;
  children: React.ReactNode;
}) {
  const { hasPermission } = useAuth();
  if (!hasPermission(permission)) {
    return (
      <Card className="mx-auto max-w-md text-center">
        <div className="text-5xl">🚫</div>
        <h2 className="mt-3 text-lg font-bold">Access denied</h2>
        <p className="mt-1 text-sm text-muted-foreground">
          You do not have permission to view this section.
        </p>
      </Card>
    );
  }
  return <>{children}</>;
}

export function WritePermissionGate({
  permission,
  children,
  fallback = null,
}: {
  permission: RoutePermission;
  children: React.ReactNode;
  fallback?: React.ReactNode;
}) {
  const { hasWritePermission } = useAuth();
  if (!hasWritePermission(permission)) return <>{fallback}</>;
  return <>{children}</>;
}
