import type { ProcessUploadResult } from "../types";

function getServiceConfig() {
  const baseUrl = process.env.CONFLICT_SYSTEM_URL?.trim() || "http://127.0.0.1:3101";
  const apiKey = process.env.CONFLICT_SYSTEM_API_KEY?.trim();
  if (!apiKey) {
    throw new Error(
      "CONFLICT_SYSTEM_API_KEY is not set. Start the conflict-system service and configure .env",
    );
  }
  return { baseUrl, apiKey };
}

function mapServiceError(error: unknown, baseUrl: string): Error {
  const message = error instanceof Error ? error.message : String(error);
  if (/ECONNREFUSED|ENOTFOUND|fetch failed|EAI_AGAIN|ETIMEDOUT|network/i.test(message)) {
    return new Error(
      `Conflict system service is unavailable (${baseUrl}). ` +
        `Start it with: docker compose -f docker-compose.production.yml --profile extra-tools up -d conflict-system ` +
        `(or npm run start:conflict-system on bare metal).`,
    );
  }
  return error instanceof Error ? error : new Error(message);
}

async function serviceFetch(path: string, init?: RequestInit) {
  const { baseUrl, apiKey } = getServiceConfig();
  try {
    return await fetch(`${baseUrl}${path}`, {
      ...init,
      headers: {
        ...(init?.headers ?? {}),
        "X-API-Key": apiKey,
      },
    });
  } catch (error) {
    throw mapServiceError(error, baseUrl);
  }
}

export async function uploadConflictFile(
  file: File,
  sessionId: string,
): Promise<ProcessUploadResult> {
  const formData = new FormData();
  formData.append("file", file);
  formData.append("sessionId", sessionId);

  const response = await serviceFetch("/api/upload", {
    method: "POST",
    body: formData,
  });

  const data = (await response.json()) as ProcessUploadResult & { error?: string };
  if (!response.ok) {
    throw new Error(data.error || data.message || "Conflict service upload failed");
  }

  if (data.unifiedFilename) {
    data.downloadPath = `/api/conflict-system/download/${encodeURIComponent(data.unifiedFilename)}`;
  }

  return data;
}

export async function proxyConflictProgress(sessionId: string): Promise<ReadableStream<Uint8Array>> {
  const response = await serviceFetch(`/api/progress/${encodeURIComponent(sessionId)}`);
  if (!response.ok || !response.body) {
    throw new Error("Failed to connect to conflict-system progress stream");
  }
  return response.body;
}

export async function downloadConflictReport(filename: string): Promise<Response> {
  const response = await serviceFetch(`/api/download/${encodeURIComponent(filename)}`);
  if (!response.ok) {
    throw new Error("Verified file not found");
  }
  return response;
}
