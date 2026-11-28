/**
 * Copy this folder to `modules/<your-app>/` when adding a new product tool.
 *
 * Checklist:
 * 1. Add entry in `src/config/apps.registry.ts` (status: "planned" → "active")
 * 2. Add `RoutePermission` in `src/lib/auth.tsx`
 * 3. Create routes under `src/routes/_authed.dashboard.<your-app>.*.tsx`
 * 4. Pair with `services/<your-app>/` worker or API
 */
export const APP_ID = "my-tool" as const;

export const HUB_ITEMS = [
  {
    icon: "📍",
    title: "Sample section",
    description: "Short description",
    to: "/dashboard/my-tool/example",
  },
] as const;

// export { myAction } from "./api/functions";
// export type { MyRow } from "./constants";
