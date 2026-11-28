const API_BASE = (import.meta.env.VITE_API_URL as string | undefined) ?? "";
/** Demo mode is opt-in only — real auth uses DB + session cookies. */
export const DEMO_MODE = import.meta.env.VITE_DEMO_MODE === "true";

export type ApiError = { status: number; message: string; data?: unknown };

export async function api<T = unknown>(
  path: string,
  options: RequestInit = {},
): Promise<T> {
  if (DEMO_MODE) {
    // In demo mode we don't hit the network for auth routes
    return {} as T;
  }
  const headers = new Headers(options.headers);
  if (options.body && !headers.has("Content-Type") && !(options.body instanceof FormData)) {
    headers.set("Content-Type", "application/json");
  }
  headers.set("Accept", "application/json");

  const res = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers,
    credentials: "include",
  });

  const text = await res.text();
  let data: unknown = null;
  try { data = text ? JSON.parse(text) : null; } catch { data = text; }

  if (!res.ok) {
    const message =
      (data && typeof data === "object" && "message" in (data as Record<string, unknown>)
        ? String((data as Record<string, unknown>).message)
        : null) ?? `Error ${res.status}`;
    const err: ApiError = { status: res.status, message, data };
    throw err;
  }
  return data as T;
}

export const apiUrl = (path: string) => `${API_BASE}${path}`;
