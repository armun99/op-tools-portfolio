import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { BALANCEGUARD_ASSET_TYPES, BALANCEGUARD_NETWORKS } from "../constants";

const networkSchema = z.enum(BALANCEGUARD_NETWORKS);
const assetTypeSchema = z.enum(BALANCEGUARD_ASSET_TYPES);

export const fetchMonitors = createServerFn({ method: "POST" })
  .validator(
    z.object({
      network: z.string().optional(),
    }),
  )
  .handler(async ({ data }) => {
    const { requireRoutePermission } = await import("@/modules/auth/server/guard.server");
    await requireRoutePermission("route_balance_check");
    const { listMonitors } = await import("../server/monitors.server");
    return listMonitors(data.network || undefined);
  });

export const createMonitor = createServerFn({ method: "POST" })
  .validator(
    z.object({
      label: z.string().min(1).max(100),
      network: networkSchema,
      address: z.string().min(3),
      assetType: assetTypeSchema,
      contractAddress: z.string().nullable().optional(),
      symbol: z.string().min(1).max(50),
      decimals: z.number().int().min(0).max(36),
      threshold: z.string().min(1),
      pollIntervalMs: z.number().int().min(60_000).optional(),
      enabled: z.boolean().optional(),
    }),
  )
  .handler(async ({ data }) => {
    const { requireWritePermission } = await import("@/modules/auth/server/guard.server");
    await requireWritePermission("route_balance_check");
    const { addMonitor } = await import("../server/monitors.server");
    return addMonitor(data);
  });

export const deleteMonitor = createServerFn({ method: "POST" })
  .validator(
    z.object({
      id: z.number().int().positive(),
    }),
  )
  .handler(async ({ data }) => {
    const { requireWritePermission } = await import("@/modules/auth/server/guard.server");
    await requireWritePermission("route_balance_check");
    const { removeMonitorById } = await import("../server/monitors.server");
    return removeMonitorById(data.id);
  });

export const updateMonitor = createServerFn({ method: "POST" })
  .validator(
    z.object({
      id: z.number().int().positive(),
      label: z.string().min(1).max(100).optional(),
      network: networkSchema.optional(),
      address: z.string().min(3).optional(),
      assetType: assetTypeSchema.optional(),
      contractAddress: z.string().nullable().optional(),
      symbol: z.string().min(1).max(50).optional(),
      decimals: z.number().int().min(0).max(36).optional(),
      threshold: z.string().optional(),
      pollIntervalMs: z.number().int().min(60_000).optional(),
      enabled: z.boolean().optional(),
    }),
  )
  .handler(async ({ data }) => {
    const { requireWritePermission } = await import("@/modules/auth/server/guard.server");
    await requireWritePermission("route_balance_check");
    const { updateMonitorById } = await import("../server/monitors.server");
    const { id, ...fields } = data;
    return updateMonitorById(id, fields);
  });
