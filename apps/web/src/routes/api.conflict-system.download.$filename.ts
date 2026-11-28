import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/api/conflict-system/download/$filename")({
  server: {
    handlers: {
      GET: async ({ params }) => {
        try {
          const { requireRoutePermission } = await import("@/modules/auth/server/guard.server");
          await requireRoutePermission("route_conflict_system");

          const { downloadConflictReport } = await import(
            "@/modules/conflict-system/server/client.server"
          );
          const upstream = await downloadConflictReport(decodeURIComponent(params.filename));
          const buffer = Buffer.from(await upstream.arrayBuffer());

          return new Response(buffer, {
            headers: {
              "Content-Type":
                "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
              "Content-Disposition": `attachment; filename="${params.filename}"`,
            },
          });
        } catch {
          return new Response("Forbidden", { status: 403 });
        }
      },
    },
  },
});
