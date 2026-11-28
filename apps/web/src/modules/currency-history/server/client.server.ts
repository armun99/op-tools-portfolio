import { loadMonorepoEnv } from "@/modules/transacteller/server/env.server";
import type {
  ChronicleAsset,
  ChronicleEvent,
  CreateAssetInput,
  CreateEventInput,
  UpdateAssetInput,
} from "../types";

function getServiceConfig() {
  loadMonorepoEnv();
  const baseUrl =
    process.env.CURRENCY_HISTORY_URL?.trim() || "http://127.0.0.1:3104";
  const apiKey = process.env.CURRENCY_HISTORY_API_KEY?.trim();
  if (!apiKey) {
    throw new Error(
      "CURRENCY_HISTORY_API_KEY is not set in .env. Start the currency-history service (npm run start:currency-history).",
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
        `currency-history service is unavailable (${baseUrl}). Start it with npm run start:currency-history.`,
      );
    }
    throw error;
  }
}

async function parseServiceJson<T>(response: Response): Promise<T> {
  try {
    return (await response.json()) as T;
  } catch {
    throw new Error(`Invalid response from currency-history service (HTTP ${response.status})`);
  }
}

async function assertOk<T extends { error?: string; success?: boolean }>(
  response: Response,
  data: T,
): Promise<T> {
  if (!response.ok || data.success === false) {
    throw new Error(data.error || `Service error (HTTP ${response.status})`);
  }
  return data;
}

export async function listAssetsFromService(params?: { q?: string; status?: string }) {
  const qs = new URLSearchParams();
  if (params?.q) qs.set("q", params.q);
  if (params?.status) qs.set("status", params.status);
  const suffix = qs.toString() ? `?${qs}` : "";
  const response = await serviceFetch(`/api/assets${suffix}`);
  const data = await parseServiceJson<{
    success?: boolean;
    error?: string;
    assets: ChronicleAsset[];
    total: number;
  }>(response);
  await assertOk(response, data);
  return data;
}

export async function getAssetFromService(id: number) {
  const response = await serviceFetch(`/api/assets/${id}`);
  const data = await parseServiceJson<{
    success?: boolean;
    error?: string;
    asset: ChronicleAsset;
  }>(response);
  await assertOk(response, data);
  return data;
}

export async function createAssetOnService(input: CreateAssetInput) {
  const response = await serviceFetch("/api/assets", {
    method: "POST",
    body: JSON.stringify(input),
  });
  const data = await parseServiceJson<{
    success?: boolean;
    error?: string;
    asset: ChronicleAsset;
  }>(response);
  await assertOk(response, data);
  return data;
}

export async function updateAssetOnService(id: number, input: UpdateAssetInput) {
  const response = await serviceFetch(`/api/assets/${id}`, {
    method: "PATCH",
    body: JSON.stringify(input),
  });
  const data = await parseServiceJson<{
    success?: boolean;
    error?: string;
    asset: ChronicleAsset;
  }>(response);
  await assertOk(response, data);
  return data;
}

export async function createEventOnService(id: number, input: CreateEventInput) {
  const response = await serviceFetch(`/api/assets/${id}/events`, {
    method: "POST",
    body: JSON.stringify(input),
  });
  const data = await parseServiceJson<{
    success?: boolean;
    error?: string;
    event: ChronicleEvent;
    asset: ChronicleAsset;
  }>(response);
  await assertOk(response, data);
  return data;
}

export async function deleteEventOnService(eventId: number) {
  const response = await serviceFetch(`/api/events/${eventId}`, {
    method: "DELETE",
  });
  const data = await parseServiceJson<{
    success?: boolean;
    error?: string;
    asset: ChronicleAsset;
  }>(response);
  await assertOk(response, data);
  return data;
}
