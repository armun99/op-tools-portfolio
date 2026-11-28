import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { SPECIAL_MONITOR_CATEGORIES } from "../special-monitor-constants";

const categorySchema = z.enum(SPECIAL_MONITOR_CATEGORIES);

export const fetchSpecialMonitors = createServerFn({ method: "POST" })
  .validator(
    z.object({
      category: z.string().optional(),
    }),
  )
  .handler(async ({ data }) => {
    const { requireRoutePermission } = await import("@/modules/auth/server/guard.server");
    await requireRoutePermission("route_transacteller_setting");
    const { listSpecialMonitors } = await import("../server/specialMonitors.server");
    return listSpecialMonitors(data.category || undefined);
  });

export const createSpecialMonitor = createServerFn({ method: "POST" })
  .validator(
    z.object({
      address: z.string().min(3, "Address is too short"),
      category: categorySchema,
      label: z.string().optional().nullable(),
      cycleMs: z.number().int().positive(),
      cycleMs2: z.number().int().positive().optional().nullable(),
    }),
  )
  .handler(async ({ data }) => {
    const { requireWritePermission } = await import("@/modules/auth/server/guard.server");
    await requireWritePermission("route_transacteller_setting");
    const { addSpecialMonitor } = await import("../server/specialMonitors.server");
    return addSpecialMonitor(data);
  });

export const deleteSpecialMonitor = createServerFn({ method: "POST" })
  .validator(
    z.object({
      id: z.number().int().positive(),
    }),
  )
  .handler(async ({ data }) => {
    const { requireWritePermission } = await import("@/modules/auth/server/guard.server");
    await requireWritePermission("route_transacteller_setting");
    const { removeSpecialMonitorById } = await import("../server/specialMonitors.server");
    return removeSpecialMonitorById(data.id);
  });

export const updateSpecialMonitorAddress = createServerFn({ method: "POST" })
  .validator(
    z.object({
      id: z.number().int().positive(),
      address: z.string().min(3, "Address is too short"),
    }),
  )
  .handler(async ({ data }) => {
    const { requireWritePermission } = await import("@/modules/auth/server/guard.server");
    await requireWritePermission("route_transacteller_setting");
    const { updateSpecialMonitorAddressById } = await import("../server/specialMonitors.server");
    return updateSpecialMonitorAddressById(data.id, data.address);
  });
