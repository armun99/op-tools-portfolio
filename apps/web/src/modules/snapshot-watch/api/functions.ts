import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { SNAPSHOT_WATCH_NETWORKS } from "../constants";

const networkSchema = z.enum(SNAPSHOT_WATCH_NETWORKS);

export const fetchSnapshotWatchMeta = createServerFn({ method: "GET" }).handler(async () => {
  const { requireRoutePermission } = await import("@/modules/auth/server/guard.server");
  await requireRoutePermission("route_snapshot_watch");
  const { fetchMetaFromService } = await import("../server/client.server");
  return fetchMetaFromService();
});

export const fetchSnapshotAddresses = createServerFn({ method: "GET" }).handler(async () => {
  const { requireRoutePermission } = await import("@/modules/auth/server/guard.server");
  await requireRoutePermission("route_snapshot_watch");
  const { fetchAddressesFromService } = await import("../server/client.server");
  return fetchAddressesFromService();
});

export const createSnapshotAddress = createServerFn({ method: "POST" })
  .validator(
    z.object({
      network: networkSchema,
      address: z.string().min(4).max(128),
      label: z.string().max(255).optional().nullable(),
    }),
  )
  .handler(async ({ data }) => {
    const { requireWritePermission } = await import("@/modules/auth/server/guard.server");
    await requireWritePermission("route_snapshot_watch");
    const { createAddressOnService } = await import("../server/client.server");
    return createAddressOnService(data);
  });

export const updateSnapshotAddress = createServerFn({ method: "POST" })
  .validator(
    z.object({
      id: z.number().int().positive(),
      label: z.string().max(255).optional().nullable(),
      enabled: z.boolean().optional(),
    }),
  )
  .handler(async ({ data }) => {
    const { requireWritePermission } = await import("@/modules/auth/server/guard.server");
    await requireWritePermission("route_snapshot_watch");
    const { updateAddressOnService } = await import("../server/client.server");
    const { id, ...patch } = data;
    return updateAddressOnService(id, patch);
  });

export const deleteSnapshotAddress = createServerFn({ method: "POST" })
  .validator(z.object({ id: z.number().int().positive() }))
  .handler(async ({ data }) => {
    const { requireWritePermission } = await import("@/modules/auth/server/guard.server");
    await requireWritePermission("route_snapshot_watch");
    const { deleteAddressOnService } = await import("../server/client.server");
    await deleteAddressOnService(data.id);
    return { ok: true };
  });

export const fetchSnapshotDiff = createServerFn({ method: "POST" })
  .validator(
    z.object({
      changesOnly: z.boolean().optional(),
      currentRunId: z.number().int().positive().nullable().optional(),
      previousRunId: z.number().int().positive().nullable().optional(),
    }),
  )
  .handler(async ({ data }) => {
    const { requireRoutePermission } = await import("@/modules/auth/server/guard.server");
    await requireRoutePermission("route_snapshot_watch");
    const { fetchDiffFromService } = await import("../server/client.server");
    return fetchDiffFromService({
      changesOnly: Boolean(data.changesOnly),
      currentRunId: data.currentRunId ?? null,
      previousRunId: data.previousRunId ?? null,
    });
  });

export const triggerSnapshotRun = createServerFn({ method: "POST" }).handler(async () => {
  const { requireWritePermission } = await import("@/modules/auth/server/guard.server");
  await requireWritePermission("route_snapshot_watch");
  const { triggerRunOnService } = await import("../server/client.server");
  return triggerRunOnService();
});

export const fetchSnapshotRuns = createServerFn({ method: "POST" })
  .validator(
    z.object({
      limit: z.number().int().positive().max(100).optional(),
      status: z.string().max(32).optional(),
      kind: z.enum(["report", "short", "manual"]).optional(),
    }),
  )
  .handler(async ({ data }) => {
    const { requireRoutePermission } = await import("@/modules/auth/server/guard.server");
    await requireRoutePermission("route_snapshot_watch");
    const { fetchRunsFromService } = await import("../server/client.server");
    return fetchRunsFromService(data.limit ?? 50, data.status, data.kind ?? "report");
  });

export const fetchSnapshotHistory = createServerFn({ method: "POST" })
  .validator(
    z.object({
      hours: z.number().int().positive().max(168).optional(),
      addressId: z.number().int().positive().nullable().optional(),
    }),
  )
  .handler(async ({ data }) => {
    const { requireRoutePermission } = await import("@/modules/auth/server/guard.server");
    await requireRoutePermission("route_snapshot_watch");
    const { fetchHistoryFromService } = await import("../server/client.server");
    return fetchHistoryFromService({
      hours: data.hours ?? 24,
      addressId: data.addressId ?? null,
    });
  });

export const fetchSnapshotTotals = createServerFn({ method: "POST" })
  .validator(
    z.object({
      runId: z.number().int().positive().nullable().optional(),
    }),
  )
  .handler(async ({ data }) => {
    const { requireRoutePermission } = await import("@/modules/auth/server/guard.server");
    await requireRoutePermission("route_snapshot_watch");
    const { fetchTotalsFromService } = await import("../server/client.server");
    return fetchTotalsFromService({
      runId: data.runId ?? null,
    });
  });
