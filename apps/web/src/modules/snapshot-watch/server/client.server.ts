import { loadMonorepoEnv } from "@/modules/transacteller/server/env.server";
import type {
  SnapshotDiffResult,
  SnapshotTotalsResult,
  SnapshotWatchAddress,
  SnapshotWatchMeta,
  SnapshotWatchRun,
} from "../types";

function getServiceConfig() {
  loadMonorepoEnv();
  const baseUrl = process.env.SNAPSHOT_WATCH_URL?.trim() || "http://127.0.0.1:3106";
  const apiKey = process.env.SNAPSHOT_WATCH_API_KEY?.trim();
  if (!apiKey) {
    throw new Error(
      "SNAPSHOT_WATCH_API_KEY is not set in .env. Start the snapshot-watch service (npm run start:snapshot-watch).",
    );
  }
  return { baseUrl, apiKey };
}

async function serviceFetch(path: string, init?: RequestInit) {
  const { baseUrl, apiKey } = getServiceConfig();
  try {
    return await fetch(`${baseUrl}${path}`, {
      ...init,
      headers: {
        "Content-Type": "application/json",
        ...(init?.headers ?? {}),
        "X-API-Key": apiKey,
      },
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    if (/ECONNREFUSED|fetch failed|ENOTFOUND/i.test(message)) {
      throw new Error(
        `snapshot-watch service is unavailable (${baseUrl}). Start it with npm run start:snapshot-watch.`,
      );
    }
    throw error;
  }
}

async function parseServiceJson<T>(response: Response): Promise<T> {
  try {
    return (await response.json()) as T;
  } catch {
    throw new Error(`Invalid response from snapshot-watch service (HTTP ${response.status})`);
  }
}

function assertOk<T extends { success?: boolean; error?: string }>(
  response: Response,
  data: T,
  fallback: string,
): asserts data is T & { success: true } {
  if (!response.ok || data.success === false) {
    throw new Error(data.error || fallback);
  }
}

export async function triggerRunOnService(): Promise<{
  started: boolean;
  running: boolean;
  wait: boolean;
  message?: string;
  run?: {
    id: number;
    ok: number;
    errors: number;
    addressCount: number;
  };
}> {
  const response = await serviceFetch("/api/snapshot-watch/run", { method: "POST" });
  const data = await parseServiceJson<{
    success?: boolean;
    started?: boolean;
    running?: boolean;
    wait?: boolean;
    message?: string;
    run?: { id: number; ok: number; errors: number; addressCount: number };
    error?: string;
  }>(response);
  if (response.status === 409) {
    throw new Error(data.error || "A snapshot run is already in progress");
  }
  assertOk(response, data, "Failed to trigger snapshot run");
  return {
    started: Boolean(data.started),
    running: Boolean(data.running),
    wait: Boolean(data.wait),
    message: data.message,
    run: data.run,
  };
}

export async function fetchMetaFromService(): Promise<SnapshotWatchMeta> {
  const response = await serviceFetch("/api/snapshot-watch/meta");
  const data = await parseServiceJson<SnapshotWatchMeta & { error?: string }>(response);
  assertOk(response, data, "Failed to load snapshot-watch meta");
  return data;
}

export async function fetchAddressesFromService(): Promise<SnapshotWatchAddress[]> {
  const response = await serviceFetch("/api/snapshot-watch/addresses");
  const data = await parseServiceJson<{
    success?: boolean;
    rows?: SnapshotWatchAddress[];
    error?: string;
  }>(response);
  assertOk(response, data, "Failed to list addresses");
  return data.rows ?? [];
}

export async function createAddressOnService(input: {
  network: string;
  address: string;
  label?: string | null;
}): Promise<SnapshotWatchAddress> {
  const response = await serviceFetch("/api/snapshot-watch/addresses", {
    method: "POST",
    body: JSON.stringify({
      network: input.network,
      address: input.address,
      label: input.label || null,
      enabled: true,
    }),
  });
  const data = await parseServiceJson<{
    success?: boolean;
    row?: SnapshotWatchAddress;
    error?: string;
  }>(response);
  assertOk(response, data, "Failed to create address");
  if (!data.row) throw new Error("No address returned");
  return data.row;
}

export async function updateAddressOnService(
  id: number,
  patch: { label?: string | null; enabled?: boolean },
): Promise<SnapshotWatchAddress> {
  const response = await serviceFetch(`/api/snapshot-watch/addresses/${id}`, {
    method: "PATCH",
    body: JSON.stringify(patch),
  });
  const data = await parseServiceJson<{
    success?: boolean;
    row?: SnapshotWatchAddress;
    error?: string;
  }>(response);
  assertOk(response, data, "Failed to update address");
  if (!data.row) throw new Error("No address returned");
  return data.row;
}

export async function deleteAddressOnService(id: number): Promise<void> {
  const response = await serviceFetch(`/api/snapshot-watch/addresses/${id}`, {
    method: "DELETE",
  });
  const data = await parseServiceJson<{ success?: boolean; error?: string }>(response);
  assertOk(response, data, "Failed to delete address");
}

export async function fetchDiffFromService(opts: {
  changesOnly?: boolean;
  currentRunId?: number | null;
  previousRunId?: number | null;
} = {}): Promise<SnapshotDiffResult> {
  const params = new URLSearchParams();
  if (opts.changesOnly) params.set("changesOnly", "1");
  if (opts.currentRunId != null) params.set("currentRunId", String(opts.currentRunId));
  if (opts.previousRunId != null) params.set("previousRunId", String(opts.previousRunId));
  const qs = params.toString() ? `?${params.toString()}` : "";
  const response = await serviceFetch(`/api/snapshot-watch/diff${qs}`);
  const data = await parseServiceJson<SnapshotDiffResult & { error?: string }>(response);
  assertOk(response, data, "Failed to load diff");
  return data;
}

export async function fetchRunsFromService(
  limit = 20,
  status?: string,
  kind = "report",
): Promise<SnapshotWatchRun[]> {
  const params = new URLSearchParams({ limit: String(limit) });
  if (status) params.set("status", status);
  if (kind) params.set("kind", kind);
  const response = await serviceFetch(`/api/snapshot-watch/runs?${params.toString()}`);
  const data = await parseServiceJson<{
    success?: boolean;
    rows?: SnapshotWatchRun[];
    error?: string;
  }>(response);
  assertOk(response, data, "Failed to list runs");
  return data.rows ?? [];
}

export async function fetchHistoryFromService(opts: {
  hours?: number;
  addressId?: number | null;
} = {}): Promise<import("../types").SnapshotHistoryResult> {
  const params = new URLSearchParams();
  if (opts.hours != null) params.set("hours", String(opts.hours));
  if (opts.addressId != null) params.set("addressId", String(opts.addressId));
  const qs = params.toString() ? `?${params.toString()}` : "";
  const response = await serviceFetch(`/api/snapshot-watch/history${qs}`);
  const data = await parseServiceJson<
    import("../types").SnapshotHistoryResult & { error?: string }
  >(response);
  assertOk(response, data, "Failed to load balance history");
  return data;
}

export async function fetchTotalsFromService(opts: {
  runId?: number | null;
} = {}): Promise<SnapshotTotalsResult> {
  const params = new URLSearchParams();
  if (opts.runId != null) params.set("runId", String(opts.runId));
  const qs = params.toString() ? `?${params.toString()}` : "";
  const response = await serviceFetch(`/api/snapshot-watch/totals${qs}`);
  const data = await parseServiceJson<SnapshotTotalsResult & { error?: string }>(
    response,
  );
  assertOk(response, data, "Failed to load asset totals");
  return data;
}
