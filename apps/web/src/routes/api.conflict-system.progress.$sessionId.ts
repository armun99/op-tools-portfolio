import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/api/conflict-system/progress/$sessionId")({
  server: {
    handlers: {
      GET: async ({ params }) => {
        try {
          const { requireRoutePermission } = await import("@/modules/auth/server/guard.server");
          await requireRoutePermission("route_conflict_system");

          const { proxyConflictProgress } = await import(
            "@/modules/conflict-system/server/client.server"
          );

          const stream = await proxyConflictProgress(params.sessionId);

          return new Response(stream, {
            headers: {
              "Content-Type": "text/event-stream",
              "Cache-Control": "no-cache, no-transform",
              Connection: "keep-alive",
              "X-Accel-Buffering": "no",
            },
          });
        } catch {
          return new Response("Forbidden", { status: 403 });
        }
      },
    },
  },
});
