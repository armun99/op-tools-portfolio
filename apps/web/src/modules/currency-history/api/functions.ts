import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { ASSET_STATUSES } from "../constants";

const assetStatusSchema = z.enum(ASSET_STATUSES);

export const listChronicleAssets = createServerFn({ method: "POST" })
  .validator(
    z.object({
      q: z.string().optional(),
      status: assetStatusSchema.optional(),
    }),
  )
  .handler(async ({ data }) => {
    const { requireRoutePermission } = await import("@/modules/auth/server/guard.server");
    await requireRoutePermission("route_currency_history");
    const { listAssetsFromService } = await import("../server/client.server");
    return listAssetsFromService({ q: data.q, status: data.status });
  });

export const getChronicleAsset = createServerFn({ method: "POST" })
  .validator(z.object({ id: z.number().int().positive() }))
  .handler(async ({ data }) => {
    const { requireRoutePermission } = await import("@/modules/auth/server/guard.server");
    await requireRoutePermission("route_currency_history");
    const { getAssetFromService } = await import("../server/client.server");
    return getAssetFromService(data.id);
  });

export const createChronicleAsset = createServerFn({ method: "POST" })
  .validator(
    z.object({
      symbol: z.string().min(1).max(32),
      name: z.string().min(1).max(191),
      status: assetStatusSchema.optional(),
    }),
  )
  .handler(async ({ data }) => {
    const { requireWritePermission } = await import("@/modules/auth/server/guard.server");
    await requireWritePermission("route_currency_history");
    const { createAssetOnService } = await import("../server/client.server");
    return createAssetOnService(data);
  });

export const updateChronicleAsset = createServerFn({ method: "POST" })
  .validator(
    z.object({
      id: z.number().int().positive(),
      symbol: z.string().min(1).max(32).optional(),
      name: z.string().min(1).max(191).optional(),
      status: assetStatusSchema.optional(),
    }),
  )
  .handler(async ({ data }) => {
    const { requireWritePermission } = await import("@/modules/auth/server/guard.server");
    await requireWritePermission("route_currency_history");
    const { updateAssetOnService } = await import("../server/client.server");
    const { id, ...input } = data;
    return updateAssetOnService(id, input);
  });

export const createChronicleEvent = createServerFn({ method: "POST" })
  .validator(
    z.object({
      assetId: z.number().int().positive(),
      event: z.string().min(1).max(2000),
      startedAt: z.string().min(1),
      createdBy: z.string().nullable().optional(),
    }),
  )
  .handler(async ({ data }) => {
    const { requireWritePermission } = await import("@/modules/auth/server/guard.server");
    const user = await requireWritePermission("route_currency_history");
    const { createEventOnService } = await import("../server/client.server");
    const { assetId, ...input } = data;
    return createEventOnService(assetId, {
      ...input,
      createdBy: input.createdBy ?? user.username,
    });
  });

export const deleteChronicleEvent = createServerFn({ method: "POST" })
  .validator(z.object({ eventId: z.number().int().positive() }))
  .handler(async ({ data }) => {
    const { requireWritePermission } = await import("@/modules/auth/server/guard.server");
    await requireWritePermission("route_currency_history");
    const { deleteEventOnService } = await import("../server/client.server");
    return deleteEventOnService(data.eventId);
  });
