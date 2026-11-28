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

export const fetchMonitoringAddresses = createServerFn({ method: "POST" })
  .validator(
    z.object({
      network: z.string().optional(),
    }),
  )
  .handler(async ({ data }) => {
    const { requireRoutePermission } = await import("@/modules/auth/server/guard.server");
    await requireRoutePermission("route_transacteller_setting");
    const { listMonitoringAddresses } = await import("../server/addresses.server");
    return listMonitoringAddresses(data.network || undefined);
  });

export const createMonitoringAddress = createServerFn({ method: "POST" })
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
    const { addMonitoringAddress } = await import("../server/addresses.server");
    return addMonitoringAddress(data.address, data.network, data.label);
  });

export const deleteMonitoringAddress = createServerFn({ method: "POST" })
  .validator(
    z.object({
      id: z.number().int().positive(),
    }),
  )
  .handler(async ({ data }) => {
    const { requireWritePermission } = await import("@/modules/auth/server/guard.server");
    await requireWritePermission("route_transacteller_setting");
    const { removeMonitoringAddressById } = await import("../server/addresses.server");
    return removeMonitoringAddressById(data.id);
  });

export const updateMonitoringAddress = createServerFn({ method: "POST" })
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
    const { updateMonitoringAddressById } = await import("../server/addresses.server");
    return updateMonitoringAddressById(data.id, {
      address: data.address,
      label: data.label,
    });
  });
