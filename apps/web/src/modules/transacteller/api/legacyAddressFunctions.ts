import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { normalizeNetwork } from "../constants";

const networkSchema = z
  .string()
  .trim()
  .min(1, "Network is required")
  .max(50, "Network name is too long")
  .transform(normalizeNetwork)
  .refine((n) => /^[A-Z0-9][A-Z0-9._-]{0,49}$/i.test(n), {
    message: "Use letters, numbers, dots, underscores, or hyphens",
  });

export const fetchLegacyMonitoringAddresses = createServerFn({ method: "POST" })
  .validator(
    z.object({
      network: z.string().optional(),
    }),
  )
  .handler(async ({ data }) => {
    const { requireRoutePermission } = await import("@/modules/auth/server/guard.server");
    await requireRoutePermission("route_transacteller_setting");
    const { listLegacyMonitoringAddresses } = await import("../server/legacy-addresses.server");
    return listLegacyMonitoringAddresses(data.network || undefined);
  });

export const createLegacyMonitoringAddress = createServerFn({ method: "POST" })
  .validator(
    z.object({
      address: z.string().min(3, "Address is too short"),
      network: networkSchema,
      label: z.string().min(1, "Name is required").max(255),
    }),
  )
  .handler(async ({ data }) => {
    const { requireWritePermission } = await import("@/modules/auth/server/guard.server");
    await requireWritePermission("route_transacteller_setting");
    const { addLegacyMonitoringAddress } = await import("../server/legacy-addresses.server");
    return addLegacyMonitoringAddress(data.address, data.network, data.label);
  });

export const deleteLegacyMonitoringAddress = createServerFn({ method: "POST" })
  .validator(
    z.object({
      id: z.number().int().positive(),
    }),
  )
  .handler(async ({ data }) => {
    const { requireWritePermission } = await import("@/modules/auth/server/guard.server");
    await requireWritePermission("route_transacteller_setting");
    const { removeLegacyMonitoringAddressById } = await import("../server/legacy-addresses.server");
    return removeLegacyMonitoringAddressById(data.id);
  });

export const updateLegacyMonitoringAddress = createServerFn({ method: "POST" })
  .validator(
    z
      .object({
        id: z.number().int().positive(),
        address: z.string().min(3, "Address is too short").optional(),
        label: z.string().min(1, "Name is required").max(255).optional(),
      })
      .refine((data) => data.address !== undefined || data.label !== undefined, {
        message: "Nothing to update",
      }),
  )
  .handler(async ({ data }) => {
    const { requireWritePermission } = await import("@/modules/auth/server/guard.server");
    await requireWritePermission("route_transacteller_setting");
    const { updateLegacyMonitoringAddressById } = await import("../server/legacy-addresses.server");
    return updateLegacyMonitoringAddressById(data.id, {
      address: data.address,
      label: data.label,
    });
  });
