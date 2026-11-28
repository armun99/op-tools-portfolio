import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/api/conflict-system/upload")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        try {
          const { requireRoutePermission } = await import("@/modules/auth/server/guard.server");
          await requireRoutePermission("route_conflict_system");

          const formData = await request.formData();
          const file = formData.get("file");
          const sessionId =
            (formData.get("sessionId") as string | null) ??
            `session_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`;

          if (!(file instanceof File)) {
            return Response.json({ error: "No file uploaded" }, { status: 400 });
          }

          const { uploadConflictFile } = await import(
            "@/modules/conflict-system/server/client.server"
          );
          const result = await uploadConflictFile(file, sessionId);
          return Response.json(result);
        } catch (error) {
          const message = error instanceof Error ? error.message : "Error processing file";
          console.error("[conflict-system/upload]", error);
          const status =
            message === "Unauthorized" || message === "Forbidden"
              ? 403
              : message.includes("allowed") || message.includes("parsing")
                ? 400
                : 500;
          return Response.json({ error: message, success: false }, { status });
        }
      },
    },
  },
});
